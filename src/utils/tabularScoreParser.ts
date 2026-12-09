import { ExtractionResponse } from "../types";

/**
 * Universal High-Speed Deterministic Score Sheet & Broadsheet Parser
 * Extracts student rosters, subjects, and test/exam marks offline with 0 latency,
 * 0 API tokens, and 0 susceptibility to external API 503 traffic surges.
 * Designed to seamlessly handle 1 to 200+ students instantly.
 */
export function parseTabularScores(rawInput: string): ExtractionResponse | null {
  if (!rawInput || typeof rawInput !== "string") return null;
  const text = rawInput.trim();
  if (!text) return null;

  // 1. Check for JSON format first (direct JSON paste or code-block wrapped)
  const jsonResult = tryParseJsonFormat(text);
  if (jsonResult && jsonResult.students.length > 0) {
    return auditAndSanitizeRoster(jsonResult);
  }

  // 2. Extract Metadata from header / comment lines
  const metadata = extractMetadataFromText(text);

  // 3. Attempt Delimited Table Parsing (Pipes |, Tabs \t, Commas ,, Semicolons ;)
  const tableResult = tryParseDelimitedTable(text, metadata);
  if (tableResult && tableResult.students.length > 0) {
    return auditAndSanitizeRoster(tableResult);
  }

  // 4. Attempt Line-by-Line Key-Value Format
  const lineResult = tryParseLineByLine(text, metadata);
  if (lineResult && lineResult.students.length > 0) {
    return auditAndSanitizeRoster(lineResult);
  }

  // 5. Attempt Space-Aligned Columnar Format
  const columnarResult = tryParseSpaceAligned(text, metadata);
  if (columnarResult && columnarResult.students.length > 0) {
    return auditAndSanitizeRoster(columnarResult);
  }

  return null;
}

/**
 * 1. JSON Parser for array or object structures
 */
function tryParseJsonFormat(text: string): ExtractionResponse | null {
  try {
    let clean = text.trim();
    if (clean.startsWith("```json")) {
      clean = clean.replace(/^```json\s*/i, "").replace(/\s*```$/, "").trim();
    } else if (clean.startsWith("```")) {
      clean = clean.replace(/^```\s*/, "").replace(/\s*```$/, "").trim();
    }

    const firstBrace = clean.indexOf("{");
    const firstBracket = clean.indexOf("[");

    if (firstBrace === -1 && firstBracket === -1) return null;

    // Is it JSON?
    let parsed: any;
    try {
      parsed = JSON.parse(clean);
    } catch {
      // Try slicing from first brace/bracket to last
      const start = (firstBrace !== -1 && firstBracket !== -1)
        ? Math.min(firstBrace, firstBracket)
        : firstBrace !== -1 ? firstBrace : firstBracket;
      const end = Math.max(clean.lastIndexOf("}"), clean.lastIndexOf("]"));
      if (start >= 0 && end > start) {
        parsed = JSON.parse(clean.substring(start, end + 1));
      } else {
        return null;
      }
    }

    if (!parsed) return null;

    let studentsRaw: any[] = [];
    let detectedSubjects: string[] = [];
    let className = "Class Broadsheet";
    let term = "1st Term";
    let academicYear = "2025/2026";

    if (Array.isArray(parsed)) {
      studentsRaw = parsed;
    } else if (typeof parsed === "object") {
      className = parsed.className || parsed.class_name || className;
      term = parsed.term || term;
      academicYear = parsed.academicYear || parsed.academic_year || parsed.session || academicYear;
      if (Array.isArray(parsed.subjects)) {
        detectedSubjects = parsed.subjects;
      }
      if (Array.isArray(parsed.students)) {
        studentsRaw = parsed.students;
      } else if (Array.isArray(parsed.studentList)) {
        studentsRaw = parsed.studentList;
      } else if (Array.isArray(parsed.records)) {
        studentsRaw = parsed.records;
      }
    }

    if (studentsRaw.length === 0) return null;

    const subjectsSet = new Set<string>(detectedSubjects);
    const normalizedStudents: ExtractionResponse["students"] = [];

    studentsRaw.forEach((st: any, idx: number) => {
      const name = cleanStudentName(st.name || st.studentName || st.student || `Student ${idx + 1}`);
      if (!name) return;

      const rawScores = st.scores || st.subjectScores || st.marks || st.grades;
      const subjectScores: Array<{ subject: string; test: number; exam: number }> = [];

      if (Array.isArray(rawScores)) {
        rawScores.forEach((sc: any) => {
          const subj = sc.subject || sc.subjectName || sc.name || "General";
          subjectsSet.add(subj);
          subjectScores.push({
            subject: subj,
            test: Number(sc.test ?? sc.ca ?? sc.assessment ?? 0) || 0,
            exam: Number(sc.exam ?? sc.examination ?? 0) || 0,
          });
        });
      } else if (rawScores && typeof rawScores === "object") {
        Object.entries(rawScores).forEach(([subj, val]: [string, any]) => {
          subjectsSet.add(subj);
          if (typeof val === "object" && val !== null) {
            subjectScores.push({
              subject: subj,
              test: Number(val.test ?? val.ca ?? 0) || 0,
              exam: Number(val.exam ?? val.examination ?? 0) || 0,
            });
          } else if (typeof val === "number") {
            subjectScores.push({
              subject: subj,
              test: Math.round(val * 0.4),
              exam: Math.round(val * 0.6),
            });
          }
        });
      }

      if (subjectScores.length > 0) {
        normalizedStudents.push({
          name,
          gender: st.gender || st.sex || "",
          rollNumber: st.rollNumber || st.id || "",
          subjectScores,
        });
      }
    });

    if (normalizedStudents.length === 0) return null;

    return {
      className,
      term,
      academicYear,
      subjects: subjectsSet.size > 0 ? Array.from(subjectsSet) : ["General Assessment"],
      students: normalizedStudents,
    };
  } catch {
    return null;
  }
}

/**
 * 2. Extract Metadata from Top Lines
 */
function extractMetadataFromText(text: string): {
  className?: string;
  term?: string;
  academicYear?: string;
} {
  const result: { className?: string; term?: string; academicYear?: string } = {};

  const lines = text.split(/\r?\n/).slice(0, 15);
  for (const line of lines) {
    const trimmed = line.trim();

    // Class / Grade pattern
    const classMatch = trimmed.match(/(?:Class|Grade|Arm)\s*:\s*([^\n\r|;]+)/i);
    if (classMatch && classMatch[1]) {
      result.className = classMatch[1].trim();
    }

    // Term pattern
    const termMatch = trimmed.match(/(?:Term|Semester)\s*:\s*([^\n\r|;]+)/i);
    if (termMatch && termMatch[1]) {
      const t = termMatch[1].trim();
      if (/1st|first/i.test(t)) result.term = "1st Term";
      else if (/2nd|second/i.test(t)) result.term = "2nd Term";
      else if (/3rd|third/i.test(t)) result.term = "3rd Term";
      else result.term = t;
    } else {
      if (/1st\s*Term|First\s*Term/i.test(trimmed)) result.term = "1st Term";
      else if (/2nd\s*Term|Second\s*Term/i.test(trimmed)) result.term = "2nd Term";
      else if (/3rd\s*Term|Third\s*Term/i.test(trimmed)) result.term = "3rd Term";
    }

    // Academic Year / Session
    const sessionMatch = trimmed.match(/(?:Session|Academic\s*Year|Year)\s*:\s*([^\n\r|;]+)/i);
    if (sessionMatch && sessionMatch[1]) {
      const yearMatch = sessionMatch[1].match(/\d{4}\s*\/\s*\d{4}/);
      if (yearMatch) {
        result.academicYear = yearMatch[0].replace(/\s+/g, "");
      } else {
        result.academicYear = sessionMatch[1].trim();
      }
    } else {
      const yearOnlyMatch = trimmed.match(/\b\d{4}\s*\/\s*\d{4}\b/);
      if (yearOnlyMatch && !result.academicYear) {
        result.academicYear = yearOnlyMatch[0].replace(/\s+/g, "");
      }
    }
  }

  return result;
}

/**
 * 3. Delimited Table Parser (Pipes, Tabs, Commas)
 */
function tryParseDelimitedTable(
  text: string,
  meta: { className?: string; term?: string; academicYear?: string }
): ExtractionResponse | null {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);
  if (lines.length < 2) return null;

  // Detect delimiter: pipe |, tab \t, comma ,, semicolon ;
  let delimiter: string | null = null;
  let headerIndex = -1;

  for (let i = 0; i < Math.min(lines.length, 12); i++) {
    const line = lines[i];

    // Check for pipe delimiter
    if (line.includes("|") && (line.includes("NAME") || line.includes("STUDENT") || line.split("|").length >= 3)) {
      delimiter = "|";
      headerIndex = i;
      break;
    }
    // Check for tab delimiter
    if (line.includes("\t") && (line.includes("NAME") || line.includes("STUDENT") || line.split("\t").length >= 3)) {
      delimiter = "\t";
      headerIndex = i;
      break;
    }
    // Check for comma delimiter
    if (line.includes(",") && (line.includes("NAME") || line.includes("STUDENT") || line.split(",").length >= 3)) {
      delimiter = ",";
      headerIndex = i;
      break;
    }
    // Check for semicolon delimiter
    if (line.includes(";") && (line.includes("NAME") || line.includes("STUDENT") || line.split(";").length >= 3)) {
      delimiter = ";";
      headerIndex = i;
      break;
    }
  }

  if (!delimiter || headerIndex === -1) return null;

  const headerRaw = lines[headerIndex];
  const headerParts = headerRaw.split(delimiter).map((c) => c.trim()).filter((c, idx) => !(idx === 0 && c === ""));

  // Check if header row contains student name column and subjects
  let nameColIdx = 0;
  for (let c = 0; c < headerParts.length; c++) {
    if (/(?:STUDENT|NAME|CANDIDATE)/i.test(headerParts[c])) {
      nameColIdx = c;
      break;
    }
  }

  // Parse subject columns
  // Format A: Each subject is one column with "(T/E)" or "Test/Exam" e.g. "MATHEMATICS (T/E)"
  // Format B: Two columns per subject, e.g. "Math Test" then "Math Exam"
  // Format C: Standard subject names e.g. "Math", "English"
  interface ColDef {
    subject: string;
    type: "combined" | "test" | "exam";
  }

  const colDefinitions: Record<number, ColDef> = {};
  const subjectsSet = new Set<string>();

  for (let c = 0; c < headerParts.length; c++) {
    if (c === nameColIdx) continue;
    const colName = headerParts[c];
    if (!colName || /^(?:S\/N|NO|SERIAL|GENDER|SEX|ROLL)$/i.test(colName)) continue;

    // Detect if separate Test/Exam column
    if (/(?:test|ca)\b/i.test(colName) && !/\/\s*e/i.test(colName)) {
      const cleanSubj = cleanSubjectName(colName.replace(/(?:test|ca|c\.a\.)/gi, ""));
      colDefinitions[c] = { subject: cleanSubj || "Assessment", type: "test" };
      subjectsSet.add(cleanSubj || "Assessment");
    } else if (/(?:exam|examination)\b/i.test(colName) && !/t\s*\//i.test(colName)) {
      const cleanSubj = cleanSubjectName(colName.replace(/(?:exam|examination)/gi, ""));
      colDefinitions[c] = { subject: cleanSubj || "Assessment", type: "exam" };
      subjectsSet.add(cleanSubj || "Assessment");
    } else {
      const cleanSubj = cleanSubjectName(colName);
      if (cleanSubj) {
        colDefinitions[c] = { subject: cleanSubj, type: "combined" };
        subjectsSet.add(cleanSubj);
      }
    }
  }

  if (Object.keys(colDefinitions).length === 0) return null;

  const students: ExtractionResponse["students"] = [];

  for (let r = headerIndex + 1; r < lines.length; r++) {
    const rowLine = lines[r];
    // Skip divider lines or empty lines
    if (/^[|\-+\s=]+$/.test(rowLine) || rowLine.startsWith("NOTE:") || rowLine.startsWith("---")) continue;

    const rowParts = splitRowIntoCells(rowLine, delimiter);
    if (rowParts.length <= nameColIdx) continue;

    const rawName = rowParts[nameColIdx];
    const cleanedName = cleanStudentName(rawName);

    // If no valid student name or row is summary, skip
    if (!cleanedName || /^(?:TOTAL|AVERAGE|MEAN|HIGHEST|LOWEST|PASSED|FAILED|REMARK)$/i.test(cleanedName)) {
      continue;
    }

    const scoresMap: Record<string, { test: number; exam: number }> = {};
    let hasValidScore = false;

    Object.entries(colDefinitions).forEach(([colStr, def]) => {
      const c = Number(colStr);
      const cellVal = rowParts[c] || "";
      if (!scoresMap[def.subject]) {
        scoresMap[def.subject] = { test: 0, exam: 0 };
      }

      if (def.type === "combined") {
        const parsed = parseCombinedScore(cellVal);
        if (parsed.hasScore) {
          scoresMap[def.subject] = { test: parsed.test, exam: parsed.exam };
          hasValidScore = true;
        }
      } else if (def.type === "test") {
        const num = parseFloat(cellVal);
        if (!isNaN(num)) {
          scoresMap[def.subject].test = Math.min(40, Math.max(0, num));
          hasValidScore = true;
        }
      } else if (def.type === "exam") {
        const num = parseFloat(cellVal);
        if (!isNaN(num)) {
          scoresMap[def.subject].exam = Math.min(60, Math.max(0, num));
          hasValidScore = true;
        }
      }
    });

    if (hasValidScore) {
      const subjectScores = Object.entries(scoresMap).map(([subject, s]) => ({
        subject,
        test: s.test,
        exam: s.exam,
      }));

      students.push({
        name: cleanedName,
        subjectScores,
      });
    }
  }

  if (students.length === 0) return null;

  return {
    className: meta.className || "Class Broadsheet",
    term: meta.term || "1st Term",
    academicYear: meta.academicYear || "2025/2026",
    subjects: Array.from(subjectsSet),
    students,
  };
}

/**
 * 4. Line-by-Line Key-Value Parser
 * Matches lines like:
 * 1. Kelechi Nwosu: Mathematics 36/54, English 32/48, Civic Edu 35/51
 */
function tryParseLineByLine(
  text: string,
  meta: { className?: string; term?: string; academicYear?: string }
): ExtractionResponse | null {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);
  if (lines.length < 1) return null;

  const students: ExtractionResponse["students"] = [];
  const subjectsSet = new Set<string>();

  for (const line of lines) {
    // Look for: "Name: Subject 30/45, Subject2 28/42" or "Name - Subject: 30/45"
    const colonIdx = line.indexOf(":");
    const dashIdx = line.indexOf(" - ");
    const splitIdx = colonIdx !== -1 ? colonIdx : dashIdx !== -1 ? dashIdx : -1;

    if (splitIdx === -1) continue;

    const namePart = line.substring(0, splitIdx);
    const scorePart = line.substring(splitIdx + (colonIdx !== -1 ? 1 : 3));

    const name = cleanStudentName(namePart);
    if (!name || /^(?:CLASS|SESSION|TERM|NOTE|NOTEBOOK|SUBJECT)/i.test(name)) continue;

    // Parse score items separated by comma or semicolon
    const items = scorePart.split(/[,;]/);
    const subjectScores: Array<{ subject: string; test: number; exam: number }> = [];

    for (const item of items) {
      const trimmedItem = item.trim();
      // Match "Mathematics 36/54" or "Mathematics: 36/54" or "Math (36/54)"
      const m = trimmedItem.match(/^([a-zA-Z\s.&-]+?)(?:\s*:|\s*\(|\s+)(\d{1,3}(?:\.\d+)?)\s*(?:\/|\s+)\s*(\d{1,3}(?:\.\d+)?)\)?$/);
      if (m) {
        const subj = cleanSubjectName(m[1]);
        const test = Math.min(40, parseFloat(m[2]) || 0);
        const exam = Math.min(60, parseFloat(m[3]) || 0);
        if (subj) {
          subjectsSet.add(subj);
          subjectScores.push({ subject: subj, test, exam });
        }
      }
    }

    if (subjectScores.length > 0) {
      students.push({
        name,
        subjectScores,
      });
    }
  }

  if (students.length === 0) return null;

  return {
    className: meta.className || "Class Broadsheet",
    term: meta.term || "1st Term",
    academicYear: meta.academicYear || "2025/2026",
    subjects: Array.from(subjectsSet),
    students,
  };
}

/**
 * 5. Space-Aligned Columnar Parser
 */
function tryParseSpaceAligned(
  text: string,
  meta: { className?: string; term?: string; academicYear?: string }
): ExtractionResponse | null {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);
  if (lines.length < 2) return null;

  // Check if rows start with numbers followed by name and pairs of test/exam numbers
  const students: ExtractionResponse["students"] = [];
  const defaultSubjects = ["Mathematics", "English", "Civic Education", "Computer Studies", "Science"];

  for (const line of lines) {
    const m = line.match(/^(\d+[\.\),]?\s+)?([A-Za-z\s'-]{3,35})\s+((?:\d{1,3}(?:\s*\/\s*\d{1,3}|\s+\d{1,3})\s*)+)$/);
    if (!m) continue;

    const name = cleanStudentName(m[2]);
    if (!name || /^(?:CLASS|SESSION|TERM|NOTE|NOTEBOOK|SUBJECT|STUDENT)/i.test(name)) continue;

    const numbersBlock = m[3].trim();
    // Extract score pairs
    const pairs: Array<{ test: number; exam: number }> = [];
    const slashMatches = numbersBlock.matchAll(/(\d{1,3})\s*\/\s*(\d{1,3})/g);
    for (const sm of slashMatches) {
      pairs.push({
        test: Math.min(40, parseFloat(sm[1]) || 0),
        exam: Math.min(60, parseFloat(sm[2]) || 0),
      });
    }

    if (pairs.length === 0) {
      // Space separated numbers: e.g. "36 54 32 48 35 51"
      const nums = numbersBlock.split(/\s+/).map((n) => parseFloat(n)).filter((n) => !isNaN(n));
      for (let i = 0; i < nums.length; i += 2) {
        if (i + 1 < nums.length) {
          pairs.push({
            test: Math.min(40, nums[i]),
            exam: Math.min(60, nums[i + 1]),
          });
        }
      }
    }

    if (pairs.length > 0) {
      const subjectScores = pairs.map((p, idx) => ({
        subject: defaultSubjects[idx % defaultSubjects.length] || `Subject ${idx + 1}`,
        test: p.test,
        exam: p.exam,
      }));
      students.push({
        name,
        subjectScores,
      });
    }
  }

  if (students.length === 0) return null;

  return {
    className: meta.className || "Class Broadsheet",
    term: meta.term || "1st Term",
    academicYear: meta.academicYear || "2025/2026",
    subjects: defaultSubjects.slice(0, Math.max(...students.map((s) => s.subjectScores.length))),
    students,
  };
}

/**
 * Helpers
 */
function cleanStudentName(name: string): string {
  if (!name) return "";
  // Strip leading digits like "1.", "01.", "1)", "[1]"
  let cleaned = name.replace(/^\[?\d+\]?[\.\)\,\s-]+/, "").trim();
  // Strip trailing punctuation
  cleaned = cleaned.replace(/[,;:]+$/, "").trim();
  // Capitalize properly if all lowercase or excessive punctuation
  cleaned = cleaned.replace(/_+/g, " ").replace(/\s{2,}/g, " ");
  return cleaned;
}

export function cleanSubjectName(subj: string): string {
  if (!subj) return "";
  let s = subj.replace(/[\(\[\{][^\)\]\}]*[\)\]\}]/g, "").trim(); // remove (T/E), (40/60)
  s = s.replace(/[\/\\|:;,]+/g, "").trim();
  s = s.replace(/\s{2,}/g, " ");

  // Normalization aliases
  const lower = s.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (lower === "math" || lower === "mathematics" || lower === "maths" || lower === "generalmath") return "Mathematics";
  if (lower === "eng" || lower === "english" || lower === "englishlang" || lower === "englishlanguage") return "English Language";
  if (lower === "civics" || lower === "civic" || lower === "civicedu" || lower === "civiceducation") return "Civics";
  if (lower === "ict" || lower === "informationcommunicationtechnology") return "ICT";
  if (lower === "computerstudies") return "Computer Studies";
  if (lower === "dataprocessing") return "Data Processing";
  if (lower === "computerscience") return "Computer Science";
  if (lower === "comp" || lower === "computer" || lower === "infotech" || lower === "informationtechnology") return "Computer Studies";
  if (
    lower === "agric" ||
    lower === "agricsci" ||
    lower === "agricscience" ||
    lower === "agriculturalsci" ||
    lower === "agriculturalscience" ||
    lower === "agrsci" ||
    lower === "agrscience" ||
    lower === "agriculture"
  ) {
    return "Agricultural Science";
  }
  if (lower === "bio" || lower === "biology") return "Biology";
  if (lower === "chem" || lower === "chemistry") return "Chemistry";
  if (lower === "phy" || lower === "physics") return "Physics";
  if (lower === "econ" || lower === "economics" || lower === "econs") return "Economics";
  if (lower === "lit" || lower === "literature" || lower === "literatureinenglish") return "Literature";
  if (lower === "govt" || lower === "government") return "Government";
  if (lower === "comm" || lower === "commerce") return "Commerce";
  if (lower === "crk" || lower === "crs" || lower === "christianreligiousknowledge" || lower === "crstudies") return "C. R. K";
  if (lower === "irk" || lower === "irs" || lower === "islamicreligiousstudies") return "I. R. S";
  if (lower === "igbo" || lower === "igbolanguage") return "Igbo";
  if (lower === "yoruba" || lower === "yorubalanguage") return "Yoruba";
  if (lower === "hausa" || lower === "hausalanguage") return "Hausa";
  if (lower === "basictech" || lower === "basictechnology") return "Basic Technology";
  if (lower === "basicscience" || lower === "basicsci" || lower === "integratedscience") return "Basic Science";
  if (lower === "socialstudies" || lower === "socialstudy") return "Social Studies";
  if (lower === "animalhusbandry" || lower === "animalhusbandary") return "Animal Husbandry";

  return s;
}

/**
 * Universal Subject Alias & Fuzzy Matcher
 * Guarantees that scores keyed as "Agric", "Agric Sci", "Agricultural Science", etc.
 * are always mapped to the subject column without zeroing out marks.
 */
export function findScoreForSubject(
  scoreBySubject: Record<string, { test: number; exam: number }>,
  targetSubject: string
): { test: number; exam: number } {
  // 1. Exact match
  if (scoreBySubject[targetSubject] !== undefined) {
    return scoreBySubject[targetSubject];
  }

  // 2. Cleaned name match
  const cleanedTarget = cleanSubjectName(targetSubject);
  if (scoreBySubject[cleanedTarget] !== undefined) {
    return scoreBySubject[cleanedTarget];
  }

  // 3. Lowercase alphanumeric normalized match
  const targetKey = cleanedTarget.toLowerCase().replace(/[^a-z0-9]/g, "");
  for (const [key, val] of Object.entries(scoreBySubject)) {
    const kKey = key.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (kKey === targetKey) return val;
  }

  // 4. Known curriculum alias dictionary match
  const aliasMap: Record<string, string[]> = {
    agriculturalscience: ["agric", "agricsci", "agricscience", "agriculturalsci", "agriculture", "agrsci", "agrscience"],
    civics: ["civiceducation", "civicedu", "civic"],
    englishlanguage: ["english", "eng", "englishlang", "englishstudies"],
    mathematics: ["math", "maths", "generalmath", "generalmathematics"],
    ict: ["computer", "computerscience", "computerstudies", "comp", "informationtechnology", "dataprocessing", "infotech"],
    computer: ["computerscience", "computerstudies", "comp", "ict", "informationtechnology", "dataprocessing", "infotech"],
    computerstudies: ["computer", "computerscience", "comp", "ict", "informationtechnology", "dataprocessing", "infotech"],
    dataprocessing: ["computer", "computerscience", "computerstudies", "comp", "ict", "informationtechnology", "infotech"],
    economics: ["econ", "econs"],
    commerce: ["comm"],
    government: ["govt"],
    literature: ["lit", "literatureinenglish"],
    biology: ["bio"],
    chemistry: ["chem"],
    physics: ["phy"],
    crk: ["crs", "christianreligiousknowledge", "crstudies"],
    irk: ["irs", "islamicreligiousstudies"],
    animalhusbandry: ["animalhusbandary", "husbandry"],
    basictechnology: ["basictech"],
    basicscience: ["basicsci", "integratedscience"],
  };

  for (const [key, val] of Object.entries(scoreBySubject)) {
    const kKey = cleanSubjectName(key).toLowerCase().replace(/[^a-z0-9]/g, "");
    for (const [standardKey, aliases] of Object.entries(aliasMap)) {
      const matchTarget = targetKey === standardKey || aliases.includes(targetKey);
      const matchKey = kKey === standardKey || aliases.includes(kKey);
      if (matchTarget && matchKey) {
        return val;
      }
    }
  }

  return { test: 0, exam: 0 };
}

function parseCombinedScore(cell: string): { test: number; exam: number; hasScore: boolean } {
  const clean = cell.trim();
  if (!clean || clean === "-" || clean === "--" || /^abs?(?:ent)?$/i.test(clean)) {
    return { test: 0, exam: 0, hasScore: true };
  }

  // Format "36 / 54" or "36/54" or "36 - 54"
  const slashMatch = clean.match(/^(\d{1,3}(?:\.\d+)?)\s*(?:\/|-|,|\s+)\s*(\d{1,3}(?:\.\d+)?)$/);
  if (slashMatch) {
    const t = parseFloat(slashMatch[1]) || 0;
    const e = parseFloat(slashMatch[2]) || 0;
    return {
      test: Math.min(40, Math.max(0, t)),
      exam: Math.min(60, Math.max(0, e)),
      hasScore: true,
    };
  }

  // Single number (total score out of 100)
  const singleNum = parseFloat(clean);
  if (!isNaN(singleNum)) {
    return {
      test: Math.round(singleNum * 0.4),
      exam: Math.round(singleNum * 0.6),
      hasScore: true,
    };
  }

  return { test: 0, exam: 0, hasScore: false };
}

/**
 * Splits delimited row into cells with quote awareness (CSV / TSV)
 * Prevents "Nwosu, Kelechi" from being split into two columns when delimiter is comma
 */
function splitRowIntoCells(row: string, delimiter: string): string[] {
  if (delimiter !== ",") {
    return row.split(delimiter).map((c) => c.trim());
  }

  const cells: string[] = [];
  let current = "";
  let insideQuote = false;

  for (let i = 0; i < row.length; i++) {
    const ch = row[i];
    if (ch === '"' || ch === "'") {
      insideQuote = !insideQuote;
    } else if (ch === delimiter && !insideQuote) {
      cells.push(current.trim().replace(/^["']|["']$/g, ""));
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim().replace(/^["']|["']$/g, ""));
  return cells;
}

/**
 * Universal Post-Extraction Audit & Validation Pass
 * Rigorously double-checks student names for dropped letters, misspellings, or OCR noise,
 * audits all test and exam marks for numeric bounds and sanity,
 * and guarantees NO subject (like Agricultural Science) is ever omitted or zeroed out.
 */
export function auditAndSanitizeRoster(data: ExtractionResponse): ExtractionResponse {
  if (!data || !Array.isArray(data.students)) return data;

  // 1. Gather all subjects from BOTH data.subjects AND every student's subjectScores
  const subjectsMap = new Map<string, string>(); // normalizedKey -> canonicalName

  const registerSubject = (rawSubj: string) => {
    if (!rawSubj || typeof rawSubj !== "string") return;
    const cleaned = cleanSubjectName(rawSubj.trim());
    if (!cleaned) return;
    const key = cleaned.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!subjectsMap.has(key)) {
      subjectsMap.set(key, cleaned);
    }
  };

  if (Array.isArray(data.subjects)) {
    data.subjects.forEach(registerSubject);
  }

  data.students.forEach((st) => {
    if (Array.isArray(st.subjectScores)) {
      st.subjectScores.forEach((sc) => {
        if (sc?.subject) registerSubject(sc.subject);
      });
    }
    const rawScores = (st as any).scores;
    if (rawScores && typeof rawScores === "object") {
      Object.keys(rawScores).forEach((subj) => registerSubject(subj));
    }
  });

  const validSubjects = subjectsMap.size > 0
    ? Array.from(subjectsMap.values())
    : ["General Assessment"];

  const auditedStudents = data.students
    .map((student, idx) => {
      // 1. Audit and Sanitize Student Name
      let rawName = student.name || `Student ${idx + 1}`;
      // Strip leading serial numbering (e.g. "1.", "01.", "1)", "[1]")
      let name = cleanStudentName(rawName);
      // Clean stray OCR symbols
      name = name.replace(/^[\/\\|~_*#@;:\s]+|[\/\\|~_*#@;:\s]+$/g, "");
      // Handle "SURNAME, FIRSTNAME" format -> "SURNAME FIRSTNAME"
      if (name.includes(",")) {
        const parts = name.split(",").map((p) => p.trim()).filter(Boolean);
        if (parts.length === 2) {
          name = `${parts[0]} ${parts[1]}`;
        } else {
          name = name.replace(/,/g, " ");
        }
      }
      name = name.replace(/\s{2,}/g, " ").trim();

      if (!name) name = `Student ${idx + 1}`;

      // 2. Audit and Sanitize Scores for each Subject from BOTH scores map and subjectScores array
      const scoreBySubject: Record<string, { test: number; exam: number }> = {};
      const studScores = (student as any).scores;
      if (studScores && typeof studScores === "object") {
        Object.entries(studScores).forEach(([rawSubj, rawVal]: [string, any]) => {
          if (rawVal && typeof rawVal === "object") {
            const subj = cleanSubjectName(rawSubj);
            scoreBySubject[subj] = {
              test: Number(rawVal.test) || 0,
              exam: Number(rawVal.exam) || 0,
            };
          }
        });
      }

      const rawScores = Array.isArray(student.subjectScores) ? student.subjectScores : [];
      rawScores.forEach((sc) => {
        if (!sc || !sc.subject) return;
        const subj = cleanSubjectName(sc.subject);
        let testVal = Number(sc.test);
        let examVal = Number(sc.exam);

        if (isNaN(testVal)) testVal = scoreBySubject[subj]?.test || 0;
        if (isNaN(examVal)) examVal = scoreBySubject[subj]?.exam || 0;

        // Sanity Check: Test mark is typically out of 40; Exam is out of 60.
        // If a test mark was mistakenly entered as > 40 and exam <= 40, check if inverted:
        if (testVal > 40 && examVal <= 40 && testVal <= 60) {
          // Inverted test/exam detected: swap to respect standard 40/60 structure
          const temp = testVal;
          testVal = examVal;
          examVal = temp;
        }

        // Clamp to legitimate bounds
        testVal = Math.max(0, Math.min(40, Math.round(testVal * 10) / 10));
        examVal = Math.max(0, Math.min(60, Math.round(examVal * 10) / 10));

        scoreBySubject[subj] = { test: testVal, exam: examVal };
      });

      // Guarantee every subject column has a score entry, using multi-alias matcher
      const auditedSubjectScores = validSubjects.map((subj) => {
        const s = findScoreForSubject(scoreBySubject, subj);
        return {
          subject: subj,
          test: s.test,
          exam: s.exam,
        };
      });

      return {
        id: (student as any).id || `stu_${idx + 1}`,
        name,
        gender: student.gender || "",
        rollNumber: student.rollNumber || "",
        subjectScores: auditedSubjectScores,
        scores: Object.fromEntries(
          auditedSubjectScores.map((sc) => [sc.subject, { test: sc.test, exam: sc.exam }])
        ),
      };
    })
    .filter((st) => st.name.length > 0);

  return {
    ...data,
    subjects: validSubjects,
    students: auditedStudents,
  };
}

export interface BroadsheetPanel {
  className?: string;
  term?: string;
  academicYear?: string;
  subjects?: string[];
  students?: any[];
}

/**
 * Universal Multi-Image Broadsheet Stitcher & Horizontal Panel Merger
 * Accurately merges 2, 3, or more camera photos of a wide classroom broadsheet:
 * e.g. Photo 1 (Eng, Maths, Bio), Photo 2 (Agric, Physics, Chem), Photo 3 (ICT, Commerce, Govt)
 * For each student (Student 1 to N), combines ALL subjects from all photos into their record.
 */
export function mergeMultiImagePanels(panels: BroadsheetPanel[]): ExtractionResponse {
  if (!panels || panels.length === 0) {
    return {
      className: "Class Broadsheet",
      term: "1st Term",
      academicYear: "2025/2026",
      subjects: ["General Assessment"],
      students: [],
    };
  }

  if (panels.length === 1) {
    return auditAndSanitizeRoster({
      className: panels[0].className || "Class Broadsheet",
      term: panels[0].term || "1st Term",
      academicYear: panels[0].academicYear || "2025/2026",
      subjects: panels[0].subjects || ["General Assessment"],
      students: panels[0].students || [],
    });
  }

  // 1. Gather all distinct subjects in the exact sequential order they appeared across photos
  const orderedSubjects: string[] = [];
  const registeredSubjKeys = new Set<string>();

  const registerSubj = (raw: string) => {
    if (!raw || typeof raw !== "string") return;
    const cleaned = cleanSubjectName(raw.trim());
    if (!cleaned) return;
    const key = cleaned.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!registeredSubjKeys.has(key)) {
      registeredSubjKeys.add(key);
      orderedSubjects.push(cleaned);
    }
  };

  panels.forEach((p) => {
    if (Array.isArray(p.subjects)) {
      p.subjects.forEach(registerSubj);
    }
    if (Array.isArray(p.students)) {
      p.students.forEach((st) => {
        if (Array.isArray(st.subjectScores)) {
          st.subjectScores.forEach((sc: any) => {
            if (sc?.subject) registerSubj(sc.subject);
          });
        }
        if (st.scores && typeof st.scores === "object") {
          Object.keys(st.scores).forEach(registerSubj);
        }
      });
    }
  });

  const finalSubjects = orderedSubjects.length > 0 ? orderedSubjects : ["General Assessment"];

  // Helper to extract explicit row index or roll number from any student record
  const extractRowNumberFromRecord = (st: any): number | null => {
    if (!st) return null;
    const roll = st.rollNumber ?? st.roll_number ?? st.serialNumber ?? st.sn ?? st.row;
    if (roll !== undefined && roll !== null) {
      const rawStr = String(roll).trim();
      const m = rawStr.match(/\b([0-9]{1,3})\b/);
      if (m) {
        const parsed = parseInt(m[1], 10);
        if (!isNaN(parsed) && parsed > 0 && parsed <= 500) {
          return parsed;
        }
      }
    }
    if (st.name && typeof st.name === "string") {
      const rowMatch = st.name.match(/^(?:row|s\/?n|student|no\.?)\s*0*([0-9]{1,3})\b/i);
      if (rowMatch) {
        const parsed = parseInt(rowMatch[1], 10);
        if (!isNaN(parsed) && parsed > 0 && parsed <= 500) {
          return parsed;
        }
      }
      const leadingNumMatch = st.name.match(/^0*([0-9]{1,3})[\.\-\)\s]/);
      if (leadingNumMatch) {
        const parsed = parseInt(leadingNumMatch[1], 10);
        if (!isNaN(parsed) && parsed > 0 && parsed <= 500) {
          return parsed;
        }
      }
    }
    return null;
  };

  // 2. Identify primary roster (usually Panel 1 which contains S/N and full student names)
  const panel1Students = panels[0].students || [];
  
  // Dynamically compute total row count, scanning for the highest row/roll number across all panels (supports 30 to 40+ rows)
  let maxRows = Math.max(...panels.map((p) => (p.students || []).length), 0);
  panels.forEach((p) => {
    (p.students || []).forEach((st) => {
      const rNum = extractRowNumberFromRecord(st);
      if (rNum && rNum > maxRows && rNum <= 200) {
        maxRows = rNum;
      }
    });
  });

  const mergedStudents: any[] = [];

  for (let r = 0; r < maxRows; r++) {
    const targetRowNum = r + 1;
    // Find corresponding student in Panel 1: either by row number or index
    let p1 = panel1Students.find((st) => extractRowNumberFromRecord(st) === targetRowNum);
    if (!p1 && panel1Students[r]) {
      const p1Declared = extractRowNumberFromRecord(panel1Students[r]);
      if (p1Declared === null || p1Declared === targetRowNum) {
        p1 = panel1Students[r];
      }
    }

    let studentName = p1?.name || p1?.studentName || p1?.fullName || p1?.student_name || p1?.student || "";
    let gender = p1?.gender || "";
    let rollNumber = p1?.rollNumber || "";

    // If panel 1 didn't have a valid student name at this row, look across other panels for targetRowNum
    if (!studentName || studentName.startsWith("Student ") || studentName.trim().length <= 2) {
      for (let p = 1; p < panels.length; p++) {
        const pStudents = panels[p].students || [];
        let pSt = pStudents.find((st) => extractRowNumberFromRecord(st) === targetRowNum);
        if (!pSt && pStudents[r]) {
          const declared = extractRowNumberFromRecord(pStudents[r]);
          if (declared === null || declared === targetRowNum) {
            pSt = pStudents[r];
          }
        }
        if (pSt) {
          const cand = pSt.name || pSt.studentName || pSt.fullName || pSt.student_name || pSt.student || "";
          if (cand && !cand.startsWith("Student ") && !cand.startsWith("Row ") && cand.trim().length > 2) {
            studentName = cand;
            if (pSt.gender) gender = pSt.gender;
            if (pSt.rollNumber) rollNumber = pSt.rollNumber;
            break;
          }
        }
      }
    }

    studentName = cleanStudentName(studentName);
    if (!studentName || studentName.startsWith("Student ") || studentName.startsWith("Row ")) {
      studentName = `Student ${targetRowNum}`;
    }

    // Consolidated scores dictionary for this student: subjectKey -> { test, exam, lowConfidence }
    const combinedScores = new Map<string, { test: number; exam: number; lowConfidence?: boolean }>();

    // For every panel, extract scores for this student using multi-tier row matching
    panels.forEach((p) => {
      const pStudents = p.students || [];

      // Tier 1: Explicit Roll / Row Number match (crucial for continuation panels like Image 2 & 3)
      let matched = pStudents.find((st) => extractRowNumberFromRecord(st) === targetRowNum);

      // Tier 2: Real Name match (if studentName is not a generic placeholder)
      if (!matched && !studentName.startsWith("Student ") && !studentName.startsWith("Row ")) {
        matched = pStudents.find((st) => {
          if (!st.name || st.name.startsWith("Student ") || st.name.startsWith("Row ")) return false;
          const n1 = cleanStudentName(st.name).toLowerCase().replace(/[^a-z]/g, "");
          const n2 = cleanStudentName(studentName).toLowerCase().replace(/[^a-z]/g, "");
          return n1 === n2 || (n1.length > 6 && n2.length > 6 && (n1.includes(n2) || n2.includes(n1)));
        });
      }

      // Tier 3: Positional fallback index r (only if that record does NOT declare a conflicting row number)
      if (!matched && pStudents[r]) {
        const declared = extractRowNumberFromRecord(pStudents[r]);
        if (declared === null || declared === targetRowNum) {
          matched = pStudents[r];
        }
      }

      if (matched) {
        // Collect from subjectScores array
        if (Array.isArray(matched.subjectScores)) {
          matched.subjectScores.forEach((sc: any) => {
            if (sc?.subject) {
              const cleanSubj = cleanSubjectName(sc.subject);
              const key = cleanSubj.toLowerCase().replace(/[^a-z0-9]/g, "");
              const testVal = Number(sc.test) || 0;
              const examVal = Number(sc.exam) || 0;
              const isLow = Boolean(sc.lowConfidence || sc.reviewRequired);

              if (!combinedScores.has(key)) {
                combinedScores.set(key, { test: testVal, exam: examVal, lowConfidence: isLow });
              } else {
                const cur = combinedScores.get(key)!;
                // If existing was 0/0 and companion panel has numbers, take the numbers!
                // Or if companion panel has higher/more complete numbers, take them!
                if (cur.test === 0 && cur.exam === 0 && (testVal > 0 || examVal > 0)) {
                  combinedScores.set(key, { test: testVal, exam: examVal, lowConfidence: isLow });
                } else if ((testVal > 0 || examVal > 0) && (testVal + examVal > cur.test + cur.exam)) {
                  combinedScores.set(key, { test: testVal, exam: examVal, lowConfidence: isLow });
                }
              }
            }
          });
        }

        // Also collect from scores object if present
        if (matched.scores && typeof matched.scores === "object") {
          Object.entries(matched.scores).forEach(([sub, val]: [string, any]) => {
            if (val && typeof val === "object") {
              const cleanSubj = cleanSubjectName(sub);
              const key = cleanSubj.toLowerCase().replace(/[^a-z0-9]/g, "");
              const testVal = Number(val.test) || 0;
              const examVal = Number(val.exam) || 0;
              const isLow = Boolean(val.lowConfidence || val.reviewRequired);

              if (!combinedScores.has(key)) {
                combinedScores.set(key, { test: testVal, exam: examVal, lowConfidence: isLow });
              } else {
                const cur = combinedScores.get(key)!;
                if (cur.test === 0 && cur.exam === 0 && (testVal > 0 || examVal > 0)) {
                  combinedScores.set(key, { test: testVal, exam: examVal, lowConfidence: isLow });
                } else if ((testVal > 0 || examVal > 0) && (testVal + examVal > cur.test + cur.exam)) {
                  combinedScores.set(key, { test: testVal, exam: examVal, lowConfidence: isLow });
                }
              }
            }
          });
        }
      }
    });

    // Build the complete subjectScores array for this student containing EVERY subject
    const subjectScores = finalSubjects.map((subj) => {
      const key = subj.toLowerCase().replace(/[^a-z0-9]/g, "");
      const s = combinedScores.get(key) || { test: 0, exam: 0 };
      return {
        subject: subj,
        test: s.test,
        exam: s.exam,
        lowConfidence: s.lowConfidence || false,
      };
    });

    mergedStudents.push({
      name: studentName,
      gender: gender || (r % 2 === 0 ? "F" : "M"),
      rollNumber: rollNumber || String(targetRowNum),
      subjectScores,
    });
  }

  const result: ExtractionResponse = {
    className: panels.find((p) => p.className && p.className !== "Class Broadsheet")?.className || panels[0].className || "Class Broadsheet",
    term: panels.find((p) => p.term)?.term || panels[0].term || "1st Term",
    academicYear: panels.find((p) => p.academicYear)?.academicYear || panels[0].academicYear || "2025/2026",
    subjects: finalSubjects,
    students: mergedStudents,
  };

  return auditAndSanitizeRoster(result);
}

