import { EventEmitter } from "events";
import { StoredCloudFile, saveGeneratedPdfToCloud } from "./cloudStorage";
import { computeClassResults } from "../src/utils/gradeEngine";
import { generateClassroomPdf } from "./serverPdfGenerator";
import {
  parseTabularScores,
  auditAndSanitizeRoster,
  mergeMultiImagePanels,
  BroadsheetPanel,
} from "../src/utils/tabularScoreParser";
import { processWithDocumentAiFormParser, DEFAULT_PROCESSOR_ID } from "./documentAiService";
import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai";
import sharp from "sharp";

// Prevent native libvips memory retention on Render 512MB RAM
sharp.cache(false);
try {
  sharp.concurrency(1);
} catch {}

const EXTRACTION_SYSTEM_INSTRUCTION = `You are the master automated OCR engine for Nigerian, African, and international school broadsheets and grade sheets.
Your task is to transcribe teacher ledger score sheets with 100% UNCOMPROMISED ACCURACY into pure JSON.

CRITICAL EXTRACTION DIRECTIVES:
1. COMPLETE FULL ROSTER SCAN (ZERO TRUNCATION):
   - You MUST extract EVERY SINGLE student row present on the sheet from Row 1 down to the very last row.
   - Whether the sheet has 10, 20, 35, 50, 75, or 100+ students, you MUST output ALL of them.
   - UNDER NO CIRCUMSTANCES should you summarize, sample, truncate, or stop early.
   - Check the serial numbers on the left (e.g. 1, 2, 3 ... 35). Extract every row.

2. METICULOUS CHARACTER-BY-CHARACTER NAME FIDELITY:
   - Student names are written in ALL CAPITAL LETTERS (e.g. "AGUEKWE IFEANYICHUKWU KING", "AMAECHI NNOZOR", "MARIAM BELLO").
   - Transcribe every student name cleanly in UPPERCASE with exact fidelity.
   - Strip leading serial numbers (like '1.', '02.', '[3]') from the name, keeping the clean full name.

3. HIGHEST NUMERIC EXTRACTION PRECISION & ZERO-SUBSTITUTION BAN:
   - YOU MUST TRANSCRIBE EVERY SINGLE NUMBER WITH 100% UNCOMPROMISED ACCURACY.
   - For every student row, read the Test mark (typically out of 40) and Exam mark (typically out of 60) for every subject column.
   - In cells written with a slash like '36 / 54', 36 is Test, and 54 is Exam.
   - NEVER substitute 0 for visible numbers! If a student has marks written, output those exact numbers.
   - Only output 0 if the cell is explicitly dashed ('-'), empty, or marked 'A' / 'ABS' (absent).
   - In standard teacher sheets, Column 100 (Total) is often left blank because software computes totals automatically.

4. EXHAUSTIVE MULTI-SUBJECT COLUMN EXTRACTION:
   - Extract EVERY subject column appearing on the ledger (e.g. Mathematics, English Language, Agricultural Science, Civic Education, Computer Studies/ICT, Basic Science, etc.).
   - In the 'subjects' array, list every detected subject name.
   - In each student's 'subjectScores', provide an entry for EVERY detected subject with their test and exam marks.

5. STRICT JSON FORMAT:
   Return valid JSON matching:
   {
     "className": "...",
     "term": "...",
     "academicYear": "...",
     "subjects": ["Mathematics", "English Language", "Agricultural Science"],
     "students": [
       {
         "rollNumber": "1",
         "name": "CHUKWUEMEKA OBI",
         "gender": "M",
         "subjectScores": [
           { "subject": "Mathematics", "test": 28, "exam": 52 },
           { "subject": "English Language", "test": 31, "exam": 49 },
           { "subject": "Agricultural Science", "test": 35, "exam": 55 }
         ]
       }
     ]
   }`;

export type TaskStatus = "queued" | "processing" | "completed" | "failed";
export type TaskStep =
  | "upload_saved"
  | "extracting"
  | "calculating"
  | "pdf_generating"
  | "completed"
  | "failed";

export interface BackgroundTask {
  id: string;
  createdAt: number;
  updatedAt: number;
  status: TaskStatus;
  step: TaskStep;
  progress: number; // 0 - 100
  message: string;
  files: StoredCloudFile[];
  textData?: string;
  options: {
    processorId?: string;
    location?: string;
    projectId?: string;
    mimeType?: string;
    className?: string;
    term?: string;
    academicYear?: string;
    schoolName?: string;
  };
  result?: any;
  pdfUrl?: string;
  error?: string;
  processingTimeMs?: number;
}

// Global Event Emitter for Real-Time SSE / WebSocket Push Notifications
export const taskEvents = new EventEmitter();
taskEvents.setMaxListeners(500);

// In-Memory Task Registry with automated 15-minute TTL eviction and max 40 tasks LRU bound
const tasksStore = new Map<string, BackgroundTask>();
const queue: string[] = [];
let activeWorkers = 0;
// Critical for Render 512MB: Concurrency 1 ensures background jobs execute sequentially without memory spiking
const MAX_CONCURRENT_WORKERS = 1;
const MAX_STORED_TASKS = 40;
const TASK_RETENTION_MS = 15 * 60 * 1000; // 15 minutes

// Automated task cleanup to prevent memory leaks from accumulated tasks
setInterval(() => {
  const now = Date.now();
  for (const [id, task] of tasksStore.entries()) {
    if (task.status === "completed" || task.status === "failed") {
      if (now - task.updatedAt > TASK_RETENTION_MS) {
        tasksStore.delete(id);
      }
    }
  }
  // Enforce hard LRU ceiling
  while (tasksStore.size > MAX_STORED_TASKS) {
    const oldestKey = tasksStore.keys().next().value;
    if (oldestKey) tasksStore.delete(oldestKey);
    else break;
  }
}, 3 * 60 * 1000);

// Google Gen AI Client Lazy Init
const DEFAULT_GEMINI_API_KEY = "";
let aiClient: GoogleGenAI | null = null;
function getAI(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = (
      process.env.GEMINI_API_KEY ||
      process.env.API_KEY ||
      process.env.GOOGLE_API_KEY ||
      process.env.GOOGLE_GENAI_API_KEY ||
      DEFAULT_GEMINI_API_KEY
    ).trim();
    if (!apiKey) {
      throw new Error(
        "GEMINI_API_KEY is not configured in backend environment variables. Please add GEMINI_API_KEY in your Render Web Service Environment settings."
      );
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build-background-worker",
        },
      },
    });
  }
  return aiClient;
}

/**
 * Creates and registers a new task, returning immediately to the web request
 */
export function enqueueTask(
  files: StoredCloudFile[],
  textData?: string,
  options: BackgroundTask["options"] = {}
): BackgroundTask {
  const taskId = `task_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const task: BackgroundTask = {
    id: taskId,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    status: "queued",
    step: "upload_saved",
    progress: 5,
    message: "File uploaded successfully, processing your data...",
    files,
    textData,
    options,
  };

  tasksStore.set(taskId, task);
  queue.push(taskId);

  // Notify listeners that task is queued
  taskEvents.emit(`update:${taskId}`, task);
  taskEvents.emit("taskQueued", task);

  // Trigger worker loop asynchronously
  setImmediate(processNextQueueItem);

  return task;
}

export function getTask(taskId: string): BackgroundTask | undefined {
  return tasksStore.get(taskId);
}

export function updateTask(taskId: string, patch: Partial<BackgroundTask>): BackgroundTask | null {
  const task = tasksStore.get(taskId);
  if (!task) return null;

  Object.assign(task, patch, { updatedAt: Date.now() });
  tasksStore.set(taskId, task);

  taskEvents.emit(`update:${taskId}`, task);
  return task;
}

export function getAllTasks(): BackgroundTask[] {
  return Array.from(tasksStore.values());
}

/**
 * Background Task Worker Dispatcher
 */
async function processNextQueueItem() {
  if (activeWorkers >= MAX_CONCURRENT_WORKERS || queue.length === 0) {
    return;
  }

  const taskId = queue.shift();
  if (!taskId) return;

  const task = tasksStore.get(taskId);
  if (!task || task.status !== "queued") {
    return;
  }

  activeWorkers++;
  const startTime = Date.now();

  try {
    await executeBackgroundTask(task);
  } catch (err: any) {
    console.error(`[TaskWorker] Task ${taskId} failed:`, err);
    updateTask(taskId, {
      status: "failed",
      step: "failed",
      error: err?.message || "Internal background processing failure.",
      message: `Failed: ${err?.message || "An error occurred during background processing."}`,
      processingTimeMs: Date.now() - startTime,
    });
  } finally {
    activeWorkers--;
    // Check if more jobs are waiting in the queue
    setImmediate(processNextQueueItem);
  }
}

/**
 * Dedicated Asynchronous Background Worker Task
 * Executes:
 * 1. Heavy Extraction (Document AI / Gemini AI / Deterministic OCR)
 * 2. Heavy Ranking & Average Calculations (Tie-skipping, remarks, subject stats)
 * 3. Server-Side PDF Generation (Master broadsheet + individual student report cards)
 */
async function executeBackgroundTask(task: BackgroundTask) {
  const taskId = task.id;
  const startTime = Date.now();

  // -------------------------------------------------------------------------
  // PHASE 1: EXTRACTION (Document AI / Gemini AI / Tabular Text)
  // -------------------------------------------------------------------------
  updateTask(taskId, {
    status: "processing",
    step: "extracting",
    progress: 25,
    message: "Extracting student rosters, subject columns, and scores...",
  });

  const rawImages: string[] = [];
  for (const f of task.files) {
    if (f.mimeType.startsWith("image/")) {
      const buf = await import("fs").then((m) => m.promises.readFile(f.path));
      rawImages.push(`data:${f.mimeType};base64,${buf.toString("base64")}`);
    }
  }

  let extractedResult: any = null;
  const rawTextContent = (task.textData || "").trim();

  // 1a. Fast deterministic parsing if text provided
  if (rawImages.length === 0 && rawTextContent) {
    const offlineResult = parseTabularScores(rawTextContent);
    if (offlineResult && offlineResult.students && offlineResult.students.length > 0) {
      extractedResult = offlineResult;
    }
  }

  // 1b. Document AI Form Parser (if images present and enabled)
  const isDocumentAiEnabled = process.env.ENABLE_DOCUMENT_AI === "true";
  if (!extractedResult && rawImages.length > 0 && isDocumentAiEnabled) {
    try {
      updateTask(taskId, {
        progress: 35,
        message: "Processing with Google Cloud Document AI Form Parser...",
      });

      const docAiStudents: any[] = [];
      const docAiSubjectsSet = new Set<string>();
      let docAiClassName = task.options.className || "Class Broadsheet";
      let docAiTerm = task.options.term || "1st Term";
      let docAiAcademicYear = task.options.academicYear || "2025/2026";

      for (const img of rawImages) {
        const docRes = await processWithDocumentAiFormParser({
          imageBase64: img,
          mimeType: task.options.mimeType || "image/jpeg",
          processorId: task.options.processorId || DEFAULT_PROCESSOR_ID,
          location: task.options.location,
          projectId: task.options.projectId,
        });

        if (docRes.className) docAiClassName = docRes.className;
        if (docRes.term) docAiTerm = docRes.term;
        if (docRes.academicYear) docAiAcademicYear = docRes.academicYear;
        if (Array.isArray(docRes.subjects)) {
          docRes.subjects.forEach((s) => docAiSubjectsSet.add(s));
        }
        if (Array.isArray(docRes.students) && docRes.students.length > 0) {
          docAiStudents.push(...docRes.students);
        }
      }

      if (docAiStudents.length > 0) {
        extractedResult = {
          className: docAiClassName,
          term: docAiTerm,
          academicYear: docAiAcademicYear,
          subjects: Array.from(docAiSubjectsSet),
          students: docAiStudents,
        };
      }
    } catch (docErr) {
      console.warn(`[TaskWorker] Document AI notice for ${taskId}:`, docErr);
    }
  }

  // 1c. Gemini Vision AI Extraction (Fallback or Primary Multi-Image)
  if (!extractedResult && (rawImages.length > 0 || rawTextContent)) {
    updateTask(taskId, {
      progress: 45,
      message: rawImages.length > 1
        ? `Extracting ${rawImages.length} score sheet panels in parallel with Gemini AI...`
        : "Processing sheet through Gemini AI Vision...",
    });

    const ai = getAI();

    async function prepareImageForWorker(
      input: string,
      fallbackMime = "image/jpeg"
    ): Promise<{ mimeType: string; base64: string }> {
      try {
        let cleanB64 = input;
        if (input.startsWith("data:")) {
          const commaIdx = input.indexOf(",");
          if (commaIdx !== -1) {
            cleanB64 = input.slice(commaIdx + 1);
          }
        }
        cleanB64 = cleanB64.replace(/\s/g, "");
        const inBuffer = Buffer.from(cleanB64, "base64");
        const meta = await sharp(inBuffer).metadata();
        const maxDim = 2400;
        const curW = meta.width || 2400;
        const curH = meta.height || 2400;

        let pipeline = sharp(inBuffer).rotate(); // auto-rotate based on EXIF orientation
        if (curW > maxDim || curH > maxDim) {
          pipeline = pipeline.resize(maxDim, maxDim, { fit: "inside", withoutEnlargement: true });
        }

        const outBuffer = await pipeline
          .normalize() // enhances dynamic range so dark/faint ink in lower rows of broadsheet stands out clearly
          .jpeg({ quality: 90, mozjpeg: true })
          .toBuffer();

        return {
          base64: outBuffer.toString("base64"),
          mimeType: "image/jpeg",
        };
      } catch (err) {
        console.warn("[TaskWorker] Image normalization fallback:", err);
        if (input.startsWith("data:")) {
          const commaIdx = input.indexOf(",");
          if (commaIdx !== -1) {
            const metaStr = input.slice(5, commaIdx);
            const mime = metaStr.split(";")[0] || fallbackMime;
            const b64 = input.slice(commaIdx + 1).replace(/\s/g, "");
            return { mimeType: mime, base64: b64 };
          }
        }
        return { mimeType: fallbackMime, base64: input.replace(/\s/g, "") };
      }
    }

    // Helper: Execute Gemini extraction with generous timeout, clean JSON parsing, and resilient model ladder
    async function extractFromContents(contents: any[], label: string): Promise<any> {
      // Prioritize official high-speed, high-quality models with generous 65s timeout for complex ledgers
      const candidateModels = [
        {
          model: "gemini-3.8-flash",
          timeoutMs: 65000,
          config: {
            systemInstruction: EXTRACTION_SYSTEM_INSTRUCTION,
            responseMimeType: "application/json",
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            maxOutputTokens: 65536,
          },
        },
        {
          model: "gemini-flash-latest",
          timeoutMs: 65000,
          config: {
            systemInstruction: EXTRACTION_SYSTEM_INSTRUCTION,
            responseMimeType: "application/json",
            maxOutputTokens: 65536,
          },
        },
        {
          model: "gemini-3.1-flash-lite",
          timeoutMs: 65000,
          config: {
            systemInstruction: EXTRACTION_SYSTEM_INSTRUCTION,
            responseMimeType: "application/json",
            maxOutputTokens: 65536,
          },
        },
      ];

      let lastErr: any = null;
      for (const { model, timeoutMs, config } of candidateModels) {
        let timer: NodeJS.Timeout | null = null;
        try {
          console.log(`[TaskWorker] ${label} calling ${model} (timeout ${timeoutMs / 1000}s)...`);
          const apiCall = ai.models.generateContent({
            model,
            contents,
            config,
          });

          const timeoutPromise = new Promise((_, reject) => {
            timer = setTimeout(
              () => reject(new Error(`${label} timed out after ${timeoutMs / 1000}s on ${model}`)),
              timeoutMs
            );
          });
          const resp: any = await Promise.race([apiCall, timeoutPromise]);
          if (timer) clearTimeout(timer);

          const rawText = (resp?.text || "").trim();
          const cleanJson = rawText.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
          const parsed = JSON.parse(cleanJson || "{}");
          if (parsed && (Array.isArray(parsed.students) || Array.isArray(parsed.records))) {
            const studentCount = (parsed.students || parsed.records || []).length;
            console.log(`[TaskWorker] ${label} succeeded on ${model}! Extracted ${studentCount} students.`);
            return parsed;
          }
        } catch (mErr: any) {
          if (timer) clearTimeout(timer);
          lastErr = mErr;
          console.warn(`[TaskWorker] ${label} on ${model} notice:`, mErr?.message || mErr);
          // Fail over immediately to next candidate model without stalling
        }
      }

      if (lastErr) throw lastErr;
      return null;
    }

    if (rawImages.length > 1) {
      // Resilient multi-section extraction with staggered start to prevent API rate-limit bottlenecks
      const totalSections = rawImages.length;
      const panelPromises = rawImages.map(async (img, i) => {
        // Stagger requests slightly (600ms per section) to avoid simultaneous burst throttling
        if (i > 0) {
          await new Promise((r) => setTimeout(r, i * 600));
        }
        const { mimeType, base64 } = await prepareImageForWorker(img);

        const contents = [
          { inlineData: { mimeType, data: base64 } },
          {
            text: `Extract student scores table. Section ${i + 1} of ${totalSections}.
CRITICAL REQUIREMENTS:
1. Scan the ENTIRE document from row 1 down to the very last row. Extract ALL students on this sheet without exception (e.g. all 20, 30, 40, or 50+ students). UNDER NO CIRCUMSTANCES should you truncate or stop after 10 rows!
2. For EVERY student, extract their exact handwritten or printed marks for Test (out of 40) and Exam (out of 60) for every subject column.
3. NEVER return 0 or empty scores for students in the middle or bottom of the sheet unless the cell literally has '0', '-', or 'ABS'. Read every number with surgical fidelity.
4. Return pure JSON matching schema: { className, term, academicYear, subjects: [...], students: [{ rollNumber, name, gender, subjectScores: [{ subject, test, exam }] }] }`,
          },
        ];

        return extractFromContents(contents, `Section ${i + 1}`);
      });

      const panelResults = await Promise.allSettled(panelPromises);
      const validPanels: any[] = [];
      const failedErrors: string[] = [];

      for (let idx = 0; idx < panelResults.length; idx++) {
        const res = panelResults[idx];
        if (res.status === "fulfilled" && res.value && Array.isArray(res.value.students)) {
          validPanels.push(res.value);
        } else {
          const errReason = res.status === "rejected" ? res.reason?.message || String(res.reason) : "Invalid student data";
          failedErrors.push(`Section ${idx + 1}: ${errReason}`);
          console.warn(`[TaskWorker] Section ${idx + 1} extraction failed:`, errReason);

          // Retry failed section individually once more
          try {
            console.log(`[TaskWorker] Retrying Section ${idx + 1} individually...`);
            const { mimeType, base64 } = await prepareImageForWorker(rawImages[idx]);
            const retryContents = [
              { inlineData: { mimeType, data: base64 } },
              {
                text: `Extract student scores table. Section ${idx + 1} of ${totalSections}.
CRITICAL REQUIREMENTS:
1. Extract EVERY SINGLE student row present in this section from top to bottom. Do NOT stop after 10 rows; extract all rows without exception.
2. For every student, read their handwritten or printed numbers for Test and Exam in each subject column with surgical precision. Never substitute 0 for visible numbers.
3. Return pure JSON matching schema: { className, term, academicYear, subjects: [...], students: [{ rollNumber, name, gender, subjectScores: [{ subject, test, exam }] }] }`,
              },
            ];
            const retryResult = await extractFromContents(retryContents, `Section ${idx + 1} (Retry)`);
            if (retryResult && Array.isArray(retryResult.students)) {
              validPanels.push(retryResult);
              console.log(`[TaskWorker] Section ${idx + 1} retry succeeded!`);
            }
          } catch (retryErr: any) {
            console.error(`[TaskWorker] Section ${idx + 1} retry also failed:`, retryErr?.message || retryErr);
          }
        }
      }

      if (validPanels.length > 0) {
        extractedResult = mergeMultiImagePanels(validPanels);
      } else if (failedErrors.length > 0) {
        throw new Error(`Failed to extract score sheets: ${failedErrors.join("; ")}`);
      }
    } else {
      // Single image or raw text
      const contents: any[] = [];
      if (rawImages.length === 1) {
        const { mimeType, base64 } = await prepareImageForWorker(rawImages[0]);
        contents.push({ inlineData: { mimeType, data: base64 } });
      }
      contents.push({
        text: rawTextContent
          ? `Extract all student names and marks from text:\n\n${rawTextContent}\n\nCRITICAL REQUIREMENTS:\n1. Extract EVERY student row without stopping.\n2. Read every test and exam score with 100% precision.\n3. Return JSON: { className, term, academicYear, subjects: [], students: [{ rollNumber, name, gender, subjectScores: [{ subject, test, exam }] }] }`
          : `Extract student scores from this sheet.
CRITICAL REQUIREMENTS:
1. Scan the ENTIRE document from Row 1 down to the very last row. Extract ALL students on this sheet without exception (e.g. all 20, 30, 40, or 50+ students). UNDER NO CIRCUMSTANCES should you truncate or stop after 10 rows!
2. For EVERY student, extract their exact handwritten or printed marks for Test (out of 40) and Exam (out of 60) for every subject column.
3. NEVER return 0 or empty scores for students in the middle or bottom of the sheet unless the cell literally has '0', '-', or 'ABS'. Read every number with surgical fidelity.
4. Return pure JSON matching:
{
  "className": "...",
  "term": "...",
  "academicYear": "...",
  "subjects": ["Mathematics", "English Language", "Agricultural Science"],
  "students": [
    {
      "rollNumber": "1",
      "name": "FULL STUDENT NAME IN CAPITAL LETTERS",
      "gender": "M",
      "subjectScores": [
        { "subject": "Mathematics", "test": 28, "exam": 52 },
        ...
      ]
    }
  ]
}`,
      });

      extractedResult = await extractFromContents(contents, "Single Sheet");
    }
  }

  // Fallback to deterministic parser if nothing else worked and text exists
  if (!extractedResult && rawTextContent) {
    extractedResult = parseTabularScores(rawTextContent);
  }

  if (!extractedResult || !Array.isArray(extractedResult.students) || extractedResult.students.length === 0) {
    throw new Error("Could not detect any student score rows from the uploaded file.");
  }

  // Audit and sanitize roster
  const sanitized = auditAndSanitizeRoster(extractedResult);

  // -------------------------------------------------------------------------
  // PHASE 2: HEAVY RANKING & AVERAGE CALCULATIONS
  // -------------------------------------------------------------------------
  updateTask(taskId, {
    progress: 65,
    step: "calculating",
    message: "Calculating student grand totals, averages, competition ranks, and subject stats...",
  });

  const subjects: string[] =
    sanitized.subjects && sanitized.subjects.length > 0 ? sanitized.subjects : ["General Assessment"];

  // Normalize raw students for gradeEngine
  const rawStudents = sanitized.students.map((st: any, idx: number) => {
    const scoresMap: Record<string, { test: number; exam: number }> = {};
    if (Array.isArray(st.subjectScores)) {
      st.subjectScores.forEach((sc: any) => {
        if (sc?.subject) {
          scoresMap[sc.subject] = {
            test: Number(sc.test) || 0,
            exam: Number(sc.exam) || 0,
          };
        }
      });
    }
    return {
      id: st.id || `stu_${idx + 1}`,
      name: st.name || `Student ${idx + 1}`,
      gender: st.gender || "Unspecified",
      rollNumber: st.rollNumber || String(idx + 1),
      scores: scoresMap,
    };
  });

  // Execute ranking, subject averages, highest/lowest, and teacher/principal remarks
  const classComputations = computeClassResults(rawStudents, subjects);

  // -------------------------------------------------------------------------
  // PHASE 3: SERVER-SIDE PDF GENERATION
  // -------------------------------------------------------------------------
  updateTask(taskId, {
    progress: 85,
    step: "pdf_generating",
    message: "Generating Master Broadsheet and Student Report Cards PDF...",
  });

  const metadata = {
    schoolName: task.options.schoolName || "EAGLES MIND SCHOOLS",
    className: sanitized.className || task.options.className || "Class Broadsheet",
    term: sanitized.term || task.options.term || "1st Term",
    academicYear: sanitized.academicYear || task.options.academicYear || "2025/2026",
  };

  let generatedPdfUrl: string | undefined;
  try {
    const pdfBuffer = await generateClassroomPdf(
      classComputations.computedStudents,
      subjects,
      metadata as any,
      classComputations.classAverage,
      classComputations.subjectAverages,
      {
        schoolName: metadata.schoolName,
        className: metadata.className,
        term: metadata.term,
        academicYear: metadata.academicYear,
      }
    );

    generatedPdfUrl = await saveGeneratedPdfToCloud(taskId, pdfBuffer);
  } catch (pdfErr) {
    console.warn(`[TaskWorker] PDF generation notice for ${taskId}:`, pdfErr);
  }

  // -------------------------------------------------------------------------
  // PHASE 4: TASK COMPLETION
  // -------------------------------------------------------------------------
  const totalDuration = Date.now() - startTime;
  const finalResultData = {
    className: metadata.className,
    term: metadata.term,
    academicYear: metadata.academicYear,
    subjects,
    students: sanitized.students,
    computedStudents: classComputations.computedStudents,
    classAverage: classComputations.classAverage,
    subjectAverages: classComputations.subjectAverages,
    subjectHighest: classComputations.subjectHighest,
    subjectLowest: classComputations.subjectLowest,
    totalStudents: classComputations.computedStudents.length,
    pdfUrl: generatedPdfUrl,
  };

  // Free heavy payload data from memory once completed
  delete task.textData;

  updateTask(taskId, {
    status: "completed",
    step: "completed",
    progress: 100,
    message: `Processing completed successfully! ${finalResultData.totalStudents} students calculated and ranked.`,
    result: finalResultData,
    pdfUrl: generatedPdfUrl,
    processingTimeMs: totalDuration,
  });

  console.log(`[TaskWorker] Completed Task ${taskId} in ${totalDuration}ms`);
}

/**
 * Returns queue telemetry and health
 */
export function getQueueTelemetry() {
  return {
    activeWorkers,
    maxConcurrentWorkers: MAX_CONCURRENT_WORKERS,
    queuedTasks: queue.length,
    totalTasksRecorded: tasksStore.size,
  };
}
