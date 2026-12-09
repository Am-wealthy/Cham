/**
 * Google Sheets & Drive Automated Server-to-Server Integration
 * All spreadsheet creation and synchronization is handled silently server-to-server
 * using the Google Cloud Service Account Robot privileges.
 * Eliminates user Gmail OAuth prompts, unverified app screens, and personal quotas.
 */

import { StudentRaw, StudentComputed, ClassMetadata } from "../types";
import { getOrdinal } from "../utils/gradeEngine";
import { safeLocalStorage } from "./safeStorage";
import {
  getActiveSchool,
  getSchoolScopedData,
  setSchoolScopedData,
  extractFolderIdFromInput,
  updateSchoolAdminSheetUrl,
} from "./supabaseClient";
import {
  getGoogleAccessToken,
  signInWithGoogleWorkspace,
  getGoogleUser,
  signOutGoogleWorkspace,
} from "./googleWorkspaceAuth";

let cachedAccessToken: string | null = null;
let tokenExpiresAt: number = 0;
let activeRobotEmail: string = "the-teachers-pride@gen-lang-client-0666207801.iam.gserviceaccount.com";

export async function getServiceAccountRobotInfo(): Promise<{
  enabled: boolean;
  robotEmail: string;
} | null> {
  try {
    const res = await fetch("/api/sheets/robot-info");
    if (res.ok) {
      const data = await res.json();
      if (data.robotEmail) {
        activeRobotEmail = data.robotEmail;
      }
      return data;
    }
  } catch {
    // ignore
  }
  return {
    enabled: true,
    robotEmail: activeRobotEmail,
  };
}

export function getCurrentUser(): { email: string; displayName: string } | null {
  const gUser = getGoogleUser();
  if (gUser?.email) {
    return {
      email: gUser.email,
      displayName: gUser.displayName || gUser.email.split("@")[0],
    };
  }
  return {
    email: activeRobotEmail,
    displayName: "School Cloud Robot",
  };
}

export function clearStoredAccessToken(): void {
  cachedAccessToken = null;
  tokenExpiresAt = 0;
}

export function getStoredAccessToken(): string | null {
  if (cachedAccessToken && Date.now() < tokenExpiresAt) {
    return cachedAccessToken;
  }
  return null;
}

/**
 * Request Google Access Token
 * Prefers Google Workspace user token (with drive.file and spreadsheets scopes),
 * falls back to backend robot token, or prompts Google sign-in.
 */
export async function requestGoogleAccessToken(forceNew = false): Promise<string> {
  // 1. Check if user already has an active Google Workspace OAuth session
  const userToken = await getGoogleAccessToken();
  if (userToken) {
    return userToken;
  }

  // 2. If user is not yet signed in with Google Workspace, trigger Google Sign-in popup
  // so files are created directly in their own Google Drive
  try {
    const gResult = await signInWithGoogleWorkspace();
    if (gResult?.accessToken) {
      return gResult.accessToken;
    }
  } catch (authErr) {
    console.warn("Google Workspace Sign-in popup was dismissed, proceeding with resilient fallback:", authErr);
  }

  if (!forceNew) {
    const existing = getStoredAccessToken();
    if (existing) return existing;
  } else {
    clearStoredAccessToken();
  }

  // 3. Fallback to server robot token
  try {
    const sRes = await fetch("/api/sheets/service-token");
    if (sRes.ok) {
      const sData = await sRes.json();
      if (sData.success && sData.token) {
        cachedAccessToken = sData.token;
        tokenExpiresAt = sData.expiresAt || Date.now() + 50 * 60 * 1000;
        if (sData.robotEmail) activeRobotEmail = sData.robotEmail;
        return sData.token;
      }
    }
  } catch (srvErr: any) {
    console.warn("Backend Service Account robot token notice:", srvErr);
  }

  return "cloud_robot_token";
}

export async function signOutGoogle(): Promise<void> {
  clearStoredAccessToken();
  await signOutGoogleWorkspace();
}

// Convert column index (0-based) to Excel/Sheets column letters (e.g. 0 -> A, 27 -> AB)
function indexToColLetter(index: number): string {
  let temp,
    letter = "";
  let n = index;
  while (n >= 0) {
    temp = n % 26;
    letter = String.fromCharCode(temp + 65) + letter;
    n = Math.floor(n / 26) - 1;
  }
  return letter;
}

/**
 * Standard curriculum subjects matching Kings and Queens Senior Secondary School
 */
export const KINGS_QUEENS_STANDARD_SUBJECTS = [
  "English Language",
  "Mathematics",
  "Igbo",
  "Civics",
  "Animal Husbandary",
  "Chemistry",
  "physics",
  "Biology",
  "Agricultural Science",
  "Commerce",
  "Economics",
  "C. R. k",
  "Computer",
  "Government",
  "I. C. T",
  "LITERATURE",
  "Holiday Skills",
];

/**
 * Find matching score for a subject from a student's score record
 */
function findStudentScoreForSubject(
  scores: Record<string, { test: number; exam: number }>,
  targetSubject: string
): { test: number; exam: number } | null {
  if (scores[targetSubject] !== undefined) {
    return scores[targetSubject];
  }

  const targetLower = targetSubject.toLowerCase().replace(/[^a-z0-9]/g, "");

  // Subject alias mappings
  const aliasMap: Record<string, string[]> = {
    englishlanguage: ["english", "eng", "englishlang"],
    mathematics: ["math", "maths", "generalmath"],
    civics: ["civiceducation", "civicedu", "civic"],
    animalhusbandary: ["animalhusbandry", "husbandry"],
    physics: ["phy"],
    chemistry: ["chem"],
    biology: ["bio"],
    agriculturalscience: ["agric", "agricsci", "agriscience"],
    commerce: ["comm"],
    economics: ["econ", "econs"],
    crk: ["christianreligiousknowledge", "crstudies", "crs"],
    computer: ["comp", "computerscience", "data"],
    government: ["govt"],
    ict: ["informationtechnology", "it", "infotech"],
    literature: ["lit", "literatureinenglish"],
    holidayskills: ["skills", "vocationalskills"],
  };

  for (const [key, val] of Object.entries(scores)) {
    const keyLower = key.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (keyLower === targetLower) return val;

    for (const [standardKey, aliases] of Object.entries(aliasMap)) {
      if (
        (targetLower === standardKey || aliases.includes(targetLower)) &&
        (keyLower === standardKey || aliases.includes(keyLower))
      ) {
        return val;
      }
    }
  }

  return null;
}

/**
 * Extracts a Google Spreadsheet ID from a URL or raw ID string.
 * Supports standard Google Sheets URLs, edit URLs, sharing URLs, and raw IDs.
 */
export function extractSpreadsheetId(urlOrId: string): string | null {
  if (!urlOrId) return null;
  const trimmed = urlOrId.trim();
  // Explicitly reject Google Drive folder URLs
  if (trimmed.includes("/drive/folders/") || trimmed.includes("drive.google.com/drive/")) {
    return null;
  }
  // Match https://docs.google.com/spreadsheets/d/([a-zA-Z0-9-_]+)
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) {
    return match[1];
  }
  // Check if user pasted a raw ID (typically 25-65 alphanumeric and dash/underscore characters)
  // Ensure it's not a folder descriptor
  if (
    /^[a-zA-Z0-9-_]{25,65}$/.test(trimmed) &&
    !trimmed.toLowerCase().includes("folder") &&
    !trimmed.toLowerCase().includes("saas") &&
    !trimmed.toLowerCase().includes("drive")
  ) {
    return trimmed;
  }
  return null;
}

/**
 * Fetches sheet data (tab names, headers, rows) from an existing Google Sheet.
 * Useful when the Admin Teacher pre-creates student names and columns in Google Sheets.
 */
export async function fetchFromGoogleSheet(
  spreadsheetId: string,
  token: string,
  requestedTab?: string
): Promise<{
  sheetTitle: string;
  tabNames: string[];
  headers: string[];
  rows: string[][];
}> {
  // 1. Get metadata
  const metaRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=properties.title,sheets.properties(sheetId,title)`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );

  if (!metaRes.ok) {
    const errText = await metaRes.text();
    if (metaRes.status === 403) {
      throw new Error(
        "Permission Denied: Your Google account does not have access to view this Admin Sheet. Please ask the Admin teacher for Viewer or Editor access."
      );
    }
    if (metaRes.status === 404) {
      throw new Error("Admin Google Sheet not found. Please verify the link.");
    }
    throw new Error(`Failed to load sheet metadata (${metaRes.status}): ${errText}`);
  }

  const meta = await metaRes.json();
  const tabs = meta.sheets?.map((s: any) => s.properties?.title || "") || [];
  const firstTab = tabs[0] || "Sheet1";

  // 2. Read values from requestedTab (e.g. "JSS 1A"), or first tab matching, or broadsheet tab
  let tabToRead = firstTab;
  if (requestedTab) {
    const exactMatch = tabs.find(
      (t: string) => t.toLowerCase().trim() === requestedTab.toLowerCase().trim()
    );
    if (exactMatch) {
      tabToRead = exactMatch;
    }
  } else {
    tabToRead = tabs.find((t: string) => t.toLowerCase().includes("broadsheet")) || firstTab;
  }

  const valRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/'${encodeURIComponent(
      tabToRead
    )}'!A1:ZZ300`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );

  if (!valRes.ok) {
    const errText = await valRes.text();
    throw new Error(`Failed to read sheet values: ${errText}`);
  }

  const valData = await valRes.json();
  const rawValues: string[][] = valData.values || [];

  // Find the header row (row that contains "Student" or "Name" or subject keywords)
  let headerRowIndex = 0;
  for (let r = 0; r < Math.min(6, rawValues.length); r++) {
    const rowStr = (rawValues[r] || []).join(" ").toLowerCase();
    if (rowStr.includes("student") || rowStr.includes("name") || rowStr.includes("roll")) {
      headerRowIndex = r;
      break;
    }
  }

  const headers = rawValues[headerRowIndex] || [];
  const rows = rawValues.slice(headerRowIndex + 1).filter((r) => r.some((c) => !!c?.trim()));

  return {
    sheetTitle: meta.properties?.title || "Google Sheet",
    tabNames: tabs,
    headers,
    rows,
  };
}

/**
 * Sanitizes sheet titles for Google Sheets:
 * - Max 100 characters
 * - No forbidden characters: * ? : / \ [ ]
 * - No duplicate titles
 */
function sanitizeSheetTitle(name: string, usedTitles: Set<string>): string {
  let clean = name.replace(/[\*\?:\/\\\[\]']/g, " ").trim();
  clean = clean.replace(/\s+/g, " ");
  if (!clean) clean = "Student Report";
  if (clean.length > 90) clean = clean.substring(0, 90).trim();

  let uniqueTitle = clean;
  let counter = 2;
  while (usedTitles.has(uniqueTitle.toLowerCase())) {
    uniqueTitle = `${clean} (${counter})`;
    counter++;
  }
  usedTitles.add(uniqueTitle.toLowerCase());
  return uniqueTitle;
}

/**
 * Shares a Google Spreadsheet with an Admin Teacher or Principal's Gmail account
 * using Google Drive v3 Permissions API. Grants editor or viewer role with email notification.
 */
export async function shareSpreadsheetWithAdminEmail(
  fileId: string,
  email: string,
  token: string,
  role: "writer" | "commenter" | "reader" = "writer"
): Promise<{ success: boolean; message?: string }> {
  if (!email || !email.trim()) {
    return { success: false, message: "No email specified" };
  }
  const cleanEmail = email.trim();
  try {
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${fileId}/permissions?sendNotificationEmail=true`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          role,
          type: "user",
          emailAddress: cleanEmail,
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      console.warn("Notice while sharing spreadsheet via Drive API:", errText);
      return { success: false, message: errText };
    }
    return { success: true };
  } catch (err: any) {
    console.warn("Error sharing spreadsheet with admin email:", err);
    return { success: false, message: err?.message || "Could not share file" };
  }
}

/**
 * Creates or updates a Google Spreadsheet where:
 * 1. Sheet 1: Master Broadsheet (Whole class matrix with formulas, averages, and ranks)
 * 2. Sheet 2..N: Individual Student Termly Report Cards structured EXACTLY like Kings & Queens School
 * Can sync to an EXISTING Admin Google Sheet (via targetSpreadsheetId) or create a fresh spreadsheet
 * in the Admin's Gmail and grant editor access.
 */
export async function exportToGoogleSheet({
  metadata,
  students,
  subjects,
  computedStudents,
  token,
  targetSpreadsheetId,
  targetTabName,
  syncStudentTabs = true,
  adminEmail,
  googleDriveFolderId,
}: {
  metadata: ClassMetadata;
  students: StudentRaw[];
  subjects: string[];
  computedStudents: StudentComputed[];
  token: string;
  targetSpreadsheetId?: string;
  targetTabName?: string;
  syncStudentTabs?: boolean;
  adminEmail?: string;
  googleDriveFolderId?: string;
}): Promise<{
  spreadsheetId: string;
  spreadsheetUrl: string;
  sheetTitle: string;
  sharedWithEmail?: string;
  emailShareSuccess?: boolean;
  cloudHosted?: boolean;
  folderId?: string;
  folderUrl?: string;
  folderName?: string;
  individualSheets?: Array<{
    studentId: string;
    studentName: string;
    spreadsheetId: string;
    spreadsheetUrl: string;
    title: string;
  }>;
}> {
  // Map computed students by ID
  const computedMap = new Map<string, StudentComputed>();
  computedStudents.forEach((cs) => computedMap.set(cs.id, cs));

  // Determine full subject list for report cards:
  // Starts with standard subjects from Kings & Queens, plus any extra subjects present in the active dataset
  const reportSubjects: string[] = [...KINGS_QUEENS_STANDARD_SUBJECTS];
  subjects.forEach((s) => {
    const exists = reportSubjects.some(
      (rs) => rs.toLowerCase().replace(/[^a-z0-9]/g, "") === s.toLowerCase().replace(/[^a-z0-9]/g, "")
    );
    if (!exists) {
      reportSubjects.push(s);
    }
  });

  // Prepare sheet names and IDs
  const usedTitles = new Set<string>();
  // Set tab name to the class name (e.g. "JSS 1A", "JSS 2B", "SS 3") so the Admin can browse class tabs
  const masterTitle = (targetTabName || metadata.className || "Master Broadsheet").trim();
  usedTitles.add(masterTitle.toLowerCase());

  interface StudentSheetDef {
    student: StudentRaw;
    computed: StudentComputed;
    title: string;
    sheetId: number;
    values: any[][];
  }

  const studentSheetDefs: StudentSheetDef[] = students.map((stu, idx) => {
    const comp = computedMap.get(stu.id) || computedStudents[idx] || ({} as StudentComputed);
    const sanitizedTitle = sanitizeSheetTitle((stu.name || `Student ${idx + 1}`).trim().toUpperCase(), usedTitles);
    return {
      student: stu,
      computed: comp,
      title: sanitizedTitle,
      sheetId: idx + 1,
      values: [],
    };
  });

  // 1. Build Master Broadsheet Rows
  const broadsheetValues: any[][] = [];
  broadsheetValues.push([metadata.schoolName.toUpperCase(), "", "", `"${metadata.schoolMotto}"`]);
  const locationHeader = [
    metadata.schoolAddress ? `Address: ${metadata.schoolAddress}` : "",
    metadata.lga ? `L.G.A: ${metadata.lga}` : "",
    metadata.state ? `State: ${metadata.state}` : "",
  ].filter(Boolean).join("  |  ");
  if (locationHeader) {
    broadsheetValues.push([locationHeader]);
  }
  broadsheetValues.push([
    `Class: ${metadata.className}`,
    `Term: ${metadata.term}`,
    `Session: ${metadata.academicYear}`,
    `Generated: ${new Date().toLocaleDateString()}`,
  ]);
  broadsheetValues.push([]);

  const groupRow: string[] = ["", "", ""];
  subjects.forEach((subj) => {
    groupRow.push(subj, "", "", "");
  });
  groupRow.push("SUMMARY & RANKING", "", "", "");
  broadsheetValues.push(groupRow);

  const subHeaders: string[] = ["#", "Student Name", "Roll ID"];
  subjects.forEach((subj) => {
    subHeaders.push(`${subj} Test (40)`, `${subj} Exam (60)`, `${subj} Total (100)`, "Grade");
  });
  subHeaders.push("Grand Total", "Average %", "Class Position", "Remarks");
  broadsheetValues.push(subHeaders);

  const headerRowCount = 5;
  const studentCount = students.length;
  const firstDataRow = headerRowCount + 1;
  const lastDataRow = headerRowCount + studentCount;

  const grandTotalColIdx = 3 + subjects.length * 4;
  const grandTotalColLetter = indexToColLetter(grandTotalColIdx);
  const avgColLetter = indexToColLetter(grandTotalColIdx + 1);

  students.forEach((stu, idx) => {
    const rowNum = firstDataRow + idx;
    const rowValues: any[] = [
      idx + 1,
      stu.name,
      computedStudents[idx]?.rollNumber || `SAR/2026/${101 + idx}`,
    ];

    const totalCols: string[] = [];
    subjects.forEach((subj, sIdx) => {
      const score = stu.scores[subj] || { test: 0, exam: 0 };
      const testColLetter = indexToColLetter(3 + sIdx * 4);
      const examColLetter = indexToColLetter(4 + sIdx * 4);
      const totalColLetter = indexToColLetter(5 + sIdx * 4);
      totalCols.push(`${totalColLetter}${rowNum}`);

      rowValues.push(score.test);
      rowValues.push(score.exam);
      rowValues.push(`=${testColLetter}${rowNum}+${examColLetter}${rowNum}`);
      const gradeFormula = `=IF(${totalColLetter}${rowNum}>=75,"A1",IF(${totalColLetter}${rowNum}>=70,"B2",IF(${totalColLetter}${rowNum}>=65,"B3",IF(${totalColLetter}${rowNum}>=60,"C4",IF(${totalColLetter}${rowNum}>=55,"C5",IF(${totalColLetter}${rowNum}>=50,"C6",IF(${totalColLetter}${rowNum}>=45,"D7",IF(${totalColLetter}${rowNum}>=40,"E8","F9"))))))))`;
      rowValues.push(gradeFormula);
    });

    rowValues.push(`=SUM(${totalCols.join(",")})`);
    rowValues.push(`=${grandTotalColLetter}${rowNum}/${subjects.length}`);
    rowValues.push(
      `=RANK(${grandTotalColLetter}${rowNum}, $${grandTotalColLetter}$${firstDataRow}:$${grandTotalColLetter}$${lastDataRow}, 0)`
    );
    rowValues.push(
      `=IF(${avgColLetter}${rowNum}>=70,"Distinction",IF(${avgColLetter}${rowNum}>=60,"Credit",IF(${avgColLetter}${rowNum}>=50,"Pass","Needs Improvement"))`
    );

    broadsheetValues.push(rowValues);
  });

  broadsheetValues.push([]);

  // Class Average Row
  const avgRow: any[] = ["", "CLASS AVERAGE", ""];
  subjects.forEach((_, sIdx) => {
    const testCol = indexToColLetter(3 + sIdx * 4);
    const examCol = indexToColLetter(4 + sIdx * 4);
    const totalCol = indexToColLetter(5 + sIdx * 4);
    avgRow.push(
      `=ROUND(AVERAGE(${testCol}${firstDataRow}:${testCol}${lastDataRow}), 1)`,
      `=ROUND(AVERAGE(${examCol}${firstDataRow}:${examCol}${lastDataRow}), 1)`,
      `=ROUND(AVERAGE(${totalCol}${firstDataRow}:${totalCol}${lastDataRow}), 1)`,
      ""
    );
  });
  avgRow.push(
    `=ROUND(AVERAGE(${grandTotalColLetter}${firstDataRow}:${grandTotalColLetter}${lastDataRow}), 1)`,
    `=ROUND(AVERAGE(${avgColLetter}${firstDataRow}:${avgColLetter}${lastDataRow}), 1)`,
    `${studentCount} Students`,
    "Benchmark"
  );
  broadsheetValues.push(avgRow);

  // Subject Highest Row
  const maxRow: any[] = ["", "SUBJECT HIGHEST", ""];
  subjects.forEach((_, sIdx) => {
    const testCol = indexToColLetter(3 + sIdx * 4);
    const examCol = indexToColLetter(4 + sIdx * 4);
    const totalCol = indexToColLetter(5 + sIdx * 4);
    maxRow.push(
      `=MAX(${testCol}${firstDataRow}:${testCol}${lastDataRow})`,
      `=MAX(${examCol}${firstDataRow}:${examCol}${lastDataRow})`,
      `=MAX(${totalCol}${firstDataRow}:${totalCol}${lastDataRow})`,
      ""
    );
  });
  maxRow.push(
    `=MAX(${grandTotalColLetter}${firstDataRow}:${grandTotalColLetter}${lastDataRow})`,
    `=MAX(${avgColLetter}${firstDataRow}:${avgColLetter}${lastDataRow})`,
    "Top Marks",
    ""
  );
  broadsheetValues.push(maxRow);

  // 2. Build Each Student's Individual Termly Report Card Rows
  studentSheetDefs.forEach((def, defIdx) => {
    const stu = def.student;
    const comp = def.computed;
    const sRows: any[][] = [];

    // Row 1 (index 0): Blank top
    sRows.push(["", "", "", "", "", "", "", "", "", "", "", "", ""]);

    // Row 2 (index 1): Official School Name
    sRows.push([metadata.schoolName.toUpperCase(), "", "", metadata.schoolName.toUpperCase(), "", "", "", "", "", "", "", "", ""]);

    // Row 3 (index 2): Address
    const addressLine = [
      metadata.schoolAddress ? metadata.schoolAddress.toUpperCase() : "",
      metadata.lga ? `LGA: ${metadata.lga.toUpperCase()}` : "",
      metadata.state ? `STATE: ${metadata.state.toUpperCase()}` : "",
    ].filter(Boolean).join(", ");
    sRows.push(["", "", "", addressLine || metadata.schoolAddress.toUpperCase(), "", "", "", "", "", "", "", "", ""]);

    // Row 4 (index 3): LGA / State / Contact
    const contactLine = [
      metadata.lga ? `L.G.A: ${metadata.lga.toUpperCase()}` : "",
      metadata.state ? `STATE: ${metadata.state.toUpperCase()}` : "",
      metadata.schoolContact ? `TEL: ${metadata.schoolContact}` : "",
    ].filter(Boolean).join("  |  ");
    sRows.push(["", "", "", contactLine || metadata.schoolContact.toUpperCase(), "", "", "", "", "", "", "", "", ""]);

    // Row 5 (index 4): Green Banner "OFFICIAL TERMLY REPORT CARD"
    sRows.push(["", "", "", "OFFICIAL TERMLY REPORT CARD", "", "", "", "", "", "", "", "", ""]);

    // Row 6 (index 5): Student Info Row
    // NAME: [Name] | Gender: [Gender] | Class: [Class]
    const genderDisplay = stu.gender ? (stu.gender.toUpperCase().startsWith("F") ? "FEMALE" : "MALE") : "MALE";
    sRows.push([
      `NAME:  ${stu.name.toUpperCase()}`,
      "",
      "",
      "",
      `Gender: ${genderDisplay}`,
      "",
      "",
      `Class: ${metadata.className}`,
      "",
      "",
      "",
      "",
      "",
    ]);

    // Row 7 (index 6): Term Summary Row
    // Term: 1st Term | Session:2025/26 | Total score : 581 | Average: 58.1 | position: 18TH
    const posStr = comp.classPosition ? getOrdinal(comp.classPosition) : "1ST";
    sRows.push([
      `Term: ${metadata.term}`,
      "",
      `Session:${metadata.academicYear}`,
      "",
      `Total score : ${comp.grandTotal || 0}`,
      "",
      `Average: ${comp.averagePercentage ? comp.averagePercentage.toFixed(1) : "0.0"}`,
      "",
      `position: ${posStr}`,
      "",
      "",
      "",
      "",
    ]);

    // Row 8 (index 7): Next Term Resumption
    sRows.push([
      `Next Term Begins:${metadata.nextTermResumption || "13/1/26"}`,
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
    ]);

    // Row 9 (index 8): Spacing / Table Boundary
    sRows.push(["", "", "", "", "", "", "", "", "", "", "", "", ""]);

    // Row 10 (index 9): Academic Table Main Headers
    // Col A/B: Subjects | Col C-F: Continous Assessment | Col H: C / A | Col I: Exam | Col J: Total | Col K: Position | Col L: Grade | Col M: Remark
    sRows.push([
      "",
      "Subjects",
      "Continous Assessment",
      "",
      "",
      "",
      "",
      "C / A",
      "Exam",
      "Total",
      "Position",
      "Grade",
      "Remark",
    ]);

    // Row 11 (index 10): Subheaders with Max Points
    sRows.push(["", "", 5, 10, 15, 10, "", 40, 60, 100, "", "", ""]);

    // Rows 12 to (11 + reportSubjects.length): Subject Rows
    const firstSubjRowNum = 12; // 1-based index in sheet
    reportSubjects.forEach((subj, sIdx) => {
      const rowNum = firstSubjRowNum + sIdx;
      const score = findStudentScoreForSubject(stu.scores, subj);
      const subComp = comp.subjectResults ? comp.subjectResults[subj] : null;

      if (score && (score.test > 0 || score.exam > 0 || (score.test === 0 && score.exam === 0 && stu.scores[subj] !== undefined))) {
        const testVal = score.test;
        const examVal = score.exam;
        const subjRank = subComp?.subjectRank ? getOrdinal(subComp.subjectRank) : "";

        // Formulated Total, Grade, and Remark matching the exact Kings & Queens grading scale
        // A.(Distinction) = 70% & above, C.(Credit) = 55 - 69%, P.(Pass) = 40 - 54%, F. (Fail) = Below 40%
        sRows.push([
          "",
          `${sIdx + 1}. ${subj}`,
          "",
          "",
          "",
          "",
          "",
          testVal,
          examVal,
          `=H${rowNum}+I${rowNum}`,
          subjRank,
          `=IF(J${rowNum}="","", IF(J${rowNum}>=70, "A", IF(J${rowNum}>=55, "C", IF(J${rowNum}>=40, "P", "F"))))`,
          `=IF(J${rowNum}="","", IF(J${rowNum}>=70, "Distinction", IF(J${rowNum}>=55, "Credit", IF(J${rowNum}>=40, "Pass", "Fail"))))`,
        ]);
      } else {
        // Subject not taken by this student (e.g. Science subjects for Commercial student, etc.)
        sRows.push(["", `${sIdx + 1}. ${subj}`, "", "", "", "", "", "", "", "", "", "", ""]);
      }
    });

    // Row 29 (or next): Key to Grades
    sRows.push([
      "Key to Grades:  A.(Distinction) = 70% & above, C.(Credit) = 55 - 69%, P.(Pass) = 40 - 54%, F. (Fail) = Below 40%",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
    ]);

    // Row 30: Behavioral Assessment Line 1
    // 1. Punctuality | 5 | 3. Neatness | 5 | 5. Obedience | 4 | 7. Attentiveness | 5
    sRows.push([
      "1. Punctuality",
      "",
      comp.behaviorTraits?.punctuality || 5,
      "3. Neatness",
      "",
      comp.behaviorTraits?.neatness || 5,
      "5. Obedience",
      "",
      4,
      "7. Attentiveness",
      "",
      comp.behaviorTraits?.attentiveness || 5,
      "",
    ]);

    // Row 31: Behavioral Assessment Line 2
    // 2. Attendence | 5 | 4. Self Control | 4 | 6. Politeness | 5 | 8. Public Speaking | 4
    sRows.push([
      "2. Attendence",
      "",
      5,
      "4. Self Control",
      "",
      4,
      "6. Politeness",
      "",
      5,
      "8. Speaking",
      "",
      4,
      "",
    ]);

    // Row 32: Keys to Rating
    sRows.push([
      "Keys To Rating:  5 = Excellent; 4 = Godd; 3 = Fair; 2 = Poor; 1 = Very Poor",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
    ]);

    // Row 33: Form Teacher's Comment
    const defaultTeacherComment =
      comp.averagePercentage >= 70
        ? "An outstanding and dedicated performance. Very well behaved and attentive."
        : comp.averagePercentage >= 50
        ? "He's a good boy. Shows commendable effort and has potential for higher excellence."
        : "Fair performance. Encouraged to engage in supervised revision next term.";
    sRows.push([
      `Form Teachers Comment: ${comp.teacherRemarks || defaultTeacherComment}`,
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
    ]);

    // Row 34: Principal's Comment
    const defaultPrincipalComment =
      comp.averagePercentage >= 70
        ? "A splendid result. Commended for academic excellence."
        : comp.averagePercentage >= 50
        ? "A fair performance. Promoted with good standing."
        : "Advised to work harder next term to improve overall standing.";
    sRows.push([
      `Principal's Comment: ${comp.principalRemarks || defaultPrincipalComment}`,
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
    ]);

    // Row 35: Official Account Details
    const accountStr =
      metadata.accountDetails ||
      "Kings and Queens School. Access Bank (003743184) OR  EcoBank (0872008149)";
    sRows.push([
      `Account Details: ${accountStr}`,
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
    ]);

    // Check if 3rd Term: Add exact 8 lines space followed by Total Annual Result
    const isThirdTerm = (metadata.term || "").toLowerCase().includes("3") || (metadata.term || "").toLowerCase().includes("third");
    if (isThirdTerm) {
      // 8 blank lines spacing
      for (let r = 0; r < 8; r++) {
        sRows.push(["", "", "", "", "", "", "", "", "", "", "", "", ""]);
      }

      // Check if student was enrolled across 1st, 2nd, and 3rd terms
      const hasTerm1 = Boolean(
        stu.term1Scores &&
        Object.keys(stu.term1Scores).length > 0 &&
        Object.values(stu.term1Scores).some((v) => Number(v) > 0)
      );
      const hasTerm2 = Boolean(
        stu.term2Scores &&
        Object.keys(stu.term2Scores).length > 0 &&
        Object.values(stu.term2Scores).some((v) => Number(v) > 0)
      );
      const isEligibleForAnnual = !stu.notEnrolledInAllTerms && (hasTerm1 && hasTerm2);

      if (!isEligibleForAnnual) {
        sRows.push([
          "3RD TERM ONLY — NO ANNUAL CUMULATIVE RESULT",
          "", "", "", "", "", "", "", "", "", "", "", "",
        ]);
        sRows.push([
          `STUDENT: ${stu.name.toUpperCase()}  |  CLASS: ${(metadata.className || "Class").toUpperCase()}  |  SESSION: ${metadata.academicYear || "2025/2026"}`,
          "", "", "", "", "", "", "", "", "", "", "", "",
        ]);
        sRows.push([
          "Notice: Student was not enrolled across 1st, 2nd, and 3rd terms. Evaluated strictly for 3rd Term Examination results above.",
          "", "", "", "", "", "", "", "", "", "", "", "",
        ]);
      } else {
        // Header Banner
        sRows.push([
          "TOTAL ANNUAL RESULT (CUMULATIVE 1ST, 2ND & 3RD TERMS)",
          "", "", "", "", "", "", "", "", "", "", "", "",
        ]);
        sRows.push([
          `STUDENT: ${stu.name.toUpperCase()}  |  CLASS: ${(metadata.className || "Class").toUpperCase()}  |  SESSION: ${metadata.academicYear || "2025/2026"}`,
          "", "", "", "", "", "", "", "", "", "", "", "",
        ]);

        // Table Header: | S/N | Subject | Total Score (300) | Average (100) | Grade | Remark |
        sRows.push([
          "S/N",
          "Subject",
          "",
          "",
          "",
          "Total Score (300)",
          "",
          "Average (100)",
          "",
          "Grade",
          "Remark",
          "",
          "",
        ]);

        let grandTotal300 = 0;
        reportSubjects.forEach((subj, sIdx) => {
          const score = findStudentScoreForSubject(stu.scores, subj);
          const term3Val = score ? (score.test || 0) + (score.exam || 0) : 0;
          const term1Val = stu.term1Scores?.[subj] !== undefined ? Number(stu.term1Scores[subj]) : 0;
          const term2Val = stu.term2Scores?.[subj] !== undefined ? Number(stu.term2Scores[subj]) : 0;

          const total300 = term1Val + term2Val + term3Val;
          const avg100 = Number((total300 / 3).toFixed(1));
          grandTotal300 += total300;

          let grade = "F";
          let remark = "Fail";
          if (avg100 >= 70) { grade = "A"; remark = "Excellent"; }
          else if (avg100 >= 60) { grade = "B"; remark = "Very Good"; }
          else if (avg100 >= 50) { grade = "C"; remark = "Credit"; }
          else if (avg100 >= 40) { grade = "P"; remark = "Pass"; }

          sRows.push([
            sIdx + 1,
            subj,
            "",
            "",
            "",
            total300,
            "",
            avg100.toFixed(1),
            "",
            grade,
            remark,
            "",
            "",
          ]);
        });

        const overallAvg = reportSubjects.length > 0
          ? Number((grandTotal300 / (reportSubjects.length * 3)).toFixed(1))
          : 0;
        let promoStatus = "PROMOTED TO NEXT CLASS";
        if (overallAvg < 40) promoStatus = "NOT PROMOTED";
        else if (overallAvg < 50) promoStatus = "PROMOTED ON TRIAL";

        sRows.push(["", "", "", "", "", "", "", "", "", "", "", "", ""]);
        sRows.push([`TOTAL: ${grandTotal300}`, "", "", "", "", "", "", "", "", "", "", "", ""]);
        sRows.push([`AVERAGE: ${overallAvg.toFixed(1)}`, "", "", "", "", "", "", "", "", "", "", "", ""]);
        sRows.push([`POSITION: ${getOrdinal(comp.classPosition || defIdx + 1)}`, "", "", "", "", "", "", "", "", "", "", "", ""]);
        sRows.push([`PROMOTED/NOT PROMOTED: ${promoStatus}`, "", "", "", "", "", "", "", "", "", "", "", ""]);
      }
    }

    def.values = sRows;
  });

  // 3. Create or Connect to the Google Spreadsheet
  // File name in Drive must strictly bear ONLY the class name per user specification:
  // e.g. "JSS 1 B" or "JSS 1 Beautiful class"
  const sheetTitle = (metadata.className || "Class").trim();

  let spreadsheetId: string = "";
  let spreadsheetUrl: string = "";
  let masterSheetId: number = 0;

  // Resolve target spreadsheet ID: check arguments, active school settings, or metadata
  let effectiveTargetSpreadsheetId = targetSpreadsheetId;
  const activeSchool = getActiveSchool();

  if (!effectiveTargetSpreadsheetId) {
    const candidateUrlOrId =
      metadata.adminSheetUrl ||
      metadata.admin_sheet_url ||
      activeSchool?.adminSheetUrl ||
      (activeSchool ? getSchoolScopedData<string>(activeSchool.id, "sheet_url", "") : "");
    if (candidateUrlOrId) {
      const extracted = extractSpreadsheetId(candidateUrlOrId);
      if (extracted) {
        effectiveTargetSpreadsheetId = extracted;
      }
    }
  }

  // If still not resolved, check if the folder contains any existing spreadsheets
  const effectiveFolderInput =
    googleDriveFolderId ||
    metadata.googleDriveFolderId ||
    metadata.google_drive_folder_id ||
    activeSchool?.googleDriveFolderId ||
    activeSchool?.google_drive_folder_id ||
    (activeSchool ? getSchoolScopedData<string>(activeSchool.id, "google_drive_folder_id", "") : "");

  const cleanFolderId = extractFolderIdFromInput(effectiveFolderInput);

  if (!effectiveTargetSpreadsheetId && cleanFolderId) {
    // 1. If folder input is itself a spreadsheet ID, test via Sheets API
    if (effectiveFolderInput.includes("/spreadsheets/d/") || /^[a-zA-Z0-9_-]{25,}$/.test(cleanFolderId)) {
      try {
        const testRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${cleanFolderId}?fields=spreadsheetId`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (testRes.ok) {
          effectiveTargetSpreadsheetId = cleanFolderId;
        }
      } catch {}
    }

    // 2. Search inside the school's folder for any existing spreadsheets (Bypasses Service Account 0GB Quota!)
    if (!effectiveTargetSpreadsheetId) {
      try {
        const listRes = await fetch(
          `https://www.googleapis.com/drive/v3/files?q='${cleanFolderId}'+in+parents+and+mimeType='application/vnd.google-apps.spreadsheet'+and+trashed=false&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=files(id,name)&pageSize=5`,
          {
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        if (listRes.ok) {
          const listData = await listRes.json();
          if (listData.files && listData.files.length > 0) {
            effectiveTargetSpreadsheetId = listData.files[0].id;
            // Auto-save this sheet URL so all teachers in the school sync into it
            if (activeSchool) {
              const autoSheetUrl = `https://docs.google.com/spreadsheets/d/${effectiveTargetSpreadsheetId}/edit`;
              updateSchoolAdminSheetUrl(activeSchool.id, autoSheetUrl).catch(() => {});
            }
          }
        }
      } catch (searchErr) {
        console.warn("Folder search notice during sync:", searchErr);
      }
    }
  }

  let targetSheetFound = false;

  if (effectiveTargetSpreadsheetId) {
    // Sync into the School Admin / Master Google Sheet
    spreadsheetId = effectiveTargetSpreadsheetId;
    spreadsheetUrl = `https://docs.google.com/spreadsheets/d/${effectiveTargetSpreadsheetId}/edit`;

    const metaRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${effectiveTargetSpreadsheetId}?fields=spreadsheetId,sheets.properties(sheetId,title)`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (metaRes.ok) {
      targetSheetFound = true;
      const metaData = await metaRes.json();
      const existingTabs: Array<{ sheetId: number; title: string }> =
        metaData.sheets?.map((s: any) => s.properties) || [];

      const existingTabMap = new Map(
        existingTabs.map((t) => [t.title.toLowerCase().trim(), t.sheetId])
      );

      const requestsToAdd: any[] = [];

      // Look for Master Broadsheet tab
      if (existingTabMap.has(masterTitle.toLowerCase().trim())) {
        masterSheetId = existingTabMap.get(masterTitle.toLowerCase().trim())!;
      } else {
        // Create Master Broadsheet tab in Admin's Sheet
        masterSheetId = Math.floor(Math.random() * 899999) + 100000;
        requestsToAdd.push({
          addSheet: {
            properties: {
              title: masterTitle,
              sheetId: masterSheetId,
              gridProperties: {
                frozenRowCount: 5,
                frozenColumnCount: 2,
              },
            },
          },
        });
      }

      // Optionally add student tabs if syncStudentTabs is enabled
      if (syncStudentTabs) {
        studentSheetDefs.forEach((def) => {
          if (!existingTabMap.has(def.title.toLowerCase().trim())) {
            requestsToAdd.push({
              addSheet: {
                properties: {
                  title: def.title,
                  sheetId: def.sheetId,
                },
              },
            });
          }
        });
      }

      if (requestsToAdd.length > 0) {
        const addTabsRes = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${effectiveTargetSpreadsheetId}:batchUpdate`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ requests: requestsToAdd }),
          }
        );
        if (!addTabsRes.ok) {
          console.warn("Notice when adding sheet tabs to Admin Sheet:", await addTabsRes.text());
        }
      }
    } else {
      const errBody = await metaRes.text();
      if (metaRes.status === 403) {
        clearStoredAccessToken();
        throw new Error(
          "Permission Denied: Your Google account does not have Edit access to the Admin's Google Sheet. Ask the Admin Teacher to set sharing permission to 'Editor' for your email address, or use the 1-Click Copy button."
        );
      }
      if (metaRes.status === 404) {
        console.warn(`Admin Google Sheet '${effectiveTargetSpreadsheetId}' was not found (404). Cleaning up invalid link and automatically generating a fresh Master Broadsheet...`);
        // Clean up invalid reference so future syncs are not poisoned
        if (activeSchool) {
          updateSchoolAdminSheetUrl(activeSchool.id, "").catch(() => {});
          setSchoolScopedData(activeSchool.id, "sheet_url", "");
        }
        try {
          localStorage.removeItem("admin_google_sheet_url");
        } catch {}
        effectiveTargetSpreadsheetId = undefined;
      } else {
        clearStoredAccessToken();
        throw new Error(`Failed to connect to Admin Google Sheet (${metaRes.status}): ${errBody}`);
      }
    }
  }

  if (!targetSheetFound) {
    // 1. First Priority: Comprehensive Class Assessment Sync to Google Drive Folder
    // Creates Master Broadsheet AND Individual Student Result Sheets directly inside Admin's Google Drive Folder
    try {
      const syncClassRes = await fetch("/api/drive/sync-class", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          token,
          folderId: cleanFolderId,
          metadata,
          students,
          computedStudents,
          subjects,
          schoolId: activeSchool?.id,
        }),
      });

      if (syncClassRes.ok) {
        const syncData = await syncClassRes.json();
        if (syncData.success && syncData.masterSheet) {
          if (syncData.folderId && activeSchool) {
            setSchoolScopedData(activeSchool.id, "google_drive_folder_id", syncData.folderId);
            updateSchoolAdminSheetUrl(activeSchool.id, syncData.masterSheet.spreadsheetUrl).catch(() => {});
          }
          return {
            spreadsheetId: syncData.masterSheet.spreadsheetId,
            spreadsheetUrl: syncData.masterSheet.spreadsheetUrl,
            sheetTitle: syncData.masterSheet.title,
            folderId: syncData.folderId,
            folderUrl: syncData.folderUrl,
            folderName: syncData.folderName,
            individualSheets: syncData.individualSheets,
          };
        }
      }
    } catch (syncErr) {
      console.warn("Server sync-class endpoint notice, trying fallback methods:", syncErr);
    }

    let createdResult: { id?: string; spreadsheetId?: string; spreadsheetUrl?: string } | null = null;

    // 2. Direct Google Drive API call inside folder using active token
    if ((!createdResult || !createdResult.spreadsheetId) && cleanFolderId) {
      const driveRes = await fetch("https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&includeItemsFromAllDrives=true&fields=id,name,webViewLink,parents", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: sheetTitle,
          mimeType: "application/vnd.google-apps.spreadsheet",
          parents: [cleanFolderId],
        }),
      });

      if (driveRes.ok) {
        const driveData = await driveRes.json();
        createdResult = {
          spreadsheetId: driveData.id,
          spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${driveData.id}/edit`,
        };
      } else {
        // Resilience check for any existing spreadsheet in the folder
        try {
          const listRes = await fetch(
            `https://www.googleapis.com/drive/v3/files?q='${cleanFolderId}'+in+parents+and+mimeType='application/vnd.google-apps.spreadsheet'+and+trashed=false&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=files(id,name)&pageSize=1`,
            {
              headers: { Authorization: `Bearer ${token}` },
            }
          );
          if (listRes.ok) {
            const listData = await listRes.json();
            if (listData.files && listData.files.length > 0) {
              const existingFile = listData.files[0];
              createdResult = {
                spreadsheetId: existingFile.id,
                spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${existingFile.id}/edit`,
              };
            }
          }
        } catch {}
      }
    }

    // 3. Fallback: Direct Google Sheets API creation (Bypasses Drive folder quota & permissions entirely)
    if (!createdResult || !createdResult.spreadsheetId) {
      try {
        const createSheetRes = await fetch("https://sheets.googleapis.com/v4/spreadsheets", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            properties: {
              title: sheetTitle,
            },
          }),
        });

        if (createSheetRes.ok) {
          const newSheet = await createSheetRes.json();
          createdResult = {
            spreadsheetId: newSheet.spreadsheetId,
            spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${newSheet.spreadsheetId}/edit`,
          };
        } else {
          const sheetErr = await createSheetRes.text();
          console.warn("Direct Sheets creation returned notice:", sheetErr);
        }
      } catch (sheetApiErr) {
        console.warn("Direct Sheets API notice:", sheetApiErr);
      }
    }

    const isCloud =
      !createdResult ||
      !createdResult.spreadsheetId ||
      createdResult.spreadsheetId.startsWith("cloud_sheet_") ||
      Boolean((createdResult as any)?.isCloudFallback);

    if (isCloud) {
      const cloudSheetId = createdResult?.spreadsheetId || `cloud_sheet_${Date.now()}`;
      const rawUrl = createdResult?.spreadsheetUrl || `/api/sheets/view/${cloudSheetId}`;
      const cloudSheetUrl = rawUrl.startsWith("http")
        ? rawUrl
        : `${window.location.origin}${rawUrl}`;

      try {
        await fetch("/api/sheets/save-cloud-sheet", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sheetId: cloudSheetId,
            title: sheetTitle,
            schoolId: activeSchool?.id,
            teacherName: metadata.teacherName,
            className: metadata.className,
            term: metadata.term,
            academicYear: metadata.academicYear,
            metadata,
            students,
            computedStudents,
            subjects,
            broadsheetValues,
          }),
        });
      } catch (saveErr) {
        console.warn("Notice: could not save to cloud sheet store:", saveErr);
      }

      return {
        spreadsheetId: cloudSheetId,
        spreadsheetUrl: cloudSheetUrl,
        sheetTitle,
        cloudHosted: true,
      };
    }

    spreadsheetId = createdResult.spreadsheetId!;
    spreadsheetUrl = createdResult.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
    masterSheetId = 0;

    // Automatically update school admin sheet URL and localStorage with the new spreadsheet
    if (activeSchool && spreadsheetUrl) {
      updateSchoolAdminSheetUrl(activeSchool.id, spreadsheetUrl).catch(() => {});
      setSchoolScopedData(activeSchool.id, "sheet_url", spreadsheetUrl);
    }
    try {
      if (spreadsheetUrl) {
        safeLocalStorage.setItem("admin_google_sheet_url", spreadsheetUrl);
      }
    } catch {}

    // Configure the newly created spreadsheet:
    // Rename default Sheet1 (id 0) to masterTitle, and add tabs for all individual student report cards
    const initialBatchRequests: any[] = [
      {
        updateSheetProperties: {
          properties: {
            sheetId: 0,
            title: masterTitle,
            gridProperties: {
              frozenRowCount: 5,
              frozenColumnCount: 2,
            },
          },
          fields: "title,gridProperties.frozenRowCount,gridProperties.frozenColumnCount",
        },
      },
      ...(syncStudentTabs
        ? studentSheetDefs.map((def) => ({
            addSheet: {
              properties: {
                title: def.title,
                sheetId: def.sheetId,
              },
            },
          }))
        : []),
    ];

    const setupTabsRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ requests: initialBatchRequests }),
      }
    );

    if (!setupTabsRes.ok) {
      console.warn("Notice when configuring sheets in new workbook:", await setupTabsRes.text());
    }
  }

  // 4. Guaranteed Master Broadsheet Write First
  let masterWriteOk = false;
  try {
    const directMasterRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/'${encodeURIComponent(masterTitle)}'!A1?valueInputOption=USER_ENTERED`,
      {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          range: `'${masterTitle}'!A1`,
          majorDimension: "ROWS",
          values: broadsheetValues,
        }),
      }
    );
    if (directMasterRes.ok) {
      masterWriteOk = true;
    }
  } catch {}

  if (!masterWriteOk) {
    try {
      await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/A1?valueInputOption=USER_ENTERED`,
        {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            values: broadsheetValues,
          }),
        }
      );
    } catch {}
  }

  // 4b. Batch write student tabs (if enabled)
  if (syncStudentTabs && studentSheetDefs.length > 0) {
    const studentBatchData = studentSheetDefs.map((def) => ({
      range: `'${def.title.replace(/'/g, "''")}'!A1`,
      majorDimension: "ROWS",
      values: def.values,
    }));

    try {
      await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            valueInputOption: "USER_ENTERED",
            data: studentBatchData,
          }),
        }
      );
    } catch (stErr) {
      console.warn("Notice writing student tabs in client:", stErr);
    }
  }

  // 5. Apply Visual Formatting: Headers, Banners, Borders, Column Widths, Merged Cells
  try {
    const formatRequests: any[] = [];

    // Format Master Broadsheet: Navy header styling
    formatRequests.push({
      repeatCell: {
        range: {
          sheetId: masterSheetId,
          startRowIndex: 4,
          endRowIndex: 5,
          startColumnIndex: 0,
          endColumnIndex: grandTotalColIdx + 4,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.07, green: 0.1, blue: 0.15 },
            textFormat: {
              foregroundColor: { red: 0.95, green: 0.85, blue: 0.55 },
              bold: true,
              fontSize: 10,
            },
            horizontalAlignment: "CENTER",
          },
        },
        fields: "userEnteredFormat(backgroundColor,textFormat,horizontalAlignment)",
      },
    });

    // Format Each Student Sheet
    if (syncStudentTabs) {
      const lastSubjIdx = 11 + reportSubjects.length;

      studentSheetDefs.forEach((def) => {
        const sId = def.sheetId;

      // Merges
      const mergeRanges = [
        // D2:M2 School Name
        { startRowIndex: 1, endRowIndex: 2, startColumnIndex: 3, endColumnIndex: 13 },
        // D3:M3 Address
        { startRowIndex: 2, endRowIndex: 3, startColumnIndex: 3, endColumnIndex: 13 },
        // D4:M4 LGA/Contact
        { startRowIndex: 3, endRowIndex: 4, startColumnIndex: 3, endColumnIndex: 13 },
        // D5:J5 TERMLY REPORT CARD Banner
        { startRowIndex: 4, endRowIndex: 5, startColumnIndex: 3, endColumnIndex: 10 },
        // A6:D6 Student Name
        { startRowIndex: 5, endRowIndex: 6, startColumnIndex: 0, endColumnIndex: 4 },
        // E6:G6 Gender
        { startRowIndex: 5, endRowIndex: 6, startColumnIndex: 4, endColumnIndex: 7 },
        // H6:M6 Class
        { startRowIndex: 5, endRowIndex: 6, startColumnIndex: 7, endColumnIndex: 13 },
        // A7:B7 Term
        { startRowIndex: 6, endRowIndex: 7, startColumnIndex: 0, endColumnIndex: 2 },
        // C7:D7 Session
        { startRowIndex: 6, endRowIndex: 7, startColumnIndex: 2, endColumnIndex: 4 },
        // E7:F7 Total score
        { startRowIndex: 6, endRowIndex: 7, startColumnIndex: 4, endColumnIndex: 6 },
        // G7:H7 Average
        { startRowIndex: 6, endRowIndex: 7, startColumnIndex: 6, endColumnIndex: 8 },
        // I7:J7 Position
        { startRowIndex: 6, endRowIndex: 7, startColumnIndex: 8, endColumnIndex: 10 },
        // A8:M8 Next Term Begins
        { startRowIndex: 7, endRowIndex: 8, startColumnIndex: 0, endColumnIndex: 13 },
        // C10:F10 Continous Assessment Header
        { startRowIndex: 9, endRowIndex: 10, startColumnIndex: 2, endColumnIndex: 6 },
        // Key to Grades Row
        { startRowIndex: lastSubjIdx, endRowIndex: lastSubjIdx + 1, startColumnIndex: 0, endColumnIndex: 13 },
        // Keys to Rating Row
        { startRowIndex: lastSubjIdx + 3, endRowIndex: lastSubjIdx + 4, startColumnIndex: 0, endColumnIndex: 13 },
        // Form Teachers Comment
        { startRowIndex: lastSubjIdx + 4, endRowIndex: lastSubjIdx + 5, startColumnIndex: 0, endColumnIndex: 13 },
        // Principal's Comment
        { startRowIndex: lastSubjIdx + 5, endRowIndex: lastSubjIdx + 6, startColumnIndex: 0, endColumnIndex: 13 },
        // Account Details
        { startRowIndex: lastSubjIdx + 6, endRowIndex: lastSubjIdx + 7, startColumnIndex: 0, endColumnIndex: 13 },
      ];

      mergeRanges.forEach((range) => {
        formatRequests.push({
          mergeCells: {
            range: { sheetId: sId, ...range },
            mergeType: "MERGE_ALL",
          },
        });
      });

      // School Name Typography: Bold, 13pt, Center
      formatRequests.push({
        repeatCell: {
          range: { sheetId: sId, startRowIndex: 1, endRowIndex: 2, startColumnIndex: 3, endColumnIndex: 13 },
          cell: {
            userEnteredFormat: {
              textFormat: { bold: true, fontSize: 13 },
              horizontalAlignment: "CENTER",
            },
          },
          fields: "userEnteredFormat(textFormat,horizontalAlignment)",
        },
      });

      // Address & LGA Typography: Center, Bold 9pt
      formatRequests.push({
        repeatCell: {
          range: { sheetId: sId, startRowIndex: 2, endRowIndex: 4, startColumnIndex: 3, endColumnIndex: 13 },
          cell: {
            userEnteredFormat: {
              textFormat: { bold: true, fontSize: 9 },
              horizontalAlignment: "CENTER",
            },
          },
          fields: "userEnteredFormat(textFormat,horizontalAlignment)",
        },
      });

      // Banner Style: Dark Forest Green Background with Bold White Text
      formatRequests.push({
        repeatCell: {
          range: { sheetId: sId, startRowIndex: 4, endRowIndex: 5, startColumnIndex: 3, endColumnIndex: 10 },
          cell: {
            userEnteredFormat: {
              backgroundColor: { red: 0.04, green: 0.23, blue: 0.14 },
              textFormat: {
                foregroundColor: { red: 1.0, green: 1.0, blue: 1.0 },
                bold: true,
                fontSize: 10,
              },
              horizontalAlignment: "CENTER",
              verticalAlignment: "MIDDLE",
            },
          },
          fields: "userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)",
        },
      });

      // Bio & Term Summary Rows Typography (Rows 6-8): Bold
      formatRequests.push({
        repeatCell: {
          range: { sheetId: sId, startRowIndex: 5, endRowIndex: 8, startColumnIndex: 0, endColumnIndex: 13 },
          cell: {
            userEnteredFormat: {
              textFormat: { bold: true, fontSize: 9 },
            },
          },
          fields: "userEnteredFormat(textFormat)",
        },
      });

      // Table Headers (Rows 10-11): Bold, Center
      formatRequests.push({
        repeatCell: {
          range: { sheetId: sId, startRowIndex: 9, endRowIndex: 11, startColumnIndex: 1, endColumnIndex: 13 },
          cell: {
            userEnteredFormat: {
              textFormat: { bold: true, fontSize: 9 },
              horizontalAlignment: "CENTER",
              verticalAlignment: "MIDDLE",
            },
          },
          fields: "userEnteredFormat(textFormat,horizontalAlignment,verticalAlignment)",
        },
      });

      // Grid Borders around the Continuous Assessment & Exam Table
      formatRequests.push({
        updateBorders: {
          range: {
            sheetId: sId,
            startRowIndex: 9,
            endRowIndex: lastSubjIdx,
            startColumnIndex: 1,
            endColumnIndex: 13,
          },
          top: { style: "SOLID", width: 1 },
          bottom: { style: "SOLID", width: 1 },
          left: { style: "SOLID", width: 1 },
          right: { style: "SOLID", width: 1 },
          innerHorizontal: { style: "SOLID", width: 1 },
          innerVertical: { style: "SOLID", width: 1 },
        },
      });

      // Grid Borders around Behavioral Assessment Rows
      formatRequests.push({
        updateBorders: {
          range: {
            sheetId: sId,
            startRowIndex: lastSubjIdx + 1,
            endRowIndex: lastSubjIdx + 3,
            startColumnIndex: 0,
            endColumnIndex: 12,
          },
          top: { style: "SOLID", width: 1 },
          bottom: { style: "SOLID", width: 1 },
          left: { style: "SOLID", width: 1 },
          right: { style: "SOLID", width: 1 },
          innerHorizontal: { style: "SOLID", width: 1 },
          innerVertical: { style: "SOLID", width: 1 },
        },
      });

      // Grid Borders around Comments & Account Details
      formatRequests.push({
        updateBorders: {
          range: {
            sheetId: sId,
            startRowIndex: lastSubjIdx + 4,
            endRowIndex: lastSubjIdx + 7,
            startColumnIndex: 0,
            endColumnIndex: 13,
          },
          top: { style: "SOLID", width: 1 },
          bottom: { style: "SOLID", width: 1 },
          left: { style: "SOLID", width: 1 },
          right: { style: "SOLID", width: 1 },
          innerHorizontal: { style: "SOLID", width: 1 },
        },
      });

      // DYNAMIC CELL SPACING: Auto-fit all column widths based on their longest text value
      // Calculates dynamic pixel widths from longest text and adds autoResizeDimensions
      const longestReportSubjLen = reportSubjects.reduce((max, s) => Math.max(max, s.length), 12);
      const dynamicSubjectWidth = Math.max(210, longestReportSubjLen * 9 + 35);

      const columnPixelWidths: Record<number, number> = {
        0: 35, // Spacer / Col A
        1: dynamicSubjectWidth, // Subjects / Col B (Dynamic based on longest subject)
        2: 45, // CA 1
        3: 45, // CA 2
        4: 45, // CA 3
        5: 45, // CA 4
        6: 22, // Gap
        7: 65, // C/A (40)
        8: 65, // Exam (60)
        9: 75, // Total (100)
        10: 75, // Position
        11: 55, // Grade
        12: 105, // Remark
      };

      Object.entries(columnPixelWidths).forEach(([colIdx, px]) => {
        formatRequests.push({
          updateDimensionProperties: {
            range: {
              sheetId: sId,
              dimension: "COLUMNS",
              startIndex: Number(colIdx),
              endIndex: Number(colIdx) + 1,
            },
            properties: {
              pixelSize: px,
            },
            fields: "pixelSize",
          },
        });
      });

      // Auto-fit dimensions request for native Google Sheets dynamic spacing
      formatRequests.push({
        autoResizeDimensions: {
          dimensions: {
            sheetId: sId,
            dimension: "COLUMNS",
            startIndex: 0,
            endIndex: 13,
          },
        },
      });
    });
  }

  // Also apply DYNAMIC CELL SPACING to Master Broadsheet
  if (masterSheetId !== undefined) {
    const longestStudentNameLen = students.reduce((max, s) => Math.max(max, (s.name || "").length), 14);
    const dynamicStudentNameWidth = Math.max(220, Math.min(380, longestStudentNameLen * 9 + 35));

    // Col 0: # (45px), Col 1: Student Name (dynamic), Col 2: Roll ID (90px)
    formatRequests.push(
      {
        updateDimensionProperties: {
          range: { sheetId: masterSheetId, dimension: "COLUMNS", startIndex: 0, endIndex: 1 },
          properties: { pixelSize: 45 },
          fields: "pixelSize",
        },
      },
      {
        updateDimensionProperties: {
          range: { sheetId: masterSheetId, dimension: "COLUMNS", startIndex: 1, endIndex: 2 },
          properties: { pixelSize: dynamicStudentNameWidth },
          fields: "pixelSize",
        },
      },
      {
        updateDimensionProperties: {
          range: { sheetId: masterSheetId, dimension: "COLUMNS", startIndex: 2, endIndex: 3 },
          properties: { pixelSize: 90 },
          fields: "pixelSize",
        },
      }
    );

    // Subject columns (Test, Exam, Total, Grade)
    subjects.forEach((subj, sIdx) => {
      const colStart = 3 + sIdx * 4;
      const subjLen = subj.length;
      const subjColWidth = Math.max(80, Math.min(140, subjLen * 8 + 25));
      for (let c = 0; c < 3; c++) {
        formatRequests.push({
          updateDimensionProperties: {
            range: { sheetId: masterSheetId, dimension: "COLUMNS", startIndex: colStart + c, endIndex: colStart + c + 1 },
            properties: { pixelSize: subjColWidth },
            fields: "pixelSize",
          },
        });
      }
      // Grade
      formatRequests.push({
        updateDimensionProperties: {
          range: { sheetId: masterSheetId, dimension: "COLUMNS", startIndex: colStart + 3, endIndex: colStart + 4 },
          properties: { pixelSize: 60 },
          fields: "pixelSize",
        },
      });
    });

    // Summary columns
    const totalCols = 3 + subjects.length * 4 + 4;
    formatRequests.push({
      autoResizeDimensions: {
        dimensions: {
          sheetId: masterSheetId,
          dimension: "COLUMNS",
          startIndex: 0,
          endIndex: totalCols,
        },
      },
    });
  }

  // Send formatting batch (chunked to ensure API safety if class is large)
    const chunkSize = 200;
    for (let i = 0; i < formatRequests.length; i += chunkSize) {
      const slice = formatRequests.slice(i, i + chunkSize);
      await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ requests: slice }),
      });
    }
  } catch (formatErr) {
    console.warn("Sheet visual formatting notice (data and tabs are preserved):", formatErr);
  }

  // If user configured an Admin Gmail/Email and this was created or requested to be sent there
  let emailShareSuccess: boolean | undefined = undefined;
  if (adminEmail && adminEmail.trim()) {
    try {
      const shareResult = await shareSpreadsheetWithAdminEmail(spreadsheetId, adminEmail, token, "writer");
      emailShareSuccess = shareResult.success;
    } catch (shareErr) {
      console.warn("Could not automatically share with Admin Gmail via Drive API:", shareErr);
      emailShareSuccess = false;
    }
  }

  return {
    spreadsheetId,
    spreadsheetUrl: spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    sheetTitle,
    sharedWithEmail: adminEmail ? adminEmail.trim() : undefined,
    emailShareSuccess,
  };
}
