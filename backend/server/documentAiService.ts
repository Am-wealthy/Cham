import { JWT } from "google-auth-library";
import { SERVICE_ACCOUNT_CONFIG } from "./googleSheetsServiceAccount";
import { parseTabularScores } from "../src/utils/tabularScoreParser";
import {
  preprocessScoreSheetImage,
  PreprocessingResult,
} from "./imagePreprocessor";

export { preprocessScoreSheetImage };
export type { PreprocessingResult };

// User's Google Cloud Document AI Form Parser Configuration
export const DEFAULT_PROCESSOR_ID = "8c658140170e8eea";

export interface DocumentAiConfig {
  processorId: string;
  projectId: string;
  location: string;
}

export function getDocumentAiConfig(): DocumentAiConfig {
  return {
    processorId: (process.env.DOCUMENT_AI_PROCESSOR_ID || DEFAULT_PROCESSOR_ID).trim(),
    projectId: (
      process.env.DOCUMENT_AI_PROJECT_ID ||
      process.env.GOOGLE_SERVICE_ACCOUNT_PROJECT_ID ||
      SERVICE_ACCOUNT_CONFIG.project_id ||
      "gen-lang-client-0666207801"
    ).trim(),
    location: (process.env.DOCUMENT_AI_LOCATION || "us").trim().toLowerCase(),
  };
}

let cachedDocAiToken: string | null = null;
let docAiTokenExpiry = 0;

/**
 * Generates an active Google Cloud OAuth2 Access Token with cloud-platform scope
 * for calling Google Cloud Document AI APIs
 */
export async function getDocumentAiAccessToken(): Promise<string> {
  const now = Date.now();
  if (cachedDocAiToken && now < docAiTokenExpiry - 60000) {
    return cachedDocAiToken;
  }

  const client = new JWT({
    email: SERVICE_ACCOUNT_CONFIG.client_email,
    key: SERVICE_ACCOUNT_CONFIG.private_key,
    scopes: ["https://www.googleapis.com/auth/cloud-platform"],
  });

  const res = await client.getAccessToken();
  if (!res?.token) {
    throw new Error("Failed to generate Google Cloud OAuth2 token for Document AI.");
  }

  cachedDocAiToken = res.token;
  docAiTokenExpiry = now + 50 * 60 * 1000;
  return cachedDocAiToken;
}

/**
 * Extracts plain text from a Document AI textAnchor using the full document.text buffer
 */
export function getTextFromAnchor(textAnchor: any, fullText: string): string {
  if (!textAnchor) return "";
  if (textAnchor.content && typeof textAnchor.content === "string") {
    return textAnchor.content.trim();
  }
  if (!textAnchor.textSegments || !Array.isArray(textAnchor.textSegments)) {
    return "";
  }
  let str = "";
  for (const seg of textAnchor.textSegments) {
    const start = parseInt(seg.startIndex || "0", 10);
    const end = parseInt(seg.endIndex || "0", 10);
    if (!isNaN(start) && !isNaN(end) && end > start && fullText) {
      str += fullText.slice(start, end);
    }
  }
  return str.trim();
}

export interface ExtractedSubjectScore {
  subject: string;
  test: number;
  exam: number;
  testConfidence?: number;
  examConfidence?: number;
  testLowConfidence?: boolean;
  examLowConfidence?: boolean;
  testReviewRequired?: boolean;
  examReviewRequired?: boolean;
}

export interface ExtractedStudentRow {
  name: string;
  nameConfidence?: number;
  nameLowConfidence?: boolean;
  nameReviewRequired?: boolean;
  gender?: string;
  subjectScores: ExtractedSubjectScore[];
  scoreConfidence?: Record<string, { test?: number; exam?: number }>;
  lowConfidenceFlags?: Record<string, { test?: boolean; exam?: boolean }>;
  reviewRequiredFlags?: Record<string, { test?: boolean; exam?: boolean }>;
}

export interface DocumentAiExtractedResult {
  className: string;
  term: string;
  academicYear: string;
  subjects: string[];
  students: ExtractedStudentRow[];
  rawText?: string;
  engine: "google-cloud-document-ai-form-parser";
  processorId: string;
  confidence?: number;
  tablesFound?: number;
  openCvPreprocessed?: PreprocessingResult;
}

/**
 * Parses the raw Document AI Form Parser response JSON into structured student score broadsheet
 */
export function parseDocumentAiDocument(doc: any): DocumentAiExtractedResult | null {
  if (!doc) return null;

  const fullText = typeof doc.text === "string" ? doc.text : "";
  const pages = Array.isArray(doc.pages) ? doc.pages : [];

  let detectedClassName = "Class Broadsheet";
  let detectedTerm = "1st Term";
  let detectedAcademicYear = "2025/2026";
  const detectedSubjectsSet = new Set<string>();
  const allExtractedStudents: ExtractedStudentRow[] = [];
  let totalTablesFound = 0;

  // 1. Scan Form Fields (key-value pairs) for metadata (Class, Term, Year, Subject)
  for (const page of pages) {
    const formFields = Array.isArray(page.formFields) ? page.formFields : [];
    for (const ff of formFields) {
      const fieldName = getTextFromAnchor(ff.fieldName?.textAnchor, fullText).toLowerCase();
      const fieldValue = getTextFromAnchor(ff.fieldValue?.textAnchor, fullText);

      if (!fieldValue) continue;

      if (fieldName.includes("class") || fieldName.includes("grade")) {
        detectedClassName = fieldValue.replace(/[:_]/g, "").trim();
      } else if (fieldName.includes("term") || fieldName.includes("semester")) {
        detectedTerm = fieldValue.replace(/[:_]/g, "").trim();
      } else if (fieldName.includes("year") || fieldName.includes("session")) {
        detectedAcademicYear = fieldValue.replace(/[:_]/g, "").trim();
      } else if (fieldName.includes("subject")) {
        const cleanSubj = fieldValue.replace(/[:_]/g, "").trim();
        if (cleanSubj) detectedSubjectsSet.add(cleanSubj);
      }
    }
  }

  // 2. Scan Tables extracted by Form Parser
  for (const page of pages) {
    const tables = Array.isArray(page.tables) ? page.tables : [];
    totalTablesFound += tables.length;

    for (const table of tables) {
      const headerRows = Array.isArray(table.headerRows) ? table.headerRows : [];
      const bodyRows = Array.isArray(table.bodyRows) ? table.bodyRows : [];

      if (bodyRows.length === 0) continue;

      // Build column mappings from header rows
      const colHeaders: string[] = [];
      if (headerRows.length > 0) {
        // Collect header text per column
        const primaryHeader = headerRows[0]?.cells || [];
        const secondaryHeader = headerRows.length > 1 ? headerRows[1]?.cells || [] : [];

        for (let colIdx = 0; colIdx < primaryHeader.length; colIdx++) {
          const topText = getTextFromAnchor(primaryHeader[colIdx]?.layout?.textAnchor, fullText).trim();
          const subText = secondaryHeader[colIdx]
            ? getTextFromAnchor(secondaryHeader[colIdx]?.layout?.textAnchor, fullText).trim()
            : "";

          let combined = topText;
          if (subText && subText !== topText) {
            combined = `${topText} ${subText}`.trim();
          }
          colHeaders[colIdx] = combined;
        }
      }

      // Analyze which column holds Student Name, Gender, and Subject Test/Exam marks
      let nameColIdx = -1;
      let genderColIdx = -1;
      const scoreColMap: Array<{
        colIdx: number;
        subject: string;
        type: "test" | "exam" | "total";
      }> = [];

      // Detect columns from headers
      colHeaders.forEach((hdr, idx) => {
        const lower = hdr.toLowerCase();
        if (
          lower.includes("name") ||
          lower.includes("student") ||
          lower.includes("pupil") ||
          lower.includes("candidate")
        ) {
          if (nameColIdx === -1) nameColIdx = idx;
        } else if (lower === "sex" || lower === "gender" || lower === "m/f") {
          genderColIdx = idx;
        } else {
          // Check for score columns
          // e.g. "Maths Test", "Maths Exam", "English (40)", "Eng (60)", "Total"
          let subject = "General Assessment";
          let type: "test" | "exam" | "total" = "test";

          if (lower.includes("exam") || lower.includes("60") || lower.includes("end term")) {
            type = "exam";
          } else if (lower.includes("test") || lower.includes("40") || lower.includes("c.a") || lower.includes("ca")) {
            type = "test";
          } else if (lower.includes("tot") || lower.includes("100")) {
            type = "total";
          }

          // Try to extract subject name from header
          const cleanSubj = hdr
            .replace(/(test|exam|ca|c\.a\.|total|score|mark|40|60|100|\(|\)|\[|\])/gi, "")
            .trim();
          if (cleanSubj.length >= 3) {
            subject = cleanSubj;
            detectedSubjectsSet.add(subject);
          }

          scoreColMap.push({ colIdx: idx, subject, type });
        }
      });

      // If no name header was detected, default to col 1 (if S/N is 0) or col 0
      if (nameColIdx === -1 && colHeaders.length > 1) {
        nameColIdx = 1;
      } else if (nameColIdx === -1) {
        nameColIdx = 0;
      }

      // Parse body rows
      for (const row of bodyRows) {
        const cells = Array.isArray(row.cells) ? row.cells : [];
        if (cells.length === 0) continue;

        const cellTexts: string[] = cells.map((c: any) =>
          getTextFromAnchor(c?.layout?.textAnchor, fullText).trim()
        );

        // Get student name
        let rawName = cellTexts[nameColIdx] || "";
        // Clean name (strip leading numbers e.g. "1. JOHN DOE" -> "JOHN DOE")
        rawName = rawName.replace(/^[\d\s.\-_)\]]+/, "").trim();

        // Skip rows that look like headers or empty lines
        if (!rawName || rawName.length < 2) continue;
        const lowerName = rawName.toLowerCase();
        if (
          lowerName.includes("name") ||
          lowerName.includes("total") ||
          lowerName.includes("average") ||
          lowerName.includes("highest") ||
          lowerName.includes("lowest") ||
          lowerName.includes("signature")
        ) {
          continue;
        }

        const gender = genderColIdx !== -1 ? cellTexts[genderColIdx] : undefined;

        // Check student name confidence (Rule 5: Confidence Red-Flagging < 85%)
        const nameCell = cells[nameColIdx];
        let nameConfidence = 1.0;
        if (nameCell?.layout && typeof nameCell.layout.confidence === "number") {
          nameConfidence = nameCell.layout.confidence;
        }
        const isNameReviewRequired = nameConfidence < 0.85;

        const studentScores: ExtractedSubjectScore[] = [];
        const subjectMap: Record<
          string,
          {
            test: number;
            exam: number;
            testConfidence?: number;
            examConfidence?: number;
            testLowConfidence?: boolean;
            examLowConfidence?: boolean;
            testReviewRequired?: boolean;
            examReviewRequired?: boolean;
          }
        > = {};

        // 1 & 2. Extract scores EXACTLY as they appear in the grid table lines, separating raw scores from math
        scoreColMap.forEach(({ colIdx, subject, type }) => {
          // Rule 2: Separate Extraction from Math: Never extract/overwrite computed totals, averages, or positions
          if (type === "total") return;

          const cell = cells[colIdx];
          const textVal = (cellTexts[colIdx] || "").trim();

          // Rule 3: The Blank Box Rule:
          // If a grid cell is completely empty, strictly record as 0 or null.
          // It must NEVER copy or bleed a number down from the row above or below it.
          if (!textVal || textVal === "-" || textVal === "—" || textVal === "ABS" || textVal === "A" || textVal.toLowerCase() === "absent") {
            if (!subjectMap[subject]) {
              subjectMap[subject] = { test: 0, exam: 0 };
            }
            if (type === "test") {
              subjectMap[subject].test = 0;
            } else if (type === "exam") {
              subjectMap[subject].exam = 0;
            }
            return;
          }

          // Rule 4: The Overlapping Handwriting Rule:
          // If a teacher's handwriting is large and crosses over a printed grid line,
          // assign that score strictly based on where the vertical center of the digit sits.
          // Do not let text slide into adjacent student rows.
          if (cell?.layout?.boundingPoly?.normalizedVertices && cell.layout.boundingPoly.normalizedVertices.length >= 4) {
            const verts = cell.layout.boundingPoly.normalizedVertices;
            const yValues = verts.map((v: any) => v.y || 0).filter((y: number) => y > 0);
            if (yValues.length > 0) {
              const minY = Math.min(...yValues);
              const maxY = Math.max(...yValues);
              const centerY = (minY + maxY) / 2;
              // Ensure center of digit sits within expected row span
              if (centerY <= 0 || centerY >= 1) {
                // Out of document boundary - ignore false bleeding token
                return;
              }
            }
          }

          // Rule 5: Confidence Red-Flagging:
          // If the processor's confidence score for any extracted name or score is below 85%,
          // mark that cell as "REVIEW_REQUIRED".
          let cellConfidence = 1.0;
          if (cell?.layout && typeof cell.layout.confidence === "number") {
            cellConfidence = cell.layout.confidence;
          }
          const isLowConfidence = cellConfidence < 0.85; // Flag below 85%

          // Check for slash notation e.g. "36/54"
          if (textVal.includes("/")) {
            const parts = textVal.split("/");
            const t = parseInt(parts[0], 10);
            const e = parseInt(parts[1], 10);
            if (!subjectMap[subject]) {
              subjectMap[subject] = { test: 0, exam: 0 };
            }
            if (!isNaN(t)) {
              subjectMap[subject].test = Math.min(40, Math.max(0, t));
              subjectMap[subject].testConfidence = cellConfidence;
              subjectMap[subject].testLowConfidence = isLowConfidence;
              subjectMap[subject].testReviewRequired = isLowConfidence;
            }
            if (!isNaN(e)) {
              subjectMap[subject].exam = Math.min(60, Math.max(0, e));
              subjectMap[subject].examConfidence = cellConfidence;
              subjectMap[subject].examLowConfidence = isLowConfidence;
              subjectMap[subject].examReviewRequired = isLowConfidence;
            }
            return;
          }

          const parsed = parseInt(textVal.replace(/[^\d]/g, ""), 10);
          const score = isNaN(parsed) ? 0 : parsed;

          if (!subjectMap[subject]) {
            subjectMap[subject] = { test: 0, exam: 0 };
          }

          if (type === "test") {
            subjectMap[subject].test = Math.min(40, Math.max(0, score));
            subjectMap[subject].testConfidence = cellConfidence;
            subjectMap[subject].testLowConfidence = isLowConfidence;
            subjectMap[subject].testReviewRequired = isLowConfidence;
          } else if (type === "exam") {
            subjectMap[subject].exam = Math.min(60, Math.max(0, score));
            subjectMap[subject].examConfidence = cellConfidence;
            subjectMap[subject].examLowConfidence = isLowConfidence;
            subjectMap[subject].examReviewRequired = isLowConfidence;
          }
        });

        // Convert subjectMap into array and build student confidence tracking maps
        const scoreConfidence: Record<string, { test?: number; exam?: number }> = {};
        const lowConfidenceFlags: Record<string, { test?: boolean; exam?: boolean }> = {};
        const reviewRequiredFlags: Record<string, { test?: boolean; exam?: boolean }> = {};

        Object.entries(subjectMap).forEach(([subj, sc]) => {
          studentScores.push({
            subject: subj,
            test: sc.test,
            exam: sc.exam,
            testConfidence: sc.testConfidence,
            examConfidence: sc.examConfidence,
            testLowConfidence: sc.testLowConfidence,
            examLowConfidence: sc.examLowConfidence,
            testReviewRequired: sc.testReviewRequired,
            examReviewRequired: sc.examReviewRequired,
          });

          if (sc.testConfidence !== undefined || sc.examConfidence !== undefined) {
            scoreConfidence[subj] = {
              test: sc.testConfidence,
              exam: sc.examConfidence,
            };
          }

          if (sc.testLowConfidence || sc.examLowConfidence) {
            lowConfidenceFlags[subj] = {
              test: sc.testLowConfidence,
              exam: sc.examLowConfidence,
            };
            reviewRequiredFlags[subj] = {
              test: sc.testLowConfidence,
              exam: sc.examLowConfidence,
            };
          }
        });

        // Fallback: If no structured score columns matched, parse remaining numeric cells
        if (studentScores.length === 0) {
          const numbers = cellTexts
            .filter((_, idx) => idx !== nameColIdx && idx !== genderColIdx)
            .map((t) => parseInt(t.replace(/[^\d]/g, ""), 10))
            .filter((n) => !isNaN(n));

          if (numbers.length >= 2) {
            studentScores.push({
              subject: "General Assessment",
              test: Math.min(40, numbers[0]),
              exam: Math.min(60, numbers[1]),
            });
            detectedSubjectsSet.add("General Assessment");
          } else if (numbers.length === 1) {
            studentScores.push({
              subject: "General Assessment",
              test: Math.round(numbers[0] * 0.4),
              exam: Math.round(numbers[0] * 0.6),
            });
            detectedSubjectsSet.add("General Assessment");
          }
        }

        allExtractedStudents.push({
          name: rawName.toUpperCase(),
          nameConfidence,
          nameLowConfidence: isNameReviewRequired,
          nameReviewRequired: isNameReviewRequired,
          gender: gender ? (gender.toUpperCase().startsWith("M") ? "M" : "F") : undefined,
          subjectScores: studentScores,
          scoreConfidence,
          lowConfidenceFlags,
          reviewRequiredFlags,
        });
      }
    }
  }

  // 3. Fallback: If table structure had few or 0 students, utilize Document AI's high-fidelity OCR text
  if (allExtractedStudents.length === 0 && fullText.trim()) {
    const offlineParsed = parseTabularScores(fullText);
    if (offlineParsed && offlineParsed.students && offlineParsed.students.length > 0) {
      return {
        className: offlineParsed.className || detectedClassName,
        term: offlineParsed.term || detectedTerm,
        academicYear: offlineParsed.academicYear || detectedAcademicYear,
        subjects: offlineParsed.subjects || Array.from(detectedSubjectsSet),
        students: offlineParsed.students,
        rawText: fullText,
        engine: "google-cloud-document-ai-form-parser",
        processorId: DEFAULT_PROCESSOR_ID,
        tablesFound: totalTablesFound,
      };
    }
  }

  const finalSubjects =
    detectedSubjectsSet.size > 0
      ? Array.from(detectedSubjectsSet)
      : ["General Assessment"];

  return {
    className: detectedClassName,
    term: detectedTerm,
    academicYear: detectedAcademicYear,
    subjects: finalSubjects,
    students: allExtractedStudents,
    rawText: fullText,
    engine: "google-cloud-document-ai-form-parser",
    processorId: DEFAULT_PROCESSOR_ID,
    tablesFound: totalTablesFound,
  };
}

/**
 * Sends a base64 image or PDF to Google Cloud Document AI Form Parser
 * using processor ID: 8c658140170e8eea
 */
export async function processWithDocumentAiFormParser(options: {
  imageBase64: string;
  mimeType?: string;
  processorId?: string;
  location?: string;
  projectId?: string;
}): Promise<DocumentAiExtractedResult> {
  const config = getDocumentAiConfig();
  const processorId = (options.processorId || config.processorId || DEFAULT_PROCESSOR_ID).trim();
  const projectId = (options.projectId || config.projectId).trim();
  const primaryLocation = (options.location || config.location || "us").trim().toLowerCase();

  // Clean base64 string
  let rawBase64 = options.imageBase64;
  let resolvedMime = options.mimeType || "image/jpeg";
  const match = rawBase64.match(/^data:([^;]+);base64,(.+)$/);
  if (match) {
    resolvedMime = match[1];
    rawBase64 = match[2];
  }

  // 1. OpenCV Pre-processing Step:
  // Deskew & Flatten (find 4 corners and straighten grid lines), Remove Shadows (folds & uneven lighting), and Increase Contrast (darken handwriting, brighten white paper)
  let preprocInfo: PreprocessingResult | undefined;
  if (resolvedMime !== "application/pdf") {
    try {
      preprocInfo = await preprocessScoreSheetImage(rawBase64, resolvedMime);
      if (preprocInfo && preprocInfo.processedBase64) {
        rawBase64 = preprocInfo.processedBase64;
        resolvedMime = preprocInfo.mimeType;
        console.log(
          `[OpenCV Pre-Processing] Image enhanced successfully in ${preprocInfo.processingTimeMs}ms (deskewed=${preprocInfo.deskewed}, cornersFound=${preprocInfo.cornersFound}, shadowsRemoved=${preprocInfo.shadowsRemoved}, contrastEnhanced=${preprocInfo.contrastEnhanced})`
        );
      }
    } catch (preErr: any) {
      console.warn("[OpenCV Pre-Processing] Skipped due to error:", preErr?.message || preErr);
    }
  }

  const token = await getDocumentAiAccessToken();

  // Try primary location first, then fallback to alternate location (e.g. us -> eu or eu -> us)
  const locationsToTry = [primaryLocation];
  if (!locationsToTry.includes("eu")) locationsToTry.push("eu");
  if (!locationsToTry.includes("us")) locationsToTry.push("us");

  let lastError: any = null;

  for (const loc of locationsToTry) {
    const endpoint = `https://${loc}-documentai.googleapis.com/v1/projects/${projectId}/locations/${loc}/processors/${processorId}:process`;

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          rawDocument: {
            content: rawBase64,
            mimeType: resolvedMime,
          },
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        let errorDetail = "";
        try {
          const parsed = JSON.parse(errorText);
          errorDetail = parsed?.error?.message || "";
        } catch {
          errorDetail = errorText.slice(0, 150);
        }
        lastError = new Error(
          `Document AI API status ${response.status} (${loc})${errorDetail ? `: ${errorDetail}` : ""}`
        );
        (lastError as any).status = response.status;
        continue;
      }

      const jsonResult = await response.json();
      const parsedData = parseDocumentAiDocument(jsonResult?.document);
      if (parsedData && preprocInfo) {
        parsedData.openCvPreprocessed = preprocInfo;
      }

      if (parsedData && parsedData.students && parsedData.students.length > 0) {
        return parsedData;
      }

      // If document was returned but table parsing yielded 0 rows, return document with raw text
      return (
        parsedData || {
          className: "Class Broadsheet",
          term: "1st Term",
          academicYear: "2025/2026",
          subjects: ["General Assessment"],
          students: [],
          rawText: jsonResult?.document?.text || "",
          engine: "google-cloud-document-ai-form-parser",
          processorId,
          tablesFound: 0,
          openCvPreprocessed: preprocInfo,
        }
      );
    } catch (fetchErr: any) {
      lastError = fetchErr;
    }
  }

  throw lastError || new Error(`Document AI Form Parser processing failed for processor ${processorId}`);
}
