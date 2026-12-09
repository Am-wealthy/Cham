export interface SubjectScore {
  subject: string;
  test: number; // Raw test mark out of 40
  exam: number; // Raw exam mark out of 60
  testConfidence?: number; // Document AI Form Parser confidence (0.0 to 1.0)
  examConfidence?: number; // Document AI Form Parser confidence (0.0 to 1.0)
  testLowConfidence?: boolean; // True if confidence < 0.85 (85% REVIEW_REQUIRED)
  examLowConfidence?: boolean; // True if confidence < 0.85 (85% REVIEW_REQUIRED)
  testReviewRequired?: boolean;
  examReviewRequired?: boolean;
}

export interface StudentRaw {
  id: string;
  name: string;
  gender?: string;
  rollNumber?: string;
  nameConfidence?: number; // Document AI Form Parser confidence for name (0.0 to 1.0)
  nameLowConfidence?: boolean; // True if name confidence < 0.85 (85% REVIEW_REQUIRED)
  nameReviewRequired?: boolean;
  scores: Record<string, { test: number; exam: number }>;
  scoreConfidence?: Record<string, { test?: number; exam?: number }>; // Confidence per score box
  lowConfidenceFlags?: Record<string, { test?: boolean; exam?: boolean }>; // Highlighted in red if < 85%
  reviewRequiredFlags?: Record<string, { test?: boolean; exam?: boolean; name?: boolean }>;
  term1Scores?: Record<string, number>; // Total score out of 100 for 1st Term
  term2Scores?: Record<string, number>; // Total score out of 100 for 2nd Term
  notEnrolledInAllTerms?: boolean; // If true, student was not enrolled in 1st, 2nd, and 3rd terms (3rd term only)
}

export interface AnnualSubjectSummary {
  subject: string;
  term1Score: number; // 0-100
  term2Score: number; // 0-100
  term3Score: number; // 0-100
  totalScore300: number; // sum of 1st, 2nd, and 3rd term (out of 300)
  average100: number; // totalScore300 / 3, rounded to 1 decimal place
  grade: string; // A, B, C, P, F
  remark: string; // e.g. Excellent, Very Good, Credit, Pass, Fail
}

export interface AnnualStudentResult {
  studentId: string;
  studentName: string;
  hasAnnualResult: boolean; // True ONLY if student was enrolled across 1st, 2nd, and 3rd terms
  missingTerms?: string[]; // e.g. ["1st Term", "2nd Term"]
  annualSubjects: AnnualSubjectSummary[];
  annualGrandTotal: number; // Sum of all total scores (out of subjects * 300)
  annualAverage: number; // Overall final average out of 100
  annualPosition: number; // Class rank based on final annual average (0 if not eligible)
  isTiedPosition?: boolean;
  promotionStatus: "PROMOTED TO NEXT CLASS" | "PROMOTED ON TRIAL" | "NOT PROMOTED" | "NOT ELIGIBLE (3RD TERM ONLY)";
}

export interface SubjectComputed {
  subject: string;
  test: number;
  exam: number;
  total: number; // out of 100
  grade: string; // e.g. A1, B2, C4, etc.
  gradePoint: number;
  remarks: string;
  subjectRank: number;
  isTie: boolean;
  classHighest: number;
  classLowest: number;
  classAverage: number;
}

export interface StudentComputed {
  id: string;
  name: string;
  gender: string;
  rollNumber: string;
  attendanceDays: number;
  totalSchoolDays: number;
  subjectResults: Record<string, SubjectComputed>;
  grandTotal: number;
  maxPossibleTotal: number;
  averagePercentage: number;
  classPosition: number;
  isTiedPosition: boolean;
  overallGrade: string;
  overallClassification: string;
  teacherRemarks: string;
  principalRemarks: string;
  behaviorTraits: {
    punctuality: number;
    neatness: number;
    attentiveness: number;
    leadership: number;
    sportsmanship: number;
  };
}

export type AdminDestinationType = "sheet_url" | "admin_email";

export interface ClassMetadata {
  schoolId?: string;
  schoolName: string;
  schoolMotto: string;
  schoolAddress: string;
  lga?: string; // Local Government Area
  state?: string; // State
  schoolContact: string;
  className: string;
  term: string;
  academicYear: string;
  nextTermResumption: string;
  principalName: string;
  teacherName: string;
  accountDetails?: string;
  schoolLogoUrl?: string; // Crest/Badge picture
  teacherPhotoUrl?: string; // Teacher/Admin profile picture
  classPhotoUrl?: string; // Classroom or banner picture
  adminDestinationType?: AdminDestinationType; // Toggle: send to existing sheet link or create in admin Gmail
  adminEmail?: string; // Admin Gmail / Email address
  googleDriveFolderId?: string; // School Google Drive folder ID for automated SaaS storage
  google_drive_folder_id?: string; // Direct DB column alias
  adminSheetUrl?: string; // School Master Broadsheet URL
  admin_sheet_url?: string; // DB column alias
}

export type ThemePaletteId = "linkedin" | "emerald" | "gold" | "crimson" | "indigo";
export type FontFamilyId = "sans" | "serif" | "display" | "mono";
export type ThemeMode = "light" | "dark";

export interface AppThemeConfig {
  palette: ThemePaletteId;
  fontFamily: FontFamilyId;
  mode: ThemeMode;
}

export interface ExtractionResponse {
  className?: string;
  term?: string;
  academicYear?: string;
  subjects: string[];
  students: {
    name: string;
    gender?: string;
    rollNumber?: string;
    subjectScores: {
      subject: string;
      test: number;
      exam: number;
    }[];
  }[];
}

export type SchoolSection = "Nursery" | "Primary" | "Secondary";

export interface SchoolTheme {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  fontFamily: FontFamilyId;
  mode: ThemeMode;
  presetName?: string;
}

export type TeacherInviteDuration = "24hrs" | "2days" | "1week";

export interface SchoolAccount {
  id: string; // Unique school/tenant ID (Supabase auth uid or uuid)
  schoolName: string; // IN ALL CAPITAL LETTERS
  schoolLogo: string; // Base64 image data URL or public URL
  principalName: string;
  adminEmail: string;
  sections: SchoolSection[]; // e.g. ["Nursery", "Primary", "Secondary"]
  registeredClasses: string[]; // Classes configured by admin (e.g. Nursery 1-3, Primary 1-6, JSS 1-SSS 3)
  inviteToken: string; // Secure token for teacher one-time invite link
  inviteDurationOption?: TeacherInviteDuration; // 24hrs | 2days | 1week
  inviteExpiresAt?: string; // ISO string of expiration
  theme: SchoolTheme;
  schoolMotto?: string;
  lga?: string; // Local Government Area
  state?: string; // State
  schoolAddress?: string;
  schoolContact?: string;
  accountDetails?: string; // Official School Account / Fee Payment Details
  googleDriveFolderId?: string; // School's dedicated Google Drive folder ID
  google_drive_folder_id?: string; // Database field for multi-school SaaS storage separation
  adminSheetUrl?: string; // School's primary Google Sheet for teacher automated broadsheet synchronization
  publicLookupEnabled?: boolean; // Platform toggle for student public result lookup
  priceSyncOnly?: number; // Override price per student - sync only (defaults to 3000)
  priceSyncAndPublicLink?: number; // Override price per student - sync + public link (defaults to 3500)
  publicLinkSlug?: string; // Unique URL slug e.g. "st-peters-nkpor"
  lastSyncedDate?: string; // Timestamp of the most recent sync
  createdAt: string;
  lastLoginAt?: string;
  accountType?: "school" | "individual"; // "school" for whole school institution, "individual" for single educator/teacher
  teacherName?: string; // Educator or teacher personal name when registering individually
  primaryClass?: string; // Selected primary class for the individual educator
  taughtSubjects?: string[]; // Specific subjects taught by this individual educator
}

/**
 * Teacher individual spreadsheet sync log record (Database: teacher_grades / sync_logs)
 * Privacy: strictly displayed and queryable only for the specific teacher who created it
 */
export interface TeacherSyncLog {
  id: string;
  school_id: string;
  teacher_name: string;
  class_name: string;
  class_arm?: string; // e.g. "A", "B", "None"
  term: string;
  academic_year: string;
  generated_sheet_url: string; // Saved individual Google Sheet URL
  spreadsheet_id: string;
  sheet_title: string;
  student_count: number;
  average_percentage?: number;
  synced_at: string;
  status?: "synced" | "working";
  student_data?: any; // Cached master sheet snapshot for School Admin read-only viewer
}

