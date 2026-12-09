import { StudentRaw, ClassMetadata } from "../types";

export const DEFAULT_CLASS_META: ClassMetadata = {
  schoolName: "TEACHERS PRIDE",
  schoolMotto: "Excellence, Knowledge & Virtue",
  schoolAddress: "",
  lga: "",
  state: "",
  schoolContact: "",
  className: "Grade 10",
  term: "1st Term",
  academicYear: "2025/2026",
  nextTermResumption: "13/1/26",
  principalName: "Principal",
  teacherName: "Form Teacher",
  accountDetails: "",
  adminDestinationType: "sheet_url",
  adminEmail: "",
};

export const SAMPLE_SUBJECTS_DEFAULT = [
  "English Language",
  "Mathematics",
  "Igbo",
  "Civics",
  "Agricultural Science",
  "Commerce",
  "Economics",
  "Computer",
  "Government",
  "I. C. T",
];

export const SAMPLE_STUDENTS_DEFAULT: StudentRaw[] = [
  {
    id: "stu-1",
    name: "AGUEKWE CHIAGOZIE ANTHONY",
    gender: "M",
    rollNumber: "KQ/2026/018",
    scores: {
      "English Language": { test: 34, exam: 31 },
      "Mathematics": { test: 38, exam: 23 },
      "Igbo": { test: 26, exam: 41 },
      "Civics": { test: 24, exam: 34 },
      "Agricultural Science": { test: 40, exam: 29 },
      "Commerce": { test: 27, exam: 31 },
      "Economics": { test: 10, exam: 25 },
      "Computer": { test: 24, exam: 39 },
      "Government": { test: 23, exam: 27 },
      "I. C. T": { test: 20, exam: 35 },
    },
  },
  {
    id: "stu-2",
    name: "ANI FAVOUR MMESOMA",
    gender: "F",
    rollNumber: "KQ/2026/019",
    scores: {
      "English Language": { test: 36, exam: 45 },
      "Mathematics": { test: 35, exam: 40 },
      "Igbo": { test: 32, exam: 48 },
      "Civics": { test: 30, exam: 42 },
      "Agricultural Science": { test: 38, exam: 44 },
      "Commerce": { test: 34, exam: 39 },
      "Economics": { test: 30, exam: 38 },
      "Computer": { test: 32, exam: 46 },
      "Government": { test: 35, exam: 41 },
      "I. C. T": { test: 30, exam: 42 },
    },
  },
  {
    id: "stu-3",
    name: "CHUKWUDEME ONYEDIKA SABASTINE",
    gender: "M",
    rollNumber: "KQ/2026/020",
    scores: {
      "English Language": { test: 30, exam: 38 },
      "Mathematics": { test: 34, exam: 35 },
      "Igbo": { test: 28, exam: 39 },
      "Civics": { test: 26, exam: 36 },
      "Agricultural Science": { test: 35, exam: 38 },
      "Commerce": { test: 29, exam: 34 },
      "Economics": { test: 25, exam: 30 },
      "Computer": { test: 28, exam: 40 },
      "Government": { test: 27, exam: 32 },
      "I. C. T": { test: 24, exam: 36 },
    },
  },
  {
    id: "stu-4",
    name: "EZEAGU CHISOM PHILOMINA",
    gender: "F",
    rollNumber: "KQ/2026/021",
    scores: {
      "English Language": { test: 35, exam: 48 },
      "Mathematics": { test: 37, exam: 44 },
      "Igbo": { test: 34, exam: 46 },
      "Civics": { test: 31, exam: 40 },
      "Agricultural Science": { test: 39, exam: 46 },
      "Commerce": { test: 33, exam: 42 },
      "Economics": { test: 28, exam: 36 },
      "Computer": { test: 34, exam: 45 },
      "Government": { test: 32, exam: 40 },
      "I. C. T": { test: 31, exam: 44 },
    },
  },
  {
    id: "stu-5",
    name: "Eze Kenneth Agaezichukwuuzo",
    gender: "M",
    rollNumber: "KQ/2026/022",
    scores: {
      "English Language": { test: 28, exam: 32 },
      "Mathematics": { test: 30, exam: 28 },
      "Igbo": { test: 25, exam: 35 },
      "Civics": { test: 24, exam: 31 },
      "Agricultural Science": { test: 32, exam: 30 },
      "Commerce": { test: 26, exam: 29 },
      "Economics": { test: 18, exam: 24 },
      "Computer": { test: 25, exam: 33 },
      "Government": { test: 24, exam: 28 },
      "I. C. T": { test: 22, exam: 30 },
    },
  },
  {
    id: "stu-6",
    name: "EKWE IFEANYI WISDOM",
    gender: "M",
    rollNumber: "KQ/2026/023",
    scores: {
      "English Language": { test: 32, exam: 40 },
      "Mathematics": { test: 35, exam: 38 },
      "Igbo": { test: 29, exam: 42 },
      "Civics": { test: 27, exam: 37 },
      "Agricultural Science": { test: 36, exam: 41 },
      "Commerce": { test: 30, exam: 36 },
      "Economics": { test: 24, exam: 32 },
      "Computer": { test: 30, exam: 42 },
      "Government": { test: 29, exam: 35 },
      "I. C. T": { test: 27, exam: 38 },
    },
  },
];

/**
 * Realistic sample text representing a scanned or transcribed handwritten teacher score sheet
 */
export const SAMPLE_RAW_SHEET_TEXT = `Teacher Handwritten Classroom Score Record
Class: Grade 10 - Diamond (SS 2)
Session: 2025/2026 Academic Year | First Term
NOTE: Raw Test marks out of 40 | Raw Exam marks out of 60

STUDENT NAME        | MATHEMATICS (T/E) | ENGLISH (T/E) | CIVIC EDU (T/E) | COMPUTER (T/E) | AGRICULTURAL SCI (T/E)
1. Kelechi Nwosu    | 36 / 54          | 32 / 48       | 35 / 51         | 38 / 56        | 34 / 52
2. Mariam Bello     | 39 / 58          | 37 / 55       | 38 / 56         | 39 / 58        | 36 / 54
3. Joshua Akpan     | 28 / 40          | 29 / 44       | 31 / 45         | 30 / 42        | 27 / 39
4. Somtochukwu Obi  | 35 / 50          | 34 / 51       | 36 / 53         | 34 / 50        | 33 / 48
5. Hauwa Sanusi     | 35 / 50          | 34 / 51       | 36 / 53         | 34 / 50        | 33 / 48
6. Babatunde Pedro  | 22 / 34          | 25 / 38       | 28 / 40         | 24 / 35        | 21 / 32
7. Ngozi Eze        | 34 / 52          | 36 / 53       | 35 / 52         | 37 / 54        | 35 / 51
8. Ibrahim Danjuma  | 30 / 45          | 28 / 42       | 32 / 46         | 33 / 47        | 29 / 43
`;

export const BROADSHEET_30_STUDENTS_JSON = {
  className: "Grade 10 (Full Broadsheet)",
  term: "First Term 2025/2026",
  academicYear: "2025/2026",
  subjects: ["Math", "English", "Biology", "Chemistry", "Physics", "History", "Geography", "Economics", "Lit"],
  students: [
    { name: "Adebayo Adeyemi", subjectScores: [{ subject: "Math", test: 40, exam: 40 }, { subject: "English", test: 40, exam: 60 }, { subject: "Biology", test: 40, exam: 50 }, { subject: "Chemistry", test: 40, exam: 40 }, { subject: "Physics", test: 40, exam: 60 }, { subject: "History", test: 40, exam: 40 }, { subject: "Geography", test: 40, exam: 0 }, { subject: "Economics", test: 40, exam: 0 }, { subject: "Lit", test: 40, exam: 0 }] },
    { name: "Blessing Eze", subjectScores: [{ subject: "Math", test: 40, exam: 30 }, { subject: "English", test: 30, exam: 60 }, { subject: "Biology", test: 40, exam: 50 }, { subject: "Chemistry", test: 40, exam: 60 }, { subject: "Physics", test: 30, exam: 50 }, { subject: "History", test: 40, exam: 60 }, { subject: "Geography", test: 50, exam: 0 }, { subject: "Economics", test: 40, exam: 0 }, { subject: "Lit", test: 40, exam: 0 }] },
    { name: "Chinedu Nwachukwu", subjectScores: [{ subject: "Math", test: 40, exam: 40 }, { subject: "English", test: 30, exam: 60 }, { subject: "Biology", test: 40, exam: 50 }, { subject: "Chemistry", test: 40, exam: 60 }, { subject: "Physics", test: 30, exam: 60 }, { subject: "History", test: 40, exam: 60 }, { subject: "Geography", test: 60, exam: 0 }, { subject: "Economics", test: 40, exam: 0 }, { subject: "Lit", test: 60, exam: 0 }] },
    { name: "Damilola Balogun", subjectScores: [{ subject: "Math", test: 40, exam: 40 }, { subject: "English", test: 40, exam: 60 }, { subject: "Biology", test: 40, exam: 50 }, { subject: "Chemistry", test: 40, exam: 50 }, { subject: "Physics", test: 30, exam: 50 }, { subject: "History", test: 40, exam: 50 }, { subject: "Geography", test: 50, exam: 0 }, { subject: "Economics", test: 40, exam: 0 }, { subject: "Lit", test: 40, exam: 0 }] },
    { name: "Emeka Okonkwo", subjectScores: [{ subject: "Math", test: 40, exam: 30 }, { subject: "English", test: 40, exam: 60 }, { subject: "Biology", test: 40, exam: 40 }, { subject: "Chemistry", test: 40, exam: 50 }, { subject: "Physics", test: 30, exam: 50 }, { subject: "History", test: 40, exam: 60 }, { subject: "Geography", test: 50, exam: 0 }, { subject: "Economics", test: 40, exam: 0 }, { subject: "Lit", test: 40, exam: 0 }] },
    { name: "Fatima Suleiman", subjectScores: [{ subject: "Math", test: 40, exam: 40 }, { subject: "English", test: 40, exam: 60 }, { subject: "Biology", test: 40, exam: 40 }, { subject: "Chemistry", test: 40, exam: 60 }, { subject: "Physics", test: 40, exam: 50 }, { subject: "History", test: 40, exam: 60 }, { subject: "Geography", test: 40, exam: 0 }, { subject: "Economics", test: 40, exam: 0 }, { subject: "Lit", test: 40, exam: 0 }] },
    { name: "Grace Musa", subjectScores: [{ subject: "Math", test: 40, exam: 30 }, { subject: "English", test: 30, exam: 60 }, { subject: "Biology", test: 40, exam: 50 }, { subject: "Chemistry", test: 40, exam: 50 }, { subject: "Physics", test: 30, exam: 60 }, { subject: "History", test: 40, exam: 60 }, { subject: "Geography", test: 60, exam: 0 }, { subject: "Economics", test: 40, exam: 0 }, { subject: "Lit", test: 40, exam: 0 }] },
    { name: "Halima Lawal", subjectScores: [{ subject: "Math", test: 40, exam: 40 }, { subject: "English", test: 30, exam: 50 }, { subject: "Biology", test: 40, exam: 50 }, { subject: "Chemistry", test: 40, exam: 60 }, { subject: "Physics", test: 40, exam: 50 }, { subject: "History", test: 40, exam: 50 }, { subject: "Geography", test: 40, exam: 0 }, { subject: "Economics", test: 40, exam: 0 }, { subject: "Lit", test: 50, exam: 0 }] },
    { name: "Ibrahim Danjuma", subjectScores: [{ subject: "Math", test: 40, exam: 30 }, { subject: "English", test: 40, exam: 60 }, { subject: "Biology", test: 40, exam: 60 }, { subject: "Chemistry", test: 40, exam: 40 }, { subject: "Physics", test: 40, exam: 50 }, { subject: "History", test: 40, exam: 60 }, { subject: "Geography", test: 60, exam: 0 }, { subject: "Economics", test: 40, exam: 0 }, { subject: "Lit", test: 50, exam: 0 }] },
    { name: "Ibrahim Danjuma (2)", subjectScores: [{ subject: "Math", test: 40, exam: 30 }, { subject: "English", test: 60, exam: 50 }, { subject: "Biology", test: 40, exam: 50 }, { subject: "Chemistry", test: 40, exam: 50 }, { subject: "Physics", test: 40, exam: 60 }, { subject: "History", test: 40, exam: 60 }, { subject: "Geography", test: 40, exam: 0 }, { subject: "Economics", test: 40, exam: 0 }, { subject: "Lit", test: 40, exam: 0 }] },
    { name: "Ibrahim Punt", subjectScores: [{ subject: "Math", test: 40, exam: 40 }, { subject: "English", test: 50, exam: 50 }, { subject: "Biology", test: 40, exam: 40 }, { subject: "Chemistry", test: 40, exam: 50 }, { subject: "Physics", test: 40, exam: 60 }, { subject: "History", test: 40, exam: 60 }, { subject: "Geography", test: 60, exam: 0 }, { subject: "Economics", test: 40, exam: 0 }, { subject: "Lit", test: 60, exam: 0 }] },
    { name: "Lamin Okeinwo", subjectScores: [{ subject: "Math", test: 40, exam: 30 }, { subject: "English", test: 40, exam: 50 }, { subject: "Biology", test: 40, exam: 40 }, { subject: "Chemistry", test: 40, exam: 60 }, { subject: "Physics", test: 40, exam: 50 }, { subject: "History", test: 40, exam: 60 }, { subject: "Geography", test: 50, exam: 0 }, { subject: "Economics", test: 40, exam: 0 }, { subject: "Lit", test: 40, exam: 0 }] },
    { name: "Liana Yorgun", subjectScores: [{ subject: "Math", test: 40, exam: 30 }, { subject: "English", test: 40, exam: 60 }, { subject: "Biology", test: 40, exam: 60 }, { subject: "Chemistry", test: 40, exam: 50 }, { subject: "Physics", test: 40, exam: 50 }, { subject: "History", test: 40, exam: 60 }, { subject: "Geography", test: 40, exam: 0 }, { subject: "Economics", test: 40, exam: 0 }, { subject: "Lit", test: 40, exam: 0 }] },
    { name: "Corina Musvu", subjectScores: [{ subject: "Math", test: 40, exam: 30 }, { subject: "English", test: 60, exam: 60 }, { subject: "Biology", test: 40, exam: 50 }, { subject: "Chemistry", test: 40, exam: 50 }, { subject: "Physics", test: 40, exam: 60 }, { subject: "History", test: 40, exam: 60 }, { subject: "Geography", test: 60, exam: 0 }, { subject: "Economics", test: 40, exam: 0 }, { subject: "Lit", test: 90, exam: 0 }] },
    { name: "Grace Musa (2)", subjectScores: [{ subject: "Math", test: 40, exam: 40 }, { subject: "English", test: 40, exam: 50 }, { subject: "Biology", test: 40, exam: 40 }, { subject: "Chemistry", test: 40, exam: 50 }, { subject: "Physics", test: 40, exam: 50 }, { subject: "History", test: 40, exam: 60 }, { subject: "Geography", test: 40, exam: 0 }, { subject: "Economics", test: 40, exam: 0 }, { subject: "Lit", test: 30, exam: 0 }] },
    { name: "Fatima Suleiman (2)", subjectScores: [{ subject: "Math", test: 40, exam: 30 }, { subject: "English", test: 60, exam: 30 }, { subject: "Biology", test: 40, exam: 40 }, { subject: "Chemistry", test: 40, exam: 50 }, { subject: "Physics", test: 40, exam: 50 }, { subject: "History", test: 40, exam: 60 }, { subject: "Geography", test: 40, exam: 0 }, { subject: "Economics", test: 40, exam: 0 }, { subject: "Lit", test: 40, exam: 0 }] },
    { name: "Halima Lawal (2)", subjectScores: [{ subject: "Math", test: 40, exam: 30 }, { subject: "English", test: 50, exam: 50 }, { subject: "Biology", test: 40, exam: 60 }, { subject: "Chemistry", test: 40, exam: 50 }, { subject: "Physics", test: 40, exam: 60 }, { subject: "History", test: 40, exam: 60 }, { subject: "Geography", test: 60, exam: 0 }, { subject: "Economics", test: 40, exam: 0 }, { subject: "Lit", test: 60, exam: 0 }] },
    { name: "Naruna Akeyemi", subjectScores: [{ subject: "Math", test: 40, exam: 90 }, { subject: "English", test: 50, exam: 40 }, { subject: "Biology", test: 40, exam: 50 }, { subject: "Chemistry", test: 40, exam: 60 }, { subject: "Physics", test: 40, exam: 50 }, { subject: "History", test: 40, exam: 60 }, { subject: "Geography", test: 50, exam: 0 }, { subject: "Economics", test: 40, exam: 0 }, { subject: "Lit", test: 40, exam: 0 }] },
    { name: "Naroka Tamai", subjectScores: [{ subject: "Math", test: 40, exam: 30 }, { subject: "English", test: 50, exam: 40 }, { subject: "Biology", test: 40, exam: 40 }, { subject: "Chemistry", test: 40, exam: 50 }, { subject: "Physics", test: 40, exam: 50 }, { subject: "History", test: 40, exam: 60 }, { subject: "Geography", test: 60, exam: 0 }, { subject: "Economics", test: 40, exam: 0 }, { subject: "Lit", test: 40, exam: 0 }] },
    { name: "Doreka Lawal", subjectScores: [{ subject: "Math", test: 40, exam: 30 }, { subject: "English", test: 50, exam: 60 }, { subject: "Biology", test: 40, exam: 60 }, { subject: "Chemistry", test: 40, exam: 50 }, { subject: "Physics", test: 40, exam: 50 }, { subject: "History", test: 40, exam: 60 }, { subject: "Geography", test: 50, exam: 0 }, { subject: "Economics", test: 40, exam: 0 }, { subject: "Lit", test: 40, exam: 0 }] },
    { name: "Damilola Balogun (2)", subjectScores: [{ subject: "Math", test: 40, exam: 30 }, { subject: "English", test: 50, exam: 40 }, { subject: "Biology", test: 40, exam: 60 }, { subject: "Chemistry", test: 40, exam: 60 }, { subject: "Physics", test: 40, exam: 40 }, { subject: "History", test: 40, exam: 60 }, { subject: "Geography", test: 40, exam: 0 }, { subject: "Economics", test: 40, exam: 0 }, { subject: "Lit", test: 40, exam: 0 }] },
    { name: "Emeka Okonkwo (2)", subjectScores: [{ subject: "Math", test: 40, exam: 30 }, { subject: "English", test: 50, exam: 40 }, { subject: "Biology", test: 40, exam: 30 }, { subject: "Chemistry", test: 40, exam: 30 }, { subject: "Physics", test: 30, exam: 50 }, { subject: "History", test: 40, exam: 60 }, { subject: "Geography", test: 60, exam: 0 }, { subject: "Economics", test: 40, exam: 0 }, { subject: "Lit", test: 60, exam: 0 }] },
    { name: "Farita Avsemi", subjectScores: [{ subject: "Math", test: 40, exam: 30 }, { subject: "English", test: 50, exam: 50 }, { subject: "Biology", test: 40, exam: 40 }, { subject: "Chemistry", test: 40, exam: 60 }, { subject: "Physics", test: 40, exam: 50 }, { subject: "History", test: 40, exam: 60 }, { subject: "Geography", test: 40, exam: 0 }, { subject: "Economics", test: 40, exam: 0 }, { subject: "Lit", test: 40, exam: 0 }] },
    { name: "Fatima Suleiman (3)", subjectScores: [{ subject: "Math", test: 40, exam: 40 }, { subject: "English", test: 50, exam: 50 }, { subject: "Biology", test: 40, exam: 60 }, { subject: "Chemistry", test: 40, exam: 50 }, { subject: "Physics", test: 30, exam: 50 }, { subject: "History", test: 40, exam: 60 }, { subject: "Geography", test: 50, exam: 0 }, { subject: "Economics", test: 40, exam: 0 }, { subject: "Lit", test: 40, exam: 0 }] },
    { name: "Grace Musa (3)", subjectScores: [{ subject: "Math", test: 40, exam: 30 }, { subject: "English", test: 50, exam: 50 }, { subject: "Biology", test: 40, exam: 60 }, { subject: "Chemistry", test: 40, exam: 30 }, { subject: "Physics", test: 30, exam: 50 }, { subject: "History", test: 40, exam: 60 }, { subject: "Geography", test: 50, exam: 0 }, { subject: "Economics", test: 40, exam: 0 }, { subject: "Lit", test: 50, exam: 0 }] },
    { name: "Halima Uroun", subjectScores: [{ subject: "Math", test: 40, exam: 30 }, { subject: "English", test: 50, exam: 50 }, { subject: "Biology", test: 40, exam: 60 }, { subject: "Chemistry", test: 40, exam: 30 }, { subject: "Physics", test: 40, exam: 50 }, { subject: "History", test: 40, exam: 60 }, { subject: "Geography", test: 50, exam: 0 }, { subject: "Economics", test: 40, exam: 0 }, { subject: "Lit", test: 50, exam: 0 }] },
    { name: "Halima Lawal (3)", subjectScores: [{ subject: "Math", test: 40, exam: 40 }, { subject: "English", test: 30, exam: 50 }, { subject: "Biology", test: 40, exam: 60 }, { subject: "Chemistry", test: 40, exam: 40 }, { subject: "Physics", test: 30, exam: 30 }, { subject: "History", test: 40, exam: 60 }, { subject: "Geography", test: 40, exam: 0 }, { subject: "Economics", test: 40, exam: 0 }, { subject: "Lit", test: 40, exam: 0 }] },
    { name: "Ibrahim Danjuma (3)", subjectScores: [{ subject: "Math", test: 40, exam: 30 }, { subject: "English", test: 30, exam: 50 }, { subject: "Biology", test: 40, exam: 60 }, { subject: "Chemistry", test: 40, exam: 30 }, { subject: "Physics", test: 40, exam: 40 }, { subject: "History", test: 40, exam: 60 }, { subject: "Geography", test: 40, exam: 0 }, { subject: "Economics", test: 40, exam: 0 }, { subject: "Lit", test: 40, exam: 0 }] }
  ]
};

export const BROADSHEET_50_STUDENTS_JSON = {
  className: "Grade 11 - Senior Science & Arts (50 Students)",
  term: "First Term 2025/2026",
  academicYear: "2025/2026",
  subjects: ["English Language", "Mathematics", "Biology", "Chemistry", "Physics", "Economics", "Civic Education", "Computer Studies", "Government", "Literature"],
  students: [
    { name: "01. Adebayo Olumide", gender: "M", subjectScores: [{ subject: "English Language", test: 34, exam: 52 }, { subject: "Mathematics", test: 38, exam: 58 }, { subject: "Biology", test: 35, exam: 48 }, { subject: "Chemistry", test: 36, exam: 50 }, { subject: "Physics", test: 37, exam: 54 }, { subject: "Economics", test: 32, exam: 45 }, { subject: "Civic Education", test: 35, exam: 55 }, { subject: "Computer Studies", test: 38, exam: 56 }, { subject: "Government", test: 30, exam: 42 }, { subject: "Literature", test: 28, exam: 40 }] },
    { name: "02. Adekunle Folashade", gender: "F", subjectScores: [{ subject: "English Language", test: 38, exam: 56 }, { subject: "Mathematics", test: 32, exam: 48 }, { subject: "Biology", test: 36, exam: 52 }, { subject: "Chemistry", test: 30, exam: 45 }, { subject: "Physics", test: 31, exam: 46 }, { subject: "Economics", test: 36, exam: 54 }, { subject: "Civic Education", test: 38, exam: 58 }, { subject: "Computer Studies", test: 34, exam: 50 }, { subject: "Government", test: 35, exam: 53 }, { subject: "Literature", test: 39, exam: 57 }] },
    { name: "03. Adeleke Babatunde", gender: "M", subjectScores: [{ subject: "English Language", test: 30, exam: 44 }, { subject: "Mathematics", test: 35, exam: 51 }, { subject: "Biology", test: 28, exam: 42 }, { subject: "Chemistry", test: 29, exam: 40 }, { subject: "Physics", test: 32, exam: 47 }, { subject: "Economics", test: 34, exam: 48 }, { subject: "Civic Education", test: 32, exam: 46 }, { subject: "Computer Studies", test: 36, exam: 52 }, { subject: "Government", test: 33, exam: 49 }, { subject: "Literature", test: 27, exam: 38 }] },
    { name: "04. Agboeze Somtochukwu", gender: "M", subjectScores: [{ subject: "English Language", test: 35, exam: 50 }, { subject: "Mathematics", test: 39, exam: 59 }, { subject: "Biology", test: 37, exam: 55 }, { subject: "Chemistry", test: 38, exam: 56 }, { subject: "Physics", test: 40, exam: 58 }, { subject: "Economics", test: 35, exam: 50 }, { subject: "Civic Education", test: 36, exam: 52 }, { subject: "Computer Studies", test: 39, exam: 58 }, { subject: "Government", test: 31, exam: 44 }, { subject: "Literature", test: 30, exam: 42 }] },
    { name: "05. Ahmed Zainab", gender: "F", subjectScores: [{ subject: "English Language", test: 37, exam: 55 }, { subject: "Mathematics", test: 34, exam: 49 }, { subject: "Biology", test: 35, exam: 51 }, { subject: "Chemistry", test: 33, exam: 47 }, { subject: "Physics", test: 32, exam: 46 }, { subject: "Economics", test: 37, exam: 53 }, { subject: "Civic Education", test: 39, exam: 57 }, { subject: "Computer Studies", test: 36, exam: 54 }, { subject: "Government", test: 38, exam: 55 }, { subject: "Literature", test: 36, exam: 52 }] },
    { name: "06. Akpan Joshua", gender: "M", subjectScores: [{ subject: "English Language", test: 28, exam: 40 }, { subject: "Mathematics", test: 30, exam: 45 }, { subject: "Biology", test: 32, exam: 44 }, { subject: "Chemistry", test: 27, exam: 39 }, { subject: "Physics", test: 29, exam: 41 }, { subject: "Economics", test: 30, exam: 42 }, { subject: "Civic Education", test: 33, exam: 47 }, { subject: "Computer Studies", test: 35, exam: 50 }, { subject: "Government", test: 29, exam: 40 }, { subject: "Literature", test: 25, exam: 36 }] },
    { name: "07. Alabi Kehinde", gender: "F", subjectScores: [{ subject: "English Language", test: 36, exam: 53 }, { subject: "Mathematics", test: 37, exam: 54 }, { subject: "Biology", test: 34, exam: 50 }, { subject: "Chemistry", test: 35, exam: 52 }, { subject: "Physics", test: 33, exam: 49 }, { subject: "Economics", test: 35, exam: 51 }, { subject: "Civic Education", test: 37, exam: 54 }, { subject: "Computer Studies", test: 38, exam: 55 }, { subject: "Government", test: 34, exam: 48 }, { subject: "Literature", test: 35, exam: 50 }] },
    { name: "08. Alabi Taiwo", gender: "M", subjectScores: [{ subject: "English Language", test: 35, exam: 51 }, { subject: "Mathematics", test: 38, exam: 57 }, { subject: "Biology", test: 36, exam: 53 }, { subject: "Chemistry", test: 37, exam: 55 }, { subject: "Physics", test: 36, exam: 53 }, { subject: "Economics", test: 34, exam: 49 }, { subject: "Civic Education", test: 36, exam: 52 }, { subject: "Computer Studies", test: 39, exam: 57 }, { subject: "Government", test: 32, exam: 45 }, { subject: "Literature", test: 31, exam: 44 }] },
    { name: "09. Anayo Amarachi", gender: "F", subjectScores: [{ subject: "English Language", test: 39, exam: 58 }, { subject: "Mathematics", test: 36, exam: 53 }, { subject: "Biology", test: 38, exam: 57 }, { subject: "Chemistry", test: 34, exam: 50 }, { subject: "Physics", test: 35, exam: 51 }, { subject: "Economics", test: 38, exam: 56 }, { subject: "Civic Education", test: 40, exam: 59 }, { subject: "Computer Studies", test: 37, exam: 54 }, { subject: "Government", test: 39, exam: 57 }, { subject: "Literature", test: 40, exam: 59 }] },
    { name: "10. Ani Favour Mmesoma", gender: "F", subjectScores: [{ subject: "English Language", test: 36, exam: 54 }, { subject: "Mathematics", test: 35, exam: 52 }, { subject: "Biology", test: 37, exam: 54 }, { subject: "Chemistry", test: 33, exam: 48 }, { subject: "Physics", test: 34, exam: 49 }, { subject: "Economics", test: 37, exam: 53 }, { subject: "Civic Education", test: 38, exam: 56 }, { subject: "Computer Studies", test: 36, exam: 52 }, { subject: "Government", test: 36, exam: 52 }, { subject: "Literature", test: 38, exam: 55 }] },
    { name: "11. Asuquo Edidiong", gender: "M", subjectScores: [{ subject: "English Language", test: 31, exam: 46 }, { subject: "Mathematics", test: 33, exam: 48 }, { subject: "Biology", test: 30, exam: 44 }, { subject: "Chemistry", test: 28, exam: 41 }, { subject: "Physics", test: 31, exam: 45 }, { subject: "Economics", test: 33, exam: 47 }, { subject: "Civic Education", test: 34, exam: 49 }, { subject: "Computer Studies", test: 35, exam: 51 }, { subject: "Government", test: 32, exam: 46 }, { subject: "Literature", test: 29, exam: 41 }] },
    { name: "12. Awolowo Oladipo", gender: "M", subjectScores: [{ subject: "English Language", test: 34, exam: 50 }, { subject: "Mathematics", test: 37, exam: 55 }, { subject: "Biology", test: 33, exam: 48 }, { subject: "Chemistry", test: 35, exam: 51 }, { subject: "Physics", test: 36, exam: 53 }, { subject: "Economics", test: 35, exam: 51 }, { subject: "Civic Education", test: 36, exam: 53 }, { subject: "Computer Studies", test: 38, exam: 55 }, { subject: "Government", test: 34, exam: 49 }, { subject: "Literature", test: 32, exam: 46 }] },
    { name: "13. Babatunde Pedro", gender: "M", subjectScores: [{ subject: "English Language", test: 27, exam: 39 }, { subject: "Mathematics", test: 29, exam: 41 }, { subject: "Biology", test: 26, exam: 37 }, { subject: "Chemistry", test: 25, exam: 36 }, { subject: "Physics", test: 28, exam: 40 }, { subject: "Economics", test: 31, exam: 44 }, { subject: "Civic Education", test: 30, exam: 43 }, { subject: "Computer Studies", test: 33, exam: 47 }, { subject: "Government", test: 30, exam: 42 }, { subject: "Literature", test: 26, exam: 38 }] },
    { name: "14. Balogun Damilola", gender: "F", subjectScores: [{ subject: "English Language", test: 37, exam: 54 }, { subject: "Mathematics", test: 36, exam: 53 }, { subject: "Biology", test: 35, exam: 51 }, { subject: "Chemistry", test: 34, exam: 49 }, { subject: "Physics", test: 33, exam: 48 }, { subject: "Economics", test: 36, exam: 53 }, { subject: "Civic Education", test: 38, exam: 56 }, { subject: "Computer Studies", test: 37, exam: 54 }, { subject: "Government", test: 37, exam: 54 }, { subject: "Literature", test: 38, exam: 56 }] },
    { name: "15. Bello Mariam", gender: "F", subjectScores: [{ subject: "English Language", test: 40, exam: 59 }, { subject: "Mathematics", test: 38, exam: 57 }, { subject: "Biology", test: 39, exam: 58 }, { subject: "Chemistry", test: 37, exam: 55 }, { subject: "Physics", test: 38, exam: 56 }, { subject: "Economics", test: 39, exam: 58 }, { subject: "Civic Education", test: 40, exam: 60 }, { subject: "Computer Studies", test: 40, exam: 59 }, { subject: "Government", test: 39, exam: 58 }, { subject: "Literature", test: 40, exam: 59 }] },
    { name: "16. Chidiebere Chidera", gender: "M", subjectScores: [{ subject: "English Language", test: 33, exam: 48 }, { subject: "Mathematics", test: 37, exam: 54 }, { subject: "Biology", test: 34, exam: 49 }, { subject: "Chemistry", test: 35, exam: 51 }, { subject: "Physics", test: 36, exam: 53 }, { subject: "Economics", test: 34, exam: 49 }, { subject: "Civic Education", test: 35, exam: 51 }, { subject: "Computer Studies", test: 37, exam: 54 }, { subject: "Government", test: 31, exam: 44 }, { subject: "Literature", test: 30, exam: 43 }] },
    { name: "17. Chukwuma Ngozi", gender: "F", subjectScores: [{ subject: "English Language", test: 38, exam: 56 }, { subject: "Mathematics", test: 34, exam: 50 }, { subject: "Biology", test: 36, exam: 53 }, { subject: "Chemistry", test: 33, exam: 48 }, { subject: "Physics", test: 32, exam: 47 }, { subject: "Economics", test: 37, exam: 54 }, { subject: "Civic Education", test: 39, exam: 57 }, { subject: "Computer Studies", test: 36, exam: 53 }, { subject: "Government", test: 38, exam: 55 }, { subject: "Literature", test: 39, exam: 57 }] },
    { name: "18. Danjuma Ibrahim", gender: "M", subjectScores: [{ subject: "English Language", test: 32, exam: 46 }, { subject: "Mathematics", test: 34, exam: 49 }, { subject: "Biology", test: 33, exam: 47 }, { subject: "Chemistry", test: 31, exam: 44 }, { subject: "Physics", test: 33, exam: 47 }, { subject: "Economics", test: 35, exam: 50 }, { subject: "Civic Education", test: 36, exam: 52 }, { subject: "Computer Studies", test: 35, exam: 51 }, { subject: "Government", test: 34, exam: 49 }, { subject: "Literature", test: 30, exam: 43 }] },
    { name: "19. Dike Emeka", gender: "M", subjectScores: [{ subject: "English Language", test: 34, exam: 50 }, { subject: "Mathematics", test: 39, exam: 58 }, { subject: "Biology", test: 37, exam: 55 }, { subject: "Chemistry", test: 38, exam: 57 }, { subject: "Physics", test: 39, exam: 58 }, { subject: "Economics", test: 33, exam: 48 }, { subject: "Civic Education", test: 35, exam: 51 }, { subject: "Computer Studies", test: 39, exam: 58 }, { subject: "Government", test: 32, exam: 46 }, { subject: "Literature", test: 28, exam: 41 }] },
    { name: "20. Echebiri Nnamdi", gender: "M", subjectScores: [{ subject: "English Language", test: 33, exam: 48 }, { subject: "Mathematics", test: 36, exam: 52 }, { subject: "Biology", test: 35, exam: 50 }, { subject: "Chemistry", test: 34, exam: 49 }, { subject: "Physics", test: 35, exam: 51 }, { subject: "Economics", test: 36, exam: 52 }, { subject: "Civic Education", test: 37, exam: 54 }, { subject: "Computer Studies", test: 38, exam: 55 }, { subject: "Government", test: 35, exam: 51 }, { subject: "Literature", test: 32, exam: 46 }] },
    { name: "21. Effiong Utibe", gender: "F", subjectScores: [{ subject: "English Language", test: 36, exam: 53 }, { subject: "Mathematics", test: 31, exam: 45 }, { subject: "Biology", test: 34, exam: 49 }, { subject: "Chemistry", test: 29, exam: 42 }, { subject: "Physics", test: 30, exam: 43 }, { subject: "Economics", test: 35, exam: 51 }, { subject: "Civic Education", test: 38, exam: 55 }, { subject: "Computer Studies", test: 34, exam: 49 }, { subject: "Government", test: 36, exam: 53 }, { subject: "Literature", test: 37, exam: 54 }] },
    { name: "22. Eze Blessing", gender: "F", subjectScores: [{ subject: "English Language", test: 37, exam: 55 }, { subject: "Mathematics", test: 38, exam: 56 }, { subject: "Biology", test: 39, exam: 57 }, { subject: "Chemistry", test: 36, exam: 53 }, { subject: "Physics", test: 37, exam: 54 }, { subject: "Economics", test: 38, exam: 56 }, { subject: "Civic Education", test: 39, exam: 58 }, { subject: "Computer Studies", test: 39, exam: 57 }, { subject: "Government", test: 37, exam: 54 }, { subject: "Literature", test: 38, exam: 56 }] },
    { name: "23. Ezeh Somto", gender: "M", subjectScores: [{ subject: "English Language", test: 29, exam: 42 }, { subject: "Mathematics", test: 35, exam: 51 }, { subject: "Biology", test: 31, exam: 45 }, { subject: "Chemistry", test: 32, exam: 46 }, { subject: "Physics", test: 34, exam: 49 }, { subject: "Economics", test: 30, exam: 44 }, { subject: "Civic Education", test: 33, exam: 47 }, { subject: "Computer Studies", test: 36, exam: 52 }, { subject: "Government", test: 30, exam: 43 }, { subject: "Literature", test: 28, exam: 40 }] },
    { name: "24. Fadahunsi Olusegun", gender: "M", subjectScores: [{ subject: "English Language", test: 32, exam: 47 }, { subject: "Mathematics", test: 36, exam: 53 }, { subject: "Biology", test: 33, exam: 48 }, { subject: "Chemistry", test: 34, exam: 49 }, { subject: "Physics", test: 35, exam: 51 }, { subject: "Economics", test: 35, exam: 51 }, { subject: "Civic Education", test: 35, exam: 50 }, { subject: "Computer Studies", test: 37, exam: 54 }, { subject: "Government", test: 34, exam: 49 }, { subject: "Literature", test: 31, exam: 45 }] },
    { name: "25. Fatoyinbo Yetunde", gender: "F", subjectScores: [{ subject: "English Language", test: 38, exam: 57 }, { subject: "Mathematics", test: 33, exam: 49 }, { subject: "Biology", test: 36, exam: 53 }, { subject: "Chemistry", test: 31, exam: 45 }, { subject: "Physics", test: 30, exam: 44 }, { subject: "Economics", test: 37, exam: 54 }, { subject: "Civic Education", test: 39, exam: 57 }, { subject: "Computer Studies", test: 35, exam: 51 }, { subject: "Government", test: 38, exam: 56 }, { subject: "Literature", test: 39, exam: 58 }] },
    { name: "26. Gbadamosi Lateef", gender: "M", subjectScores: [{ subject: "English Language", test: 31, exam: 45 }, { subject: "Mathematics", test: 37, exam: 54 }, { subject: "Biology", test: 34, exam: 49 }, { subject: "Chemistry", test: 35, exam: 52 }, { subject: "Physics", test: 37, exam: 55 }, { subject: "Economics", test: 33, exam: 48 }, { subject: "Civic Education", test: 34, exam: 49 }, { subject: "Computer Studies", test: 38, exam: 56 }, { subject: "Government", test: 31, exam: 44 }, { subject: "Literature", test: 29, exam: 41 }] },
    { name: "27. Haruna Farida", gender: "F", subjectScores: [{ subject: "English Language", test: 35, exam: 52 }, { subject: "Mathematics", test: 34, exam: 50 }, { subject: "Biology", test: 35, exam: 51 }, { subject: "Chemistry", test: 33, exam: 48 }, { subject: "Physics", test: 32, exam: 46 }, { subject: "Economics", test: 36, exam: 53 }, { subject: "Civic Education", test: 38, exam: 56 }, { subject: "Computer Studies", test: 36, exam: 52 }, { subject: "Government", test: 37, exam: 54 }, { subject: "Literature", test: 36, exam: 53 }] },
    { name: "28. Ibeabuchi Kamsiyochukwu", gender: "M", subjectScores: [{ subject: "English Language", test: 34, exam: 51 }, { subject: "Mathematics", test: 38, exam: 57 }, { subject: "Biology", test: 37, exam: 55 }, { subject: "Chemistry", test: 38, exam: 56 }, { subject: "Physics", test: 39, exam: 58 }, { subject: "Economics", test: 35, exam: 52 }, { subject: "Civic Education", test: 37, exam: 54 }, { subject: "Computer Studies", test: 39, exam: 58 }, { subject: "Government", test: 33, exam: 48 }, { subject: "Literature", test: 32, exam: 46 }] },
    { name: "29. Igwe Chidinma", gender: "F", subjectScores: [{ subject: "English Language", test: 37, exam: 55 }, { subject: "Mathematics", test: 35, exam: 52 }, { subject: "Biology", test: 37, exam: 54 }, { subject: "Chemistry", test: 34, exam: 50 }, { subject: "Physics", test: 33, exam: 49 }, { subject: "Economics", test: 37, exam: 54 }, { subject: "Civic Education", test: 39, exam: 57 }, { subject: "Computer Studies", test: 37, exam: 54 }, { subject: "Government", test: 38, exam: 56 }, { subject: "Literature", test: 38, exam: 56 }] },
    { name: "30. Jibrin Sadiq", gender: "M", subjectScores: [{ subject: "English Language", test: 30, exam: 44 }, { subject: "Mathematics", test: 34, exam: 50 }, { subject: "Biology", test: 31, exam: 45 }, { subject: "Chemistry", test: 30, exam: 43 }, { subject: "Physics", test: 32, exam: 46 }, { subject: "Economics", test: 33, exam: 48 }, { subject: "Civic Education", test: 35, exam: 51 }, { subject: "Computer Studies", test: 35, exam: 50 }, { subject: "Government", test: 34, exam: 49 }, { subject: "Literature", test: 29, exam: 42 }] },
    { name: "31. Kolawole Segun", gender: "M", subjectScores: [{ subject: "English Language", test: 33, exam: 49 }, { subject: "Mathematics", test: 36, exam: 53 }, { subject: "Biology", test: 34, exam: 50 }, { subject: "Chemistry", test: 33, exam: 48 }, { subject: "Physics", test: 35, exam: 52 }, { subject: "Economics", test: 35, exam: 51 }, { subject: "Civic Education", test: 36, exam: 53 }, { subject: "Computer Studies", test: 37, exam: 54 }, { subject: "Government", test: 33, exam: 48 }, { subject: "Literature", test: 31, exam: 45 }] },
    { name: "32. Lawal Halima", gender: "F", subjectScores: [{ subject: "English Language", test: 39, exam: 57 }, { subject: "Mathematics", test: 35, exam: 52 }, { subject: "Biology", test: 38, exam: 56 }, { subject: "Chemistry", test: 34, exam: 50 }, { subject: "Physics", test: 33, exam: 49 }, { subject: "Economics", test: 38, exam: 56 }, { subject: "Civic Education", test: 40, exam: 59 }, { subject: "Computer Studies", test: 37, exam: 54 }, { subject: "Government", test: 39, exam: 58 }, { subject: "Literature", test: 40, exam: 59 }] },
    { name: "33. Mohammed Abdullahi", gender: "M", subjectScores: [{ subject: "English Language", test: 32, exam: 47 }, { subject: "Mathematics", test: 37, exam: 55 }, { subject: "Biology", test: 35, exam: 51 }, { subject: "Chemistry", test: 36, exam: 53 }, { subject: "Physics", test: 37, exam: 54 }, { subject: "Economics", test: 34, exam: 49 }, { subject: "Civic Education", test: 36, exam: 52 }, { subject: "Computer Studies", test: 38, exam: 56 }, { subject: "Government", test: 33, exam: 48 }, { subject: "Literature", test: 30, exam: 43 }] },
    { name: "34. Musa Grace", gender: "F", subjectScores: [{ subject: "English Language", test: 36, exam: 53 }, { subject: "Mathematics", test: 33, exam: 48 }, { subject: "Biology", test: 34, exam: 50 }, { subject: "Chemistry", test: 31, exam: 45 }, { subject: "Physics", test: 31, exam: 45 }, { subject: "Economics", test: 36, exam: 53 }, { subject: "Civic Education", test: 38, exam: 55 }, { subject: "Computer Studies", test: 35, exam: 51 }, { subject: "Government", test: 37, exam: 54 }, { subject: "Literature", test: 38, exam: 56 }] },
    { name: "35. Nnaji Tobechukwu", gender: "M", subjectScores: [{ subject: "English Language", test: 35, exam: 52 }, { subject: "Mathematics", test: 39, exam: 59 }, { subject: "Biology", test: 38, exam: 57 }, { subject: "Chemistry", test: 39, exam: 58 }, { subject: "Physics", test: 40, exam: 60 }, { subject: "Economics", test: 36, exam: 53 }, { subject: "Civic Education", test: 37, exam: 55 }, { subject: "Computer Studies", test: 40, exam: 59 }, { subject: "Government", test: 33, exam: 48 }, { subject: "Literature", test: 32, exam: 46 }] },
    { name: "36. Nwachukwu Chinedu", gender: "M", subjectScores: [{ subject: "English Language", test: 34, exam: 50 }, { subject: "Mathematics", test: 37, exam: 54 }, { subject: "Biology", test: 36, exam: 52 }, { subject: "Chemistry", test: 35, exam: 51 }, { subject: "Physics", test: 36, exam: 53 }, { subject: "Economics", test: 36, exam: 52 }, { subject: "Civic Education", test: 37, exam: 54 }, { subject: "Computer Studies", test: 38, exam: 56 }, { subject: "Government", test: 35, exam: 51 }, { subject: "Literature", test: 33, exam: 48 }] },
    { name: "37. Nwankwo Emeka", gender: "M", subjectScores: [{ subject: "English Language", test: 31, exam: 46 }, { subject: "Mathematics", test: 35, exam: 52 }, { subject: "Biology", test: 33, exam: 48 }, { subject: "Chemistry", test: 32, exam: 47 }, { subject: "Physics", test: 34, exam: 50 }, { subject: "Economics", test: 34, exam: 49 }, { subject: "Civic Education", test: 35, exam: 51 }, { subject: "Computer Studies", test: 36, exam: 53 }, { subject: "Government", test: 33, exam: 47 }, { subject: "Literature", test: 29, exam: 42 }] },
    { name: "38. Nwosu Kelechi", gender: "M", subjectScores: [{ subject: "English Language", test: 36, exam: 54 }, { subject: "Mathematics", test: 38, exam: 57 }, { subject: "Biology", test: 37, exam: 55 }, { subject: "Chemistry", test: 37, exam: 55 }, { subject: "Physics", test: 38, exam: 56 }, { subject: "Economics", test: 36, exam: 53 }, { subject: "Civic Education", test: 38, exam: 56 }, { subject: "Computer Studies", test: 39, exam: 58 }, { subject: "Government", test: 35, exam: 52 }, { subject: "Literature", test: 34, exam: 50 }] },
    { name: "39. Obi Somtochukwu", gender: "M", subjectScores: [{ subject: "English Language", test: 35, exam: 51 }, { subject: "Mathematics", test: 37, exam: 55 }, { subject: "Biology", test: 36, exam: 53 }, { subject: "Chemistry", test: 36, exam: 54 }, { subject: "Physics", test: 37, exam: 55 }, { subject: "Economics", test: 35, exam: 51 }, { subject: "Civic Education", test: 37, exam: 54 }, { subject: "Computer Studies", test: 38, exam: 56 }, { subject: "Government", test: 34, exam: 50 }, { subject: "Literature", test: 33, exam: 48 }] },
    { name: "40. Obinna Chiamaka", gender: "F", subjectScores: [{ subject: "English Language", test: 38, exam: 57 }, { subject: "Mathematics", test: 34, exam: 51 }, { subject: "Biology", test: 37, exam: 55 }, { subject: "Chemistry", test: 33, exam: 49 }, { subject: "Physics", test: 32, exam: 47 }, { subject: "Economics", test: 38, exam: 56 }, { subject: "Civic Education", test: 40, exam: 59 }, { subject: "Computer Studies", test: 37, exam: 54 }, { subject: "Government", test: 39, exam: 57 }, { subject: "Literature", test: 39, exam: 58 }] },
    { name: "41. Ogbonna Stanley", gender: "M", subjectScores: [{ subject: "English Language", test: 30, exam: 45 }, { subject: "Mathematics", test: 36, exam: 53 }, { subject: "Biology", test: 32, exam: 47 }, { subject: "Chemistry", test: 34, exam: 50 }, { subject: "Physics", test: 35, exam: 52 }, { subject: "Economics", test: 33, exam: 48 }, { subject: "Civic Education", test: 35, exam: 51 }, { subject: "Computer Studies", test: 37, exam: 54 }, { subject: "Government", test: 32, exam: 46 }, { subject: "Literature", test: 28, exam: 41 }] },
    { name: "42. Ogunleye Damilare", gender: "M", subjectScores: [{ subject: "English Language", test: 33, exam: 49 }, { subject: "Mathematics", test: 37, exam: 55 }, { subject: "Biology", test: 34, exam: 50 }, { subject: "Chemistry", test: 35, exam: 52 }, { subject: "Physics", test: 36, exam: 54 }, { subject: "Economics", test: 35, exam: 51 }, { subject: "Civic Education", test: 36, exam: 53 }, { subject: "Computer Studies", test: 38, exam: 56 }, { subject: "Government", test: 34, exam: 50 }, { subject: "Literature", test: 31, exam: 45 }] },
    { name: "43. Okafor Chimamanda", gender: "F", subjectScores: [{ subject: "English Language", test: 40, exam: 59 }, { subject: "Mathematics", test: 36, exam: 53 }, { subject: "Biology", test: 38, exam: 57 }, { subject: "Chemistry", test: 35, exam: 52 }, { subject: "Physics", test: 34, exam: 50 }, { subject: "Economics", test: 39, exam: 58 }, { subject: "Civic Education", test: 40, exam: 60 }, { subject: "Computer Studies", test: 38, exam: 56 }, { subject: "Government", test: 40, exam: 59 }, { subject: "Literature", test: 40, exam: 60 }] },
    { name: "44. Okeke Chukwudi", gender: "M", subjectScores: [{ subject: "English Language", test: 32, exam: 48 }, { subject: "Mathematics", test: 39, exam: 58 }, { subject: "Biology", test: 37, exam: 55 }, { subject: "Chemistry", test: 38, exam: 57 }, { subject: "Physics", test: 39, exam: 58 }, { subject: "Economics", test: 34, exam: 50 }, { subject: "Civic Education", test: 36, exam: 53 }, { subject: "Computer Studies", test: 39, exam: 58 }, { subject: "Government", test: 32, exam: 47 }, { subject: "Literature", test: 30, exam: 44 }] },
    { name: "45. Okonkwo Chinwe", gender: "F", subjectScores: [{ subject: "English Language", test: 37, exam: 56 }, { subject: "Mathematics", test: 35, exam: 52 }, { subject: "Biology", test: 36, exam: 54 }, { subject: "Chemistry", test: 34, exam: 50 }, { subject: "Physics", test: 33, exam: 49 }, { subject: "Economics", test: 37, exam: 55 }, { subject: "Civic Education", test: 39, exam: 58 }, { subject: "Computer Studies", test: 37, exam: 55 }, { subject: "Government", test: 38, exam: 56 }, { subject: "Literature", test: 38, exam: 57 }] },
    { name: "46. Okoro Somto", gender: "M", subjectScores: [{ subject: "English Language", test: 34, exam: 50 }, { subject: "Mathematics", test: 38, exam: 56 }, { subject: "Biology", test: 35, exam: 52 }, { subject: "Chemistry", test: 36, exam: 53 }, { subject: "Physics", test: 37, exam: 55 }, { subject: "Economics", test: 35, exam: 51 }, { subject: "Civic Education", test: 37, exam: 54 }, { subject: "Computer Studies", test: 38, exam: 56 }, { subject: "Government", test: 34, exam: 49 }, { subject: "Literature", test: 32, exam: 46 }] },
    { name: "47. Oladipo Temitope", gender: "F", subjectScores: [{ subject: "English Language", test: 36, exam: 54 }, { subject: "Mathematics", test: 34, exam: 50 }, { subject: "Biology", test: 35, exam: 52 }, { subject: "Chemistry", test: 32, exam: 47 }, { subject: "Physics", test: 31, exam: 46 }, { subject: "Economics", test: 36, exam: 53 }, { subject: "Civic Education", test: 38, exam: 56 }, { subject: "Computer Studies", test: 36, exam: 53 }, { subject: "Government", test: 37, exam: 54 }, { subject: "Literature", test: 37, exam: 55 }] },
    { name: "48. Sanusi Hauwa", gender: "F", subjectScores: [{ subject: "English Language", test: 36, exam: 53 }, { subject: "Mathematics", test: 35, exam: 51 }, { subject: "Biology", test: 36, exam: 53 }, { subject: "Chemistry", test: 33, exam: 48 }, { subject: "Physics", test: 32, exam: 47 }, { subject: "Economics", test: 37, exam: 54 }, { subject: "Civic Education", test: 39, exam: 57 }, { subject: "Computer Studies", test: 36, exam: 53 }, { subject: "Government", test: 38, exam: 55 }, { subject: "Literature", test: 37, exam: 54 }] },
    { name: "49. Suleiman Fatima", gender: "F", subjectScores: [{ subject: "English Language", test: 38, exam: 56 }, { subject: "Mathematics", test: 36, exam: 53 }, { subject: "Biology", test: 37, exam: 55 }, { subject: "Chemistry", test: 35, exam: 52 }, { subject: "Physics", test: 34, exam: 50 }, { subject: "Economics", test: 38, exam: 56 }, { subject: "Civic Education", test: 40, exam: 59 }, { subject: "Computer Studies", test: 38, exam: 56 }, { subject: "Government", test: 39, exam: 58 }, { subject: "Literature", test: 39, exam: 58 }] },
    { name: "50. Yusuf Yakubu", gender: "M", subjectScores: [{ subject: "English Language", test: 33, exam: 48 }, { subject: "Mathematics", test: 37, exam: 55 }, { subject: "Biology", test: 35, exam: 51 }, { subject: "Chemistry", test: 36, exam: 53 }, { subject: "Physics", test: 37, exam: 55 }, { subject: "Economics", test: 35, exam: 52 }, { subject: "Civic Education", test: 36, exam: 53 }, { subject: "Computer Studies", test: 38, exam: 56 }, { subject: "Government", test: 34, exam: 50 }, { subject: "Literature", test: 31, exam: 45 }] }
  ]
};

// Common Nigerian first & last names for large realistic cohorts (100 - 200 students)
const FIRST_NAMES_M = ["Adebayo", "Chinedu", "Emeka", "Ibrahim", "Babatunde", "Somtochukwu", "Kelechi", "Oladipo", "Yakubu", "Segun", "Stanley", "Damilare", "Chukwudi", "Lateef", "Faruk", "Obinna", "Tunde", "Uche", "Godswill", "Kamsi"];
const FIRST_NAMES_F = ["Mariam", "Favour", "Chisom", "Hauwa", "Ngozi", "Folashade", "Zainab", "Amarachi", "Blessing", "Farida", "Halima", "Grace", "Chimamanda", "Chinwe", "Temitope", "Yetunde", "Chiamaka", "Adaeze", "Precious", "Ifunanya"];
const SURNAMES = ["Nwosu", "Bello", "Akpan", "Obi", "Sanusi", "Pedro", "Eze", "Danjuma", "Adeyemi", "Balogun", "Okonkwo", "Suleiman", "Musa", "Lawal", "Okeinwo", "Akeyemi", "Okafor", "Okeke", "Nwankwo", "Ibeabuchi", "Ogbonna", "Kolawole", "Mohammed", "Nnaji", "Fadahunsi"];

const HIGH_SCHOOL_SUBJECTS = [
  "English Language",
  "Mathematics",
  "Civic Education",
  "Biology",
  "Chemistry",
  "Physics",
  "Economics",
  "Computer Studies",
  "Agricultural Science",
  "Government",
];

export function generateBroadsheetDataset(count: number, className = `Grade 10 (${count} Students Cohort)`) {
  const students = [];
  for (let i = 1; i <= count; i++) {
    const isMale = i % 2 !== 0;
    const fList = isMale ? FIRST_NAMES_M : FIRST_NAMES_F;
    const firstName = fList[(i * 7) % fList.length];
    const surname = SURNAMES[(i * 11) % SURNAMES.length];
    const numPrefix = i < 10 ? `0${i}` : `${i}`;
    const name = `${numPrefix}. ${surname} ${firstName}`;

    const subjectScores = HIGH_SCHOOL_SUBJECTS.map((subject, sIdx) => {
      // Deterministic pseudo-random scores based on student and subject index
      const baseTest = 26 + ((i * 13 + sIdx * 7) % 14); // 26 to 39
      const baseExam = 38 + ((i * 17 + sIdx * 11) % 22); // 38 to 59
      return {
        subject,
        test: Math.min(40, baseTest),
        exam: Math.min(60, baseExam),
      };
    });

    students.push({
      name,
      gender: isMale ? "M" : "F",
      subjectScores,
    });
  }

  return {
    className,
    term: "1st Term",
    academicYear: "2025/2026",
    subjects: HIGH_SCHOOL_SUBJECTS,
    students,
  };
}

export const BROADSHEET_100_STUDENTS_JSON = generateBroadsheetDataset(100, "Grade 10 (100 Students Broadsheet)");
export const BROADSHEET_200_STUDENTS_JSON = generateBroadsheetDataset(200, "Grade 11 (200 Students Grand Broadsheet)");

export function generateCsvBroadsheet(count: number): string {
  const ds = generateBroadsheetDataset(count);
  const headerCols = ["STUDENT NAME", ...ds.subjects.map(s => `${s} (T/E)`)];
  const lines = [
    `Teacher Handwritten Classroom Score Record`,
    `Class: ${ds.className}`,
    `Session: 2025/2026 Academic Year | 1st Term`,
    `NOTE: Raw Test marks out of 40 | Raw Exam marks out of 60`,
    ``,
    headerCols.join(" | "),
  ];

  ds.students.forEach((st) => {
    const rowCols = [st.name];
    st.subjectScores.forEach((sc) => {
      rowCols.push(`${sc.test} / ${sc.exam}`);
    });
    lines.push(rowCols.join(" | "));
  });

  return lines.join("\n");
}


