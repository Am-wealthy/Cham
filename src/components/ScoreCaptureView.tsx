import React, { useState, useRef, useEffect } from "react";
import {
  Upload,
  Camera,
  FileText,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Eye,
  ArrowRight,
  RefreshCw,
  Loader2,
  TableProperties,
  Plus,
  Trash2,
  Users,
  FileSpreadsheet,
  Link as LinkIcon,
  Mail,
  Send,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Settings,
  X,
  FileCheck2,
  School,
  Download,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Lock,
  HelpCircle,
} from "lucide-react";
import { ExtractionResponse, ClassMetadata, AdminDestinationType, SchoolAccount } from "../types";
import { isPaymentCompleted } from "../utils/paymentSecurity";
import { extractSpreadsheetId } from "../utils/googleSheetsService";
import {
  SAMPLE_RAW_SHEET_TEXT,
  BROADSHEET_30_STUDENTS_JSON,
  BROADSHEET_50_STUDENTS_JSON,
  BROADSHEET_100_STUDENTS_JSON,
  BROADSHEET_200_STUDENTS_JSON,
  generateCsvBroadsheet,
} from "../data/sampleSheets";
import { parseTabularScores } from "../utils/tabularScoreParser";
import { ScanSheetInstructionModal } from "./ScanSheetInstructionModal";
import { ScoreCrossCheckPanel } from "./ScoreCrossCheckPanel";
import { createSafeImage } from "../utils/safeEvents";
import { getApiBaseUrl, setBackendUrl, testBackendConnection } from "../utils/apiConfig";

interface ScoreCaptureViewProps {
  onExtractionComplete: (data: ExtractionResponse) => void;
  onNavigateToMatrix: () => void;
  adminSheetUrl?: string;
  onAdminSheetUrlChange?: (url: string) => void;
  metadata?: ClassMetadata;
  onOpenClassSetup?: () => void;
  onUpdateMetadata?: (updater: (prev: ClassMetadata) => ClassMetadata) => void;
  isTeacherSession?: boolean;
  isOpenInstructions?: boolean;
  onCloseInstructions?: () => void;
  onOpenAuthModal?: () => void;
  activeSchool?: SchoolAccount | null;
  hasPaidSubscription?: boolean;
  onOpenPaymentModal?: () => void;
}

export const ScoreCaptureView: React.FC<ScoreCaptureViewProps> = ({
  onExtractionComplete,
  onNavigateToMatrix,
  adminSheetUrl,
  onAdminSheetUrlChange,
  metadata,
  onOpenClassSetup,
  onUpdateMetadata,
  isTeacherSession,
  isOpenInstructions,
  onCloseInstructions,
  onOpenAuthModal,
  activeSchool,
  hasPaidSubscription = false,
  onOpenPaymentModal,
}) => {
  const [activeInputTab, setActiveInputTab] = useState<string>("upload");

  // Multi-page sheet support (Page 1, Page 2 for 50-100+ students)
  const [selectedImages, setSelectedImages] = useState<string[]>([]);
  const [textInput, setTextInput] = useState<string>("");
  const [isCapturingCamera, setIsCapturingCamera] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [extractedData, setExtractedData] = useState<ExtractionResponse | null>(null);
  const [pendingCrossCheckData, setPendingCrossCheckData] = useState<ExtractionResponse | null>(null);
  const [extractedJsonString, setExtractedJsonString] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<boolean>(false);
  const [stepStatus, setStepStatus] = useState<string>("");
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [showJsonDrawer, setShowJsonDrawer] = useState<boolean>(false);
  const [copiedJson, setCopiedJson] = useState<boolean>(false);

  // Split-hosting backend API connection state (Vercel Frontend + Render/Railway Backend)
  const [backendInputUrl, setBackendInputUrl] = useState<string>(() => getApiBaseUrl());
  const [backendTestStatus, setBackendTestStatus] = useState<string | null>(null);
  const [isTestingBackend, setIsTestingBackend] = useState<boolean>(false);

  // Instructions popup on entering scan sheet page (defaults to false so user is not blocked on entry)
  const [internalShowInstructions, setInternalShowInstructions] = useState<boolean>(false);
  const showInstructionModal =
    isOpenInstructions !== undefined ? isOpenInstructions : internalShowInstructions;
  const setShowInstructionModal = (val: boolean) => {
    setInternalShowInstructions(val);
    if (!val && onCloseInstructions) onCloseInstructions();
  };
  const handleCloseInstructions = () => {
    setShowInstructionModal(false);
  };

  // Local admin destination state (Toggle between Admin Link vs Admin Gmail)
  const [destType, setDestType] = useState<AdminDestinationType>(
    metadata?.adminDestinationType || "sheet_url"
  );
  const [adminEmailInput, setAdminEmailInput] = useState<string>(
    metadata?.adminEmail || ""
  );
  const [isDeliveryModalOpen, setIsDeliveryModalOpen] = useState<boolean>(false);
  const [showSnappingTips, setShowSnappingTips] = useState<boolean>(false);
  const [cameraNotice, setCameraNotice] = useState<string | null>(null);

  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [taskProgress, setTaskProgress] = useState<number>(0);
  const [serverPdfUrl, setServerPdfUrl] = useState<string | null>(null);

  // Full sheet image modal preview state
  const [previewImageIdx, setPreviewImageIdx] = useState<number | null>(null);
  const [imageZoom, setImageZoom] = useState<number>(1);
  const [imageRotation, setImageRotation] = useState<number>(0);

  const openImagePreview = (index: number) => {
    setPreviewImageIdx(index);
    setImageZoom(1);
    setImageRotation(0);
  };

  const closeImagePreview = () => {
    setPreviewImageIdx(null);
    setImageZoom(1);
    setImageRotation(0);
  };

  useEffect(() => {
    if (previewImageIdx === null) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeImagePreview();
      } else if (e.key === "ArrowRight" && selectedImages.length > 1) {
        setPreviewImageIdx((prev) =>
          prev !== null && prev < selectedImages.length - 1 ? prev + 1 : 0
        );
        setImageZoom(1);
      } else if (e.key === "ArrowLeft" && selectedImages.length > 1) {
        setPreviewImageIdx((prev) =>
          prev !== null && prev > 0 ? prev - 1 : selectedImages.length - 1
        );
        setImageZoom(1);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [previewImageIdx, selectedImages.length]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const appendFileInputRef = useRef<HTMLInputElement>(null);
  const cameraCaptureInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);

  // Handle destination toggle
  const handleToggleDestination = (type: AdminDestinationType) => {
    setDestType(type);
    if (onUpdateMetadata) {
      onUpdateMetadata((prev) => ({
        ...prev,
        adminDestinationType: type,
      }));
    }
  };

  const handleAdminEmailChange = (email: string) => {
    setAdminEmailInput(email);
    if (onUpdateMetadata) {
      onUpdateMetadata((prev) => ({
        ...prev,
        adminEmail: email.trim(),
      }));
    }
  };

  // Preserve ultra-high resolution (3200px) with sharp 0.94 JPEG quality for fine digit handwriting recognition across all rows
  const resizeImageIfNeeded = (dataUrl: string, maxDimension = 3200, quality = 0.94): Promise<string> => {
    return new Promise((resolve) => {
      const img = createSafeImage();
      img.onload = () => {
        let { width, height } = img;
        if (width <= maxDimension && height <= maxDimension && dataUrl.startsWith("data:image/jpeg") && dataUrl.length < 1500000) {
          resolve(dataUrl);
          return;
        }
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  };

  const cancelExtraction = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    setIsLoading(false);
    setTaskProgress(0);
    setStepStatus("");
    setErrorMessage("Score extraction was cancelled. You can try again or load sample data.");
  };

  const handleConnectBackend = async () => {
    if (!backendInputUrl.trim()) {
      setBackendTestStatus("Please enter your Render or Railway backend URL.");
      return;
    }
    setIsTestingBackend(true);
    setBackendTestStatus("Testing connection to backend...");
    const result = await testBackendConnection(backendInputUrl.trim());
    setIsTestingBackend(false);

    if (result.ok) {
      setBackendUrl(backendInputUrl.trim());
      setBackendTestStatus(`Connected successfully! (Gemini API: ${result.hasApiKey ? "Ready" : "Configured"})`);
      setErrorMessage(null);
      // Automatically trigger score processing now that backend is verified!
      setTimeout(() => {
        processScoreSheet();
      }, 400);
    } else {
      setBackendTestStatus(`Connection error: ${result.statusText}`);
    }
  };

  const startCamera = async () => {
    setErrorMessage(null);
    setCameraNotice(null);

    if (typeof navigator === "undefined" || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraNotice("Live webcam preview is not available in this browser context. Use your device camera or upload a photo below.");
      cameraCaptureInputRef.current?.click();
      return;
    }

    try {
      setIsCapturingCamera(true);
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
        });
      } catch (constraintErr: any) {
        if (constraintErr?.name === "OverconstrainedError" || constraintErr?.name === "NotFoundError") {
          stream = await navigator.mediaDevices.getUserMedia({ video: true });
        } else {
          throw constraintErr;
        }
      }
      mediaStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err: any) {
      setIsCapturingCamera(false);
      const errName = String(err?.name || "");
      const errMsg = String(err?.message || "").toLowerCase();
      if (errName === "NotAllowedError" || errName === "PermissionDeniedError" || errMsg.includes("permission")) {
        setCameraNotice("Camera permission was blocked by your browser or preview window. Allow camera access in your browser settings, or tap \"Take Photo / Upload\" below.");
      } else if (errName === "NotFoundError" || errName === "DevicesNotFoundError") {
        setCameraNotice("No active camera device was detected. Tap \"Take Photo / Upload\" below to select a sheet photo.");
      } else {
        setCameraNotice("Could not start live camera preview. Tap \"Take Photo / Upload\" below to capture or upload a sheet photo.");
      }
    }
  };

  const stopCamera = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    setIsCapturingCamera(false);
  };

  const takeSnapshot = async () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement("canvas");
    const maxDim = 2400;
    let w = video.videoWidth || 1920;
    let h = video.videoHeight || 1080;
    if (w > maxDim || h > maxDim) {
      if (w > h) {
        h = Math.round((h * maxDim) / w);
        w = maxDim;
      } else {
        w = Math.round((w * maxDim) / h);
        h = maxDim;
      }
    }
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(video, 0, 0, w, h);
      const rawDataUrl = canvas.toDataURL("image/jpeg", 0.85);
      const compressed = await resizeImageIfNeeded(rawDataUrl);
      setSelectedImages((prev) => [...prev, compressed]);
      stopCamera();
    }
  };

  const handleFiles = async (files: FileList) => {
    const validImageFiles: File[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (file.type.startsWith("image/")) {
        validImageFiles.push(file);
      }
    }

    if (validImageFiles.length === 0) {
      setErrorMessage("Please select valid image files (PNG, JPG, JPEG, WEBP).");
      return;
    }

    setErrorMessage(null);
    const newImages: string[] = [];
    for (const file of validImageFiles) {
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(file);
      });
      const optimized = await resizeImageIfNeeded(dataUrl);
      newImages.push(optimized);
    }

    setSelectedImages((prev) => [...prev, ...newImages]);
  };

  const removeImageAt = (index: number) => {
    setSelectedImages((prev) => prev.filter((_, i) => i !== index));
  };

  const moveImage = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= selectedImages.length) return;
    setSelectedImages((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(fromIndex, 1);
      copy.splice(toIndex, 0, item);
      return copy;
    });
  };


  // Monitors asynchronous background worker task via real-time SSE stream with polling fallback
  const monitorBackgroundTask = (taskId: string, signal: AbortSignal): Promise<any> => {
    return new Promise((resolve, reject) => {
      let isSettled = false;
      let pollInterval: NodeJS.Timeout | null = null;
      let es: EventSource | null = null;

      const finishSuccess = (resData: any, pdfUrl?: string) => {
        if (isSettled) return;
        isSettled = true;
        cleanup();
        if (pdfUrl) setServerPdfUrl(pdfUrl);
        setTaskProgress(100);
        resolve(resData);
      };

      const finishError = (errText: string) => {
        if (isSettled) return;
        isSettled = true;
        cleanup();
        reject(new Error(errText));
      };

      const cleanup = () => {
        if (pollInterval) {
          clearInterval(pollInterval);
          pollInterval = null;
        }
        if (es) {
          es.close();
          es = null;
        }
        eventSourceRef.current = null;
      };

      signal.addEventListener("abort", () => {
        cleanup();
        reject(new DOMException("Aborted", "AbortError"));
      });

      // 1. Primary: Real-Time Server-Sent Events (SSE) stream for instant updates
      try {
        es = new EventSource(`/api/tasks/${taskId}/stream`);
        eventSourceRef.current = es;

        es.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data.message) setStepStatus(data.message);
            if (typeof data.progress === "number") setTaskProgress(data.progress);
            if (data.pdfUrl) setServerPdfUrl(data.pdfUrl);

            if (data.status === "completed") {
              finishSuccess(data.result, data.pdfUrl);
            } else if (data.status === "failed") {
              finishError(data.error || "Background processing failed.");
            }
          } catch {}
        };

        es.onerror = () => {
          // SSE dropped or proxy buffering; fallback polling will seamlessly continue
          if (es) {
            es.close();
            es = null;
          }
        };
      } catch {}

      let notFoundCount = 0;
      // 2. Resilient Polling Fallback (runs every 1500ms)
      pollInterval = setInterval(async () => {
        if (isSettled) return;
        try {
          const pollRes = await fetch(`/api/tasks/${taskId}`, { signal });
          if (pollRes.ok) {
            notFoundCount = 0;
            const task = await pollRes.json();
            if (task.message) setStepStatus(task.message);
            if (typeof task.progress === "number") setTaskProgress(task.progress);
            if (task.pdfUrl) setServerPdfUrl(task.pdfUrl);

            if (task.status === "completed") {
              finishSuccess(task.result, task.pdfUrl);
            } else if (task.status === "failed") {
              finishError(task.error || "Background processing failed.");
            }
          } else if (pollRes.status === 404) {
            notFoundCount++;
            if (notFoundCount >= 6) {
              finishError("Processing session expired or server refreshed. Please click 'Process Score Sheet' to retry.");
            }
          }
        } catch (err: any) {
          if (err.name === "AbortError") {
            cleanup();
            reject(err);
          }
        }
      }, 1500);
    });
  };

  // Process Score Sheet using decoupled background worker queue
  const processScoreSheet = async (overrideText?: string, overrideImages?: string[]) => {
    const activeText = overrideText !== undefined ? overrideText : textInput;
    const activeImages = overrideImages !== undefined ? overrideImages : selectedImages;

    if (!activeText.trim() && activeImages.length === 0) {
      setErrorMessage("Please snap/upload a score sheet photo or enter text records first.");
      return;
    }

    setIsLoading(true);
    setTaskProgress(5);
    setErrorMessage(null);
    setExtractedData(null);
    setExtractedJsonString(null);
    setServerPdfUrl(null);
    setStepStatus("Uploading file to cloud storage...");
    setElapsedSeconds(0);

    const timer = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);

    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    try {
      const payload: {
        images?: string[];
        text?: string;
        processorId?: string;
        className?: string;
        term?: string;
        academicYear?: string;
        schoolName?: string;
      } = {
        processorId: "8c658140170e8eea",
        className: metadata?.className,
        term: metadata?.term,
        academicYear: metadata?.academicYear,
        schoolName: metadata?.schoolName,
      };
      if (activeImages.length > 0) {
        payload.images = activeImages;
      }
      if (activeText.trim()) {
        payload.text = activeText.trim();
      }

      setStepStatus("Uploading file to cloud storage and enqueuing background worker...");

      // Fast upload request: server writes file to cloud storage immediately and enqueues worker task
      const response = await fetch("/api/upload-grade-sheet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: abortController.signal,
      });

      const contentType = response.headers.get("content-type") || "";
      if (contentType.includes("text/html")) {
        throw new Error(
          "Backend API not connected: The Vercel frontend received HTML instead of the backend API response. Please enter your Render backend URL in the connection box below to link them instantly."
        );
      }

      if (!response.ok) {
        let errMessage = `Upload server error: ${response.statusText}`;
        try {
          const errData = await response.json();
          errMessage = errData.error || errData.message || errMessage;
        } catch {}
        throw new Error(errMessage);
      }

      const uploadRes: any = await response.json();
      let extractedResult: any = null;

      if (uploadRes.taskId) {
        // Asynchronous Background Task Queue Flow
        const taskId = uploadRes.taskId;
        setActiveTaskId(taskId);
        setStepStatus(uploadRes.message || "File uploaded successfully, processing your data...");
        setTaskProgress(15);

        // Await worker completion via SSE or polling
        extractedResult = await monitorBackgroundTask(taskId, abortController.signal);
      } else {
        // Fallback synchronous response
        extractedResult = uploadRes.data || uploadRes;
      }

      // Extract students with multi-key normalization
      let studentList: any[] = [];
      if (Array.isArray(extractedResult?.students)) {
        studentList = extractedResult.students;
      } else if (Array.isArray(extractedResult?.records)) {
        studentList = extractedResult.records;
      } else if (Array.isArray(extractedResult?.studentList)) {
        studentList = extractedResult.studentList;
      }

      if (studentList.length === 0) {
        throw new Error(
          "Could not identify any student score rows. Please ensure the score sheet has student names and Test or Exam marks visible. Tip: You can also use the 'Paste Text Scores' tab to directly paste student names and marks!"
        );
      }

      // Collect all subjects across declared header and student score records
      const subjSet = new Set<string>();
      if (Array.isArray(extractedResult.subjects)) {
        extractedResult.subjects.forEach((s: any) => {
          if (s && typeof s === "string" && s.trim()) subjSet.add(s.trim());
        });
      }
      studentList.forEach((st: any) => {
        if (Array.isArray(st.subjectScores)) {
          st.subjectScores.forEach((sc: any) => {
            if (sc?.subject && typeof sc.subject === "string" && sc.subject.trim()) {
              subjSet.add(sc.subject.trim());
            }
          });
        }
      });
      const extractedSubjects = subjSet.size > 0 ? Array.from(subjSet) : ["General Assessment"];

      const result: ExtractionResponse = {
        className: extractedResult.className || metadata?.className || "Class Broadsheet",
        term: extractedResult.term || metadata?.term || "1st Term",
        academicYear: extractedResult.academicYear || metadata?.academicYear || "2025/2026",
        subjects: extractedSubjects,
        students: studentList,
      };

      setPendingCrossCheckData(result);
      setExtractedJsonString(JSON.stringify(result, null, 2));
      setStepStatus(
        `Extraction and background calculations successful! Please cross-check and edit the student records below.`
      );
    } catch (err: any) {
      if (err.name === "AbortError") {
        return;
      }
      console.error("Score extraction error:", err);

      // Resilient Client Recovery: If user provided text, parse offline immediately!
      if (activeText.trim()) {
        const clientParsed = parseTabularScores(activeText);
        if (clientParsed && clientParsed.students.length > 0) {
          setPendingCrossCheckData(clientParsed);
          setExtractedJsonString(JSON.stringify(clientParsed, null, 2));
          setStepStatus(`Success! Extracted ${clientParsed.students.length} students via instant local parser. Please cross-check below.`);
          return;
        }
      }

      let cleanDisplayMsg = err.message || "Failed to extract scores. Please check your image clarity or try pasting text.";
      if (typeof cleanDisplayMsg === "string" && cleanDisplayMsg.startsWith("ApiError:")) {
        cleanDisplayMsg = cleanDisplayMsg.replace(/^ApiError:\s*/i, "").trim();
        try {
          const p = JSON.parse(cleanDisplayMsg);
          cleanDisplayMsg = p?.error?.message || p?.message || cleanDisplayMsg;
        } catch {}
      }
      if (cleanDisplayMsg.includes("503") || cleanDisplayMsg.includes("high demand") || cleanDisplayMsg.includes("UNAVAILABLE")) {
        cleanDisplayMsg = "The AI service experienced a momentary high-demand spike. Please tap 'Process Score Sheet' again (the automatic retry ladder will process it), or use the 'Paste Text Scores' tab.";
      }
      setErrorMessage(cleanDisplayMsg);
    } finally {
      clearInterval(timer);
      setIsLoading(false);
      abortControllerRef.current = null;
    }
  };

  const handleCompleteCrossCheck = (finalData: ExtractionResponse) => {
    setExtractedData(finalData);
    setExtractedJsonString(JSON.stringify(finalData, null, 2));
    onExtractionComplete(finalData);
    setPendingCrossCheckData(null);
    setStepStatus(`Cross-check completed successfully! All ${finalData.students.length} students verified and saved.`);
  };

  // Instant Zero-Latency Offline Parser (Sub-5ms, 0 Quota, 1 to 200+ students)
  const handleInstantOfflineParse = () => {
    if (!textInput.trim()) {
      setErrorMessage("Please paste student score records or load a sample template first.");
      return;
    }
    setErrorMessage(null);
    const parsed = parseTabularScores(textInput);
    if (parsed && parsed.students.length > 0) {
      setPendingCrossCheckData(parsed);
      setExtractedJsonString(JSON.stringify(parsed, null, 2));
      setStepStatus(`Instant Offline Success! Extracted ${parsed.students.length} students. Please cross-check below.`);
    } else {
      // Fallback to server AI if unstructured
      processScoreSheet(textInput, []);
    }
  };

  const loadCsvTemplate = (count: number) => {
    const csv = generateCsvBroadsheet(count);
    setTextInput(csv);
    setSelectedImages([]);
    setActiveInputTab("text");
  };

  // Sample Loaders
  const loadSampleHandwrittenRecord = () => {
    setTextInput(SAMPLE_RAW_SHEET_TEXT);
    setSelectedImages([]);
    setActiveInputTab("text");
    processScoreSheet(SAMPLE_RAW_SHEET_TEXT, []);
  };

  const loadBroadsheetRecord = () => {
    setIsLoading(true);
    setErrorMessage(null);
    setStepStatus("Loading 30-student Broadsheet Gradebook...");
    setTimeout(() => {
      setPendingCrossCheckData(BROADSHEET_30_STUDENTS_JSON);
      setExtractedJsonString(JSON.stringify(BROADSHEET_30_STUDENTS_JSON, null, 2));
      setIsLoading(false);
      setStepStatus("Broadsheet loaded successfully! Please cross-check the 30 students below.");
    }, 250);
  };

  const load50StudentBroadsheetRecord = () => {
    setIsLoading(true);
    setErrorMessage(null);
    setStepStatus("Loading 50-student Broadsheet Gradebook...");
    setTimeout(() => {
      setPendingCrossCheckData(BROADSHEET_50_STUDENTS_JSON);
      setExtractedJsonString(JSON.stringify(BROADSHEET_50_STUDENTS_JSON, null, 2));
      setIsLoading(false);
      setStepStatus("Broadsheet loaded successfully! Please cross-check the 50 students below.");
    }, 250);
  };

  const load100StudentBroadsheetRecord = () => {
    setIsLoading(true);
    setErrorMessage(null);
    setStepStatus("Loading 100-student Full Broadsheet...");
    setTimeout(() => {
      setPendingCrossCheckData(BROADSHEET_100_STUDENTS_JSON);
      setExtractedJsonString(JSON.stringify(BROADSHEET_100_STUDENTS_JSON, null, 2));
      setIsLoading(false);
      setStepStatus("Grand Broadsheet loaded successfully! Please cross-check the 100 students below.");
    }, 250);
  };

  const load200StudentBroadsheetRecord = () => {
    setIsLoading(true);
    setErrorMessage(null);
    setStepStatus("Loading 200-student Mega Broadsheet...");
    setTimeout(() => {
      setPendingCrossCheckData(BROADSHEET_200_STUDENTS_JSON);
      setExtractedJsonString(JSON.stringify(BROADSHEET_200_STUDENTS_JSON, null, 2));
      setIsLoading(false);
      setStepStatus("Mega Broadsheet loaded successfully! Please cross-check the 200 students below.");
    }, 250);
  };

  const handleCopyJson = () => {
    if (extractedJsonString) {
      navigator.clipboard.writeText(extractedJsonString);
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2000);
    }
  };

  const extractedSheetId = extractSpreadsheetId(adminSheetUrl || "");

  const hasDeliveryConfigured = Boolean(
    extractedSheetId || (destType === "admin_email" && adminEmailInput.includes("@"))
  );

  return (
    <div className="w-full space-y-4 sm:space-y-5">
      {/* 1. Compact Unified Workspace Header & Grouped Actions */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#111827] border border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 shadow-xl dynamic-card">
        <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
            <Sparkles className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="responsive-title-group">
              <h2 className="text-base sm:text-lg font-bold text-[#F8FAFC] tracking-tight font-display">
                Scan Score Sheet
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/15 text-blue-300 border border-blue-500/30 whitespace-nowrap select-none">
                {metadata?.className || "Class"}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-800 text-slate-300 border border-white/[0.08] whitespace-nowrap select-none">
                {metadata?.term || "1st Term"}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5 truncate">
              {isTeacherSession ? (
                <>
                  Connected to <strong className="text-slate-200">{metadata?.schoolName || "School"}</strong> Broadsheet
                </>
              ) : activeSchool?.accountType === "individual" ? (
                <>
                  {activeSchool.teacherName || metadata?.teacherName} &bull;{" "}
                  <strong className="text-slate-200">{metadata?.schoolName || activeSchool.schoolName}</strong>
                </>
              ) : (
                "Upload photos, paste score text, or load a sample dataset."
              )}
            </p>
          </div>
        </div>

        {/* Grouped Utility Controls (Delivery, Sheet Guide, Class Setup) */}
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {!isTeacherSession ? (
            <button
              type="button"
              onClick={() => setIsDeliveryModalOpen(true)}
              className="btn-secondary-outline min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 cursor-pointer shrink-0"
              title="Configure Scores Delivery Destination (Google Sheet Link or Admin Gmail)"
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  hasDeliveryConfigured ? "bg-emerald-400" : "bg-amber-400"
                }`}
              />
              <Send className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span>
                {extractedSheetId
                  ? "Sheet Linked"
                  : destType === "admin_email" && adminEmailInput.includes("@")
                  ? "Gmail Set"
                  : "Delivery Setup"}
              </span>
            </button>
          ) : (
            <span className="px-2.5 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-medium text-emerald-300 inline-flex items-center gap-1.5 select-none">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Broadsheet Linked</span>
            </span>
          )}

          <button
            type="button"
            onClick={() => setShowInstructionModal(true)}
            className="btn-secondary-outline min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 cursor-pointer shrink-0"
            title="View standard grade sheet instructions and sample photo"
          >
            <FileCheck2 className="w-3.5 h-3.5 text-blue-400 shrink-0" />
            <span>Sheet Guide</span>
          </button>

          {!isTeacherSession && onOpenClassSetup && (
            <button
              type="button"
              onClick={onOpenClassSetup}
              className="btn-secondary-outline min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 cursor-pointer shrink-0"
              title="Open Class & School Setup"
            >
              <Settings className="w-3.5 h-3.5 text-slate-300 shrink-0" />
              <span>Class Setup</span>
            </button>
          )}
        </div>
      </div>

      <div className="space-y-4 sm:space-y-5">
        {/* Clean Input Method Switcher */}
        <div className="overflow-x-auto no-scrollbar flex items-center gap-1 p-1 bg-[#111827] rounded-xl border border-white/[0.08] w-full sm:max-w-lg">
          <button
            type="button"
            onClick={() => setActiveInputTab("upload")}
            className={`flex-1 min-w-fit py-2 px-1.5 sm:px-3.5 rounded-lg text-[11px] sm:text-xs font-medium flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              activeInputTab === "upload"
                ? "bg-[#2563EB] text-white font-semibold shadow-sm"
                : "text-slate-400 hover:text-white hover:bg-slate-800/60"
            }`}
          >
            <Camera className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 ${activeInputTab === "upload" ? "text-white" : "text-slate-400"}`} />
            <span>Camera &amp; Upload</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveInputTab("text")}
            className={`flex-1 min-w-fit py-2 px-1.5 sm:px-3.5 rounded-lg text-[11px] sm:text-xs font-medium flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              activeInputTab === "text"
                ? "bg-[#2563EB] text-white font-semibold shadow-sm"
                : "text-slate-400 hover:text-white hover:bg-slate-800/60"
            }`}
          >
            <FileText className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 ${activeInputTab === "text" ? "text-white" : "text-slate-400"}`} />
            <span>Paste Text</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveInputTab("samples")}
            className={`flex-1 min-w-fit py-2 px-1.5 sm:px-3.5 rounded-lg text-[11px] sm:text-xs font-medium flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              activeInputTab === "samples"
                ? "bg-[#2563EB] text-white font-semibold shadow-sm"
                : "text-slate-400 hover:text-white hover:bg-slate-800/60"
            }`}
          >
            <TableProperties className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 ${activeInputTab === "samples" ? "text-white" : "text-slate-400"}`} />
            <span>Sample Datasets</span>
          </button>
        </div>

        {/* TAB 1: Photo & Camera Upload Panel */}
        {activeInputTab === "upload" && (
          <div className="bg-[#111827] border border-white/[0.08] rounded-2xl p-4 sm:p-6 space-y-4 sm:space-y-5 shadow-xl animate-in fade-in duration-150 dynamic-card">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-[#F8FAFC] font-display">
                  Upload or Snap Score Sheets
                </h3>
                <button
                  type="button"
                  onClick={() => setShowSnappingTips((prev) => !prev)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0B0F19] border border-slate-700 hover:border-slate-500 text-[11px] font-medium text-slate-300 hover:text-white transition-colors cursor-pointer"
                  aria-expanded={showSnappingTips}
                >
                  <HelpCircle className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                  <span>{showSnappingTips ? "Hide Tips" : "Multi-Section Tips"}</span>
                </button>
              </div>

              {!isCapturingCamera ? (
                <button
                  onClick={startCamera}
                  type="button"
                  className="btn-secondary-outline self-start sm:self-auto min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2 cursor-pointer shrink-0"
                >
                  <Camera className="w-4 h-4 text-blue-400" />
                  <span>Open Camera</span>
                </button>
              ) : (
                <button
                  onClick={stopCamera}
                  type="button"
                  className="self-start sm:self-auto min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium bg-rose-950/70 hover:bg-rose-900 text-rose-200 border border-rose-500/30 shrink-0 cursor-pointer"
                >
                  Close Camera
                </button>
              )}
            </div>

            {showSnappingTips && (
              <div className="p-3.5 rounded-xl bg-[#0B0F19] border border-white/[0.08] space-y-2.5 animate-in fade-in duration-150">
                <p className="text-xs text-slate-300 leading-relaxed">
                  <strong className="text-blue-300">Multi-Section Broadsheet Snapping:</strong> Snap sequential sections left to right across wide sheets (<strong className="text-white">Section 1:</strong> S/N + Names + first subjects; <strong className="text-white">Sections 2+:</strong> next subject columns). All sections automatically stitch row-by-row.
                </p>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-800 border border-white/[0.08] text-[11px] font-medium text-slate-200 select-none">
                    Document AI Form Parser
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-medium text-emerald-300 select-none">
                    <Sparkles className="w-3 h-3 text-emerald-400" />
                    OpenCV Auto-Deskew &amp; Shadow Clean
                  </span>
                </div>
              </div>
            )}

            {/* Hidden Native Device Camera Fallback Input */}
            <input
              type="file"
              ref={cameraCaptureInputRef}
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  setCameraNotice(null);
                  handleFiles(e.target.files);
                  e.target.value = "";
                }
              }}
            />

            {cameraNotice && (
              <div className="p-3.5 rounded-xl bg-[#0B0F19] border border-amber-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in duration-150">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-slate-200 leading-relaxed">{cameraNotice}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => cameraCaptureInputRef.current?.click()}
                    className="btn-primary-blue px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5 text-white" />
                    <span>Take Photo / Upload</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCameraNotice(null)}
                    className="btn-secondary-outline p-1.5 rounded-lg"
                    aria-label="Dismiss camera notice"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Live Camera Viewfinder */}
            {isCapturingCamera && (
              <div className="relative rounded-2xl overflow-hidden border-2 border-blue-500 bg-black">
                <video ref={videoRef} autoPlay playsInline className="w-full max-h-[300px] object-cover" />
                <div className="absolute inset-x-0 bottom-3 flex justify-center">
                  <button
                    onClick={takeSnapshot}
                    type="button"
                    className="btn-primary-blue px-5 py-2.5 rounded-xl font-semibold text-xs shadow-xl flex items-center gap-2 cursor-pointer"
                  >
                    <Camera className="w-4 h-4 text-white" />
                    <span>Take Snapshot</span>
                  </button>
                </div>
              </div>
            )}

            {/* Drag & Drop Upload Zone */}
            {!isCapturingCamera && selectedImages.length === 0 && (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                    handleFiles(e.dataTransfer.files);
                  }
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-2xl p-6 sm:p-10 text-center transition-all cursor-pointer flex flex-col items-center justify-center space-y-3 ${
                  dragOver
                    ? "border-blue-500 bg-blue-500/10"
                    : "border-slate-700 hover:border-blue-500/60 bg-[#0B0F19]"
                }`}
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      handleFiles(e.target.files);
                    }
                  }}
                />
                <div className="w-12 h-12 rounded-2xl bg-[#111827] border border-slate-700 flex items-center justify-center text-blue-400">
                  <Upload className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-sm sm:text-base font-semibold text-white">
                    Click to browse or drag &amp; drop ledger sheets
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Supports high-resolution PNG, JPG, WEBP. You can select multiple photos for wide continuous broadsheets.
                  </p>
                </div>
              </div>
            )}

            {/* Selected Images List */}
            {selectedImages.length > 0 && !isCapturingCamera && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-300 tabular-nums">
                    {selectedImages.length} {selectedImages.length === 1 ? "Sheet Attached" : "Continuous Sections Attached"}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => appendFileInputRef.current?.click()}
                      className="btn-secondary-outline px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Section</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedImages([])}
                      className="text-xs font-medium text-rose-400 hover:underline cursor-pointer px-1.5 py-1"
                    >
                      Clear all
                    </button>
                  </div>
                </div>

                <input
                  type="file"
                  ref={appendFileInputRef}
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      handleFiles(e.target.files);
                    }
                  }}
                />

                <div className="flex items-center justify-between text-[11px] text-blue-300 font-medium px-1">
                  <span className="flex items-center gap-1.5">
                    <ZoomIn className="w-3.5 h-3.5 text-blue-400" />
                    <span>Click or tap any image below to view full-screen image &amp; zoom</span>
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {selectedImages.map((img, idx) => (
                    <div
                      key={idx}
                      onClick={() => openImagePreview(idx)}
                      className="relative rounded-xl overflow-hidden border border-slate-700 hover:border-blue-500 group bg-black/40 aspect-[4/3] cursor-pointer transition-all shadow-md hover:shadow-blue-500/10 active:scale-[0.98]"
                      title="Click to view full image"
                    >
                      <img
                        src={img}
                        alt={`Section ${idx + 1}`}
                        className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                      />

                      {/* Click overlay hint */}
                      <div className="absolute inset-0 bg-black/20 group-hover:bg-black/45 transition-colors flex flex-col items-center justify-center p-2 text-center">
                        <span className="opacity-95 sm:opacity-0 sm:group-hover:opacity-100 bg-black/85 text-blue-300 border border-blue-500/40 text-[10px] sm:text-xs font-semibold px-2.5 py-1 rounded-lg flex items-center gap-1 shadow-lg transition-opacity duration-150">
                          <ZoomIn className="w-3.5 h-3.5 text-blue-400" />
                          <span>View Full Image</span>
                        </span>
                      </div>

                      <div className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full text-[10px] font-mono-code font-semibold bg-black/85 text-white border border-white/20 pointer-events-none z-10 select-none tabular-nums">
                        Part {idx + 1}
                      </div>

                      <div className="absolute top-1.5 right-1.5 flex items-center gap-1 z-10">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeImageAt(idx);
                          }}
                          className="bg-black/80 hover:bg-rose-900 text-rose-300 p-1.5 rounded-md transition-colors cursor-pointer border border-rose-500/30 shadow"
                          title="Remove section"
                          aria-label={`Remove section ${idx + 1}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {selectedImages.length > 1 && (
                        <div
                          className="absolute inset-x-0 bottom-0 p-1.5 bg-black/85 flex items-center justify-between text-[10px] text-slate-300 z-10"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={(e) => {
                              e.stopPropagation();
                              moveImage(idx, idx - 1);
                            }}
                            className="hover:text-white disabled:opacity-30 disabled:hover:text-slate-300 flex items-center cursor-pointer"
                          >
                            <ChevronLeft className="w-3 h-3" />
                            <span>Left</span>
                          </button>
                          <span className="tabular-nums">Seq {idx + 1}</span>
                          <button
                            type="button"
                            disabled={idx === selectedImages.length - 1}
                            onClick={(e) => {
                              e.stopPropagation();
                              moveImage(idx, idx + 1);
                            }}
                            className="hover:text-white disabled:opacity-30 disabled:hover:text-slate-300 flex items-center cursor-pointer"
                          >
                            <span>Right</span>
                            <ChevronRight className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Execute Extraction Button */}
            <div className="pt-3 flex items-center justify-between flex-wrap gap-2 border-t border-white/[0.08]">
              <span className="text-xs text-slate-400 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span>Vision Roster Engine</span>
              </span>

              <button
                type="button"
                onClick={() => processScoreSheet()}
                disabled={isLoading || selectedImages.length === 0}
                className={`px-5 py-2.5 rounded-xl font-semibold text-xs sm:text-sm tracking-wide transition-all flex items-center gap-2 ${
                  isLoading || selectedImages.length === 0
                    ? "bg-slate-800/70 text-slate-500 border border-slate-700 cursor-not-allowed"
                    : "btn-primary-blue text-white cursor-pointer active:scale-[0.98]"
                }`}
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>Stitching &amp; Processing Sections...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-white" />
                    <span>
                      {selectedImages.length > 1
                        ? `Stitch & Process Continuous Broadsheet (${selectedImages.length} Sections)`
                        : "Process Score Sheet"}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: Text / Handwritten Ledger Notes */}
        {activeInputTab === "text" && (
          <div className="bg-[#111827] border border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-4 dynamic-card">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h3 className="text-sm sm:text-base font-bold text-[#F8FAFC] font-display">
                  Paste Raw Score Text, CSV, or Ledger Notes
                </h3>
                <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                  Paste rows with student names, test marks (out of 40), and exam marks (out of 60). Handles 100 - 200+ students in milliseconds.
                </p>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={loadSampleHandwrittenRecord}
                  disabled={isLoading}
                  className="btn-secondary-outline px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-blue-400" />
                  <span>8 Students</span>
                </button>
                <button
                  type="button"
                  onClick={() => loadCsvTemplate(100)}
                  disabled={isLoading}
                  className="btn-secondary-outline px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Users className="w-3.5 h-3.5 text-emerald-400" />
                  <span>100 CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => loadCsvTemplate(200)}
                  disabled={isLoading}
                  className="btn-secondary-outline px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Users className="w-3.5 h-3.5 text-blue-400" />
                  <span>200 CSV</span>
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="raw-score-textarea" className="block text-xs font-medium text-slate-300">
                Score Sheet Text or CSV Data
              </label>
              <textarea
                id="raw-score-textarea"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="e.g.&#10;STUDENT NAME | MATHEMATICS (T/E) | ENGLISH (T/E) | CIVIC EDU (T/E)&#10;1. Jane Adebayo | 38 / 55 | 34 / 52 | 36 / 53&#10;2. Emeka Okon | 35 / 50 | 36 / 54 | 35 / 51&#10;3. Favour Anthony | 40 / 58 | 36 / 50 | 38 / 56... (supports 100 to 200+ students)"
                rows={8}
                className="w-full rounded-xl bg-[#0B0F19] border border-slate-700 text-xs font-mono-code text-slate-200 p-3.5 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25 transition-all resize-none placeholder:text-slate-500"
              />
            </div>

            <div className="flex items-center justify-between flex-wrap gap-2 pt-3 border-t border-white/[0.08]">
              <span className="text-xs text-slate-400 flex items-center gap-1.5 font-mono-code tabular-nums">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>
                  {textInput.trim()
                    ? `${textInput.split("\n").filter((l) => l.trim().length > 0).length} lines ready`
                    : "Zero-Quota Offline Engine Ready"}
                </span>
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleInstantOfflineParse}
                  disabled={isLoading || !textInput.trim()}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 ${
                    isLoading || !textInput.trim()
                      ? "bg-slate-800/70 text-slate-500 border border-slate-700 cursor-not-allowed"
                      : "btn-secondary-outline cursor-pointer"
                  }`}
                  title="Instant offline extraction (sub-5ms, 0 quota, immune to 503 traffic surges)"
                >
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Instant Parse (&lt;5ms)</span>
                </button>

                <button
                  type="button"
                  onClick={() => processScoreSheet(textInput, [])}
                  disabled={isLoading || !textInput.trim()}
                  className={`px-5 py-2.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 ${
                    isLoading || !textInput.trim()
                      ? "bg-slate-800/70 text-slate-500 border border-slate-700 cursor-not-allowed"
                      : "btn-primary-blue text-white cursor-pointer active:scale-[0.98]"
                  }`}
                >
                  {isLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                  ) : (
                    <Check className="w-3.5 h-3.5 text-white" />
                  )}
                  <span>Process Score Sheets</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: Ready-Made Class Datasets (30, 50, 100, 200 Students) */}
        {activeInputTab === "samples" && (
          <div className="bg-[#111827] border border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-4 animate-in fade-in duration-150">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-[#F8FAFC] font-display">
                Instant Class Test Datasets (Up to 200 Students)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Load full complete Nigerian classroom datasets with all scores, subjects, and positions in 1 click. Zero latency.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 pt-1">
              {/* 30 Students */}
              <div className="p-5 rounded-2xl bg-[#0B0F19] border border-white/[0.08] hover:border-slate-700 transition-colors flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 select-none">
                      Standard
                    </span>
                    <span className="text-xs font-mono-code text-slate-400 tabular-nums">30 Students</span>
                  </div>
                  <h4 className="text-xs sm:text-sm font-bold text-[#F8FAFC] font-display">
                    30-Student Class Gradebook
                  </h4>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Standard class set for fast testing, validation, and report card verification.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={loadBroadsheetRecord}
                  disabled={isLoading}
                  className="btn-secondary-outline w-full py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <TableProperties className="w-3.5 h-3.5 text-blue-400" />
                  <span>Load 30 Students</span>
                </button>
              </div>

              {/* 50 Students */}
              <div className="p-5 rounded-2xl bg-[#0B0F19] border border-white/[0.08] hover:border-slate-700 transition-colors flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/15 text-blue-300 border border-blue-500/30 select-none">
                      Full Arm
                    </span>
                    <span className="text-xs font-mono-code text-slate-400 tabular-nums">50 Students</span>
                  </div>
                  <h4 className="text-xs sm:text-sm font-bold text-[#F8FAFC] font-display">
                    50-Student Broadsheet
                  </h4>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Senior Science &amp; Arts cohort across 10 core secondary subjects.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={load50StudentBroadsheetRecord}
                  disabled={isLoading}
                  className="btn-secondary-outline w-full py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5 text-blue-400" />
                  <span>Load 50 Students</span>
                </button>
              </div>

              {/* 100 Students */}
              <div className="p-5 rounded-2xl bg-[#0B0F19] border border-white/[0.08] hover:border-slate-700 transition-colors flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/15 text-sky-300 border border-sky-500/30 select-none">
                      Large Cohort
                    </span>
                    <span className="text-xs font-mono-code text-slate-400 tabular-nums">100 Students</span>
                  </div>
                  <h4 className="text-xs sm:text-sm font-bold text-[#F8FAFC] font-display">
                    100-Student Grand Broadsheet
                  </h4>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Full grade session with 100 students, rank computation &amp; high-volume matrix.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={load100StudentBroadsheetRecord}
                  disabled={isLoading}
                  className="btn-secondary-outline w-full py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5 text-blue-400" />
                  <span>Load 100 Students</span>
                </button>
              </div>

              {/* 200 Students */}
              <div className="p-5 rounded-2xl bg-[#0B0F19] border border-white/[0.08] hover:border-slate-700 transition-colors flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-500/15 text-slate-300 border border-slate-600/50 select-none">
                      Grand Scale
                    </span>
                    <span className="text-xs font-mono-code text-slate-400 tabular-nums">200 Students</span>
                  </div>
                  <h4 className="text-xs sm:text-sm font-bold text-[#F8FAFC] font-display">
                    200-Student Mega Cohort
                  </h4>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Stress-tested 200 students broadsheet with instant matrix mapping &amp; 100% reliability.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={load200StudentBroadsheetRecord}
                  disabled={isLoading}
                  className="btn-secondary-outline w-full py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5 text-blue-400" />
                  <span>Load 200 Students</span>
                </button>
              </div>
            </div>
          </div>
        )}

      {/* 4. Active Background Worker Task Progress Bar */}
      {isLoading && (
        <div className="p-5 rounded-2xl bg-[#111827] border border-blue-500/50 flex flex-col gap-3.5 shadow-xl animate-in fade-in duration-150">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-400 animate-ping" />
              <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/15 text-blue-300 border border-blue-500/30 select-none">
                Async Background Worker Active
              </span>
              {activeTaskId && (
                <span className="text-[11px] font-mono-code text-slate-400">
                  ID: {activeTaskId}
                </span>
              )}
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs font-mono-code font-bold text-blue-300 tabular-nums">
                {taskProgress}%
              </span>
              <button
                type="button"
                onClick={cancelExtraction}
                className="px-2.5 py-1 rounded-lg text-xs font-mono-code bg-rose-950/60 hover:bg-rose-900 text-rose-300 border border-rose-800/80 transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>

          {/* Animated Progress Bar */}
          <div className="w-full bg-[#0B0F19] rounded-full h-2.5 overflow-hidden border border-slate-700">
            <div
              className="bg-gradient-to-r from-[#2563EB] via-blue-400 to-[#10B981] h-2.5 rounded-full transition-all duration-300"
              style={{ width: `${Math.max(5, taskProgress)}%` }}
            />
          </div>

          <div className="flex items-center justify-between flex-wrap text-xs gap-2">
            <div className="flex items-center gap-2 text-white font-medium">
              <Loader2 className="w-4 h-4 text-blue-400 animate-spin shrink-0" />
              <span>{stepStatus || "File uploaded successfully, processing your data..."}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="text-[11px] text-slate-400 font-mono-code tabular-nums">
                Elapsed: {elapsedSeconds}s · Fast Worker
              </span>
              <button
                type="button"
                onClick={() => {
                  if (abortControllerRef.current) abortControllerRef.current.abort();
                  setIsLoading(false);
                  setStepStatus("");
                  setErrorMessage("Extraction canceled. You can re-upload or use 'Paste Text Scores' for instant zero-wait processing.");
                }}
                className="px-2 py-0.5 text-[10px] text-rose-300 hover:text-white bg-rose-950/60 hover:bg-rose-900 border border-rose-700/50 rounded transition-colors font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}


      {/* 5. Error Alert with Notice & Instructions When a Problem is Encountered */}
      {errorMessage && (
        <div className="p-5 sm:p-6 rounded-2xl bg-[#111827] border border-rose-500/40 flex flex-col gap-4 shadow-xl animate-in fade-in duration-200 text-xs text-slate-200">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0 mt-0.5">
              <AlertCircle className="w-5 h-5 text-rose-400" />
            </div>
            <div className="space-y-3 flex-1 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm sm:text-base font-bold text-white tracking-tight flex items-center gap-2">
                  <span>Score Extraction Notice &amp; Instructions</span>
                </h4>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/15 text-blue-300 border border-blue-500/30 select-none">
                  Reliable OCR
                </span>
              </div>

              {/* Clear notice with actual error details */}
              <div className="p-4 rounded-xl bg-[#0B0F19] border border-slate-700/80 text-slate-200 leading-relaxed text-xs sm:text-sm space-y-2">
                <div className="text-rose-300 font-semibold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
                <p className="text-slate-300 text-xs">
                  Tap <strong>'Process Score Sheets (Tap Extract Again)'</strong> to retry, or switch to the <strong>'Paste Text'</strong> tab for instant offline extraction of up to 200+ students.
                </p>
              </div>

              {/* Direct Backend Connection Panel for Vercel + Render split hosting */}
              {(errorMessage.includes("not reachable") ||
                errorMessage.includes("Upload server error") ||
                errorMessage.includes("backend") ||
                errorMessage.includes("Failed to fetch") ||
                errorMessage.includes("network") ||
                (typeof window !== "undefined" && window.location.hostname.includes("vercel.app"))) && (
                <div className="p-4 rounded-xl bg-[#0B0F19] border border-blue-500/35 space-y-3 text-slate-100">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-bold text-blue-300 text-xs sm:text-sm flex items-center gap-1.5">
                      <LinkIcon className="w-4 h-4 text-blue-400 shrink-0" />
                      <span>Connect Render / Railway Backend URL</span>
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 select-none">
                      {getApiBaseUrl() ? "Configured" : "Action Needed on Vercel"}
                    </span>
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-300 leading-relaxed">
                    When your frontend is on <strong>Vercel</strong> and backend is on <strong>Render/Railway</strong>, enter your backend URL below to connect them immediately:
                  </p>
                  <div className="space-y-1.5 pt-1">
                    <label htmlFor="backend-url-input" className="block text-xs font-medium text-slate-300">
                      Backend API URL
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        id="backend-url-input"
                        type="url"
                        value={backendInputUrl}
                        onChange={(e) => setBackendInputUrl(e.target.value)}
                        placeholder="https://teachers-pride.onrender.com"
                        className="flex-1 h-11 px-3.5 rounded-lg bg-[#111827] border border-slate-700 text-slate-100 text-xs font-mono-code focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25 placeholder:text-slate-500"
                      />
                      <button
                        type="button"
                        onClick={handleConnectBackend}
                        disabled={isTestingBackend}
                        className="btn-secondary-outline h-11 px-4 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        {isTestingBackend ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400" />
                            <span>Testing &amp; Connecting...</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Save &amp; Connect Backend</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                  {backendTestStatus && (
                    <div className={`p-2.5 rounded-lg text-xs font-semibold ${backendTestStatus.includes("successfully") ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30" : "bg-rose-500/15 text-rose-300 border border-rose-500/30"}`}>
                      {backendTestStatus}
                    </div>
                  )}
                  <p className="text-[11px] text-slate-400 leading-normal">
                    Tip for Vercel: If you already added <code className="text-blue-300 bg-[#111827] px-1.5 py-0.5 rounded border border-slate-700 font-mono-code">VITE_API_URL</code> in Vercel project settings, go to <strong>Vercel &rarr; Deployments &rarr; click '...' &rarr; Redeploy</strong> (with 'Clear Build Cache' checked) so Vite bakes it into your production bundle. Or simply click <strong>'Save &amp; Connect Backend'</strong> above to connect instantly.
                  </p>
                </div>
              )}

              {/* Direct 1-Click Retry Button */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => processScoreSheet()}
                  disabled={isLoading}
                  className="w-full sm:w-auto px-6 py-2.5 rounded-xl font-semibold text-xs sm:text-sm btn-primary-blue text-white active:scale-[0.98] flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className="w-4 h-4 text-white" />
                  <span>Process Score Sheets (Tap Extract Again)</span>
                </button>
              </div>

              {/* Format Requirements for 100% Accurate Extraction */}
              <div className="space-y-1.5 pt-1">
                <span className="font-semibold text-slate-200 text-xs sm:text-sm block">
                  Format Requirements for 100% Accurate Extraction:
                </span>
                <ul className="list-disc list-inside space-y-1.5 text-slate-300 pl-1 text-[11px] sm:text-xs">
                  <li>Student names should all be written in <strong className="text-white bg-[#0B0F19] px-1.5 py-0.5 rounded border border-slate-700">CAPITAL LETTERS</strong>.</li>
                  <li>Every letter and number must be clearly and legibly written.</li>
                  <li>Leave <strong className="text-white bg-[#0B0F19] px-1.5 py-0.5 rounded border border-slate-700">Column 100 (Total) empty</strong> — the system calculates everything automatically.</li>
                  <li>Cross-check and edit names/numbers directly in the Sheet Matrix if needed.</li>
                </ul>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-3 border-t border-white/[0.08] flex-wrap">
            <button
              type="button"
              onClick={() => setActiveInputTab("text")}
              className="btn-secondary-outline px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-blue-400" />
              <span>Switch to 'Paste Text' Tab</span>
            </button>
            <button
              type="button"
              onClick={() => setShowInstructionModal(true)}
              className="btn-secondary-outline px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <FileCheck2 className="w-3.5 h-3.5 text-blue-400" />
              <span>View Sheet Format Guide &amp; Sample</span>
            </button>
            <button
              type="button"
              onClick={load50StudentBroadsheetRecord}
              className="btn-secondary-outline px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Test with 50-Student Dataset
            </button>
          </div>
        </div>
      )}

      {/* 5.5. Teacher Cross-Check & Edit Panel (Batches of 3 students) */}
      {pendingCrossCheckData && (
        <div className="mb-6">
          <ScoreCrossCheckPanel
            key={`${pendingCrossCheckData.students?.length || 0}_${(pendingCrossCheckData.subjects || []).join('_')}_${pendingCrossCheckData.students?.[0]?.name || ''}`}
            extractedData={pendingCrossCheckData}
            onCompleteCrossCheck={handleCompleteCrossCheck}
            sheetImages={selectedImages}
            onViewImage={openImagePreview}
          />
        </div>
      )}

      {/* 6. Extracted Data Verified Summary Card & Collapsible Clean JSON */}
      {extractedData && (
        <div className="bg-[#111827] border border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-[#F8FAFC] tabular-nums">
                  Scores Extracted Successfully: {extractedData.students.length} Students
                </h3>
                <p className="text-xs text-emerald-300 mt-0.5 tabular-nums">
                  Extracted {extractedData.students.length} students across {extractedData.subjects.length} subjects:{" "}
                  <span className="text-slate-300 font-mono-code">{extractedData.subjects.join(", ")}</span>
                </p>
              </div>
            </div>

            {!(
              hasPaidSubscription ||
              (metadata && isPaymentCompleted(metadata.schoolId, metadata.className, metadata.term)) ||
              isPaymentCompleted()
            ) ? (
              <button
                type="button"
                onClick={onOpenPaymentModal || onNavigateToMatrix}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl font-semibold text-xs btn-primary-blue text-white flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.98]"
              >
                <Lock className="w-4 h-4 text-white" />
                <span className="tabular-nums">Unlock Sheet Matrix ({extractedData.students.length} Students)</span>
                <ArrowRight className="w-4 h-4 text-white" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onNavigateToMatrix}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl font-semibold text-xs btn-primary-blue text-white flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.98]"
              >
                <TableProperties className="w-4 h-4 text-white" />
                <span className="tabular-nums">Proceed to Sheet Matrix ({extractedData.students.length} Students)</span>
                <ArrowRight className="w-4 h-4 text-white" />
              </button>
            )}
          </div>

          {/* Collapsible Clean JSON Output Drawer */}
          <div className="pt-2 border-t border-slate-800/80">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowJsonDrawer((prev) => !prev)}
                className="text-xs font-mono-code text-blue-400 hover:underline flex items-center gap-1.5 cursor-pointer"
              >
                {showJsonDrawer ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                <span>{showJsonDrawer ? "Hide Clean JSON List" : "View Extracted JSON Output"}</span>
              </button>

              {showJsonDrawer && (
                <button
                  type="button"
                  onClick={handleCopyJson}
                  className="btn-secondary-outline px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  {copiedJson ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedJson ? "Copied!" : "Copy Clean JSON"}</span>
                </button>
              )}
            </div>

            {showJsonDrawer && (
              <pre className="mt-3 text-[11px] font-mono-code text-slate-300 max-h-56 overflow-y-auto p-3 bg-[#0B0F19] rounded-xl border border-slate-800 selection:bg-blue-600/30 safe-code-box">
                {extractedJsonString}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>

      {/* Full Sheet Image Modal Viewer */}
      {previewImageIdx !== null && selectedImages[previewImageIdx] && (
        <div
          className="fixed inset-0 z-[100] bg-black/92 backdrop-blur-md flex flex-col animate-in fade-in duration-150"
          onClick={closeImagePreview}
        >
          {/* Top Bar with Controls */}
          <div
            className="flex items-center justify-between px-3 sm:px-6 py-2.5 sm:py-3.5 bg-[#0B0F19] border-b border-slate-800 text-white z-10 flex-wrap gap-2 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 sm:gap-3">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-400 animate-pulse" />
                <h4 className="text-xs sm:text-base font-bold font-display text-white">
                  Full Sheet Photo Viewer
                </h4>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-medium font-mono-code bg-blue-500/15 text-blue-300 border border-blue-500/30 select-none tabular-nums">
                Part {previewImageIdx + 1} of {selectedImages.length}
              </span>
            </div>

            {/* Middle: Zoom & Rotation Controls */}
            <div className="flex items-center gap-1 sm:gap-1.5 bg-[#111827] border border-slate-700 rounded-xl px-2 py-1 shadow">
              <button
                type="button"
                onClick={() => setImageZoom((prev) => Math.max(0.5, prev - 0.25))}
                className="p-1 sm:p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                title="Zoom Out"
                aria-label="Zoom Out"
              >
                <ZoomOut className="w-3.5 sm:w-4 h-3.5 sm:h-4" />
              </button>
              <button
                type="button"
                onClick={() => setImageZoom(1)}
                className="px-1.5 sm:px-2 py-0.5 sm:py-1 rounded text-[11px] sm:text-xs font-mono-code font-bold text-blue-300 hover:bg-slate-800 transition-colors cursor-pointer tabular-nums"
                title="Reset Zoom to 100%"
              >
                {Math.round(imageZoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setImageZoom((prev) => Math.min(4, prev + 0.25))}
                className="p-1 sm:p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                title="Zoom In"
                aria-label="Zoom In"
              >
                <ZoomIn className="w-3.5 sm:w-4 h-3.5 sm:h-4" />
              </button>

              <div className="w-[1px] h-3.5 bg-slate-700 mx-0.5" />

              <button
                type="button"
                onClick={() => setImageRotation((prev) => (prev + 90) % 360)}
                className="p-1 sm:p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                title="Rotate 90° Clockwise"
                aria-label="Rotate 90 degrees clockwise"
              >
                <RotateCw className="w-3.5 sm:w-4 h-3.5 sm:h-4" />
              </button>
            </div>

            {/* Right: Prev, Next, Close */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              {selectedImages.length > 1 && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewImageIdx((prev) =>
                        prev !== null && prev > 0 ? prev - 1 : selectedImages.length - 1
                      );
                      setImageZoom(1);
                    }}
                    className="btn-secondary-outline p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl flex items-center gap-1 text-xs cursor-pointer"
                    title="Previous Section"
                  >
                    <ChevronLeft className="w-3.5 sm:w-4 h-3.5 sm:h-4" />
                    <span className="hidden sm:inline">Prev</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewImageIdx((prev) =>
                        prev !== null && prev < selectedImages.length - 1 ? prev + 1 : 0
                      );
                      setImageZoom(1);
                    }}
                    className="btn-secondary-outline p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl flex items-center gap-1 text-xs cursor-pointer"
                    title="Next Section"
                  >
                    <span className="hidden sm:inline">Next</span>
                    <ChevronRight className="w-3.5 sm:w-4 h-3.5 sm:h-4" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={closeImagePreview}
                className="p-1.5 sm:p-2 rounded-xl bg-rose-950/80 hover:bg-rose-900 text-rose-200 border border-rose-700/60 transition-colors cursor-pointer"
                title="Close Full Image (Esc)"
                aria-label="Close Full Image"
              >
                <X className="w-4 sm:w-5 h-4 sm:h-5" />
              </button>
            </div>
          </div>

          {/* Modal Main Viewport with Drag/Scroll Support */}
          <div
            className="flex-1 overflow-auto flex items-center justify-center p-2 sm:p-6 cursor-grab active:cursor-grabbing"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                closeImagePreview();
              }
            }}
          >
            <div
              className="transition-transform duration-150 inline-block max-w-full"
              style={{
                transform: `scale(${imageZoom}) rotate(${imageRotation}deg)`,
                transformOrigin: "center center",
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={selectedImages[previewImageIdx]}
                alt={`Uploaded Sheet Section ${previewImageIdx + 1}`}
                className="max-h-[82vh] max-w-full object-contain rounded-xl shadow-2xl border border-slate-700/60 select-none pointer-events-auto"
                draggable={false}
              />
            </div>
          </div>

          {/* Bottom Bar: Quick Hint */}
          <div
            className="px-4 py-2.5 bg-[#0B0F19] border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400 flex-wrap gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="flex items-center gap-1.5">
              <ZoomIn className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span>Use + / - buttons to zoom into handwritten rows &amp; numbers · Drag to pan · Tap outside or Esc to close</span>
            </span>
            <button
              type="button"
              onClick={closeImagePreview}
              className="text-blue-400 hover:text-blue-300 font-semibold underline cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Grouped Scores Delivery Destination Modal */}
      {isDeliveryModalOpen && !isTeacherSession && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsDeliveryModalOpen(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Scores Delivery Destination"
        >
          <div
            className="relative w-full max-w-lg rounded-2xl bg-[#111827] border border-white/10 shadow-2xl overflow-hidden text-slate-200 animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 p-4 sm:p-5 bg-[#111827]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
                  <Send className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-white truncate font-display">
                    Scores Delivery Destination
                  </h3>
                  <p className="text-xs text-slate-400 truncate">
                    Choose where extracted scores are synced
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsDeliveryModalOpen(false)}
                className="btn-secondary-outline p-2 rounded-lg shrink-0"
                aria-label="Close delivery settings"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              {/* Toggle Control (Admin Link vs Admin Gmail) */}
              <div className="inline-flex p-1 bg-[#0B0F19] rounded-xl border border-white/[0.08] gap-1 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => handleToggleDestination("sheet_url")}
                  className={`flex-1 sm:flex-initial py-2 px-3.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                    destType === "sheet_url"
                      ? "bg-[#2563EB] text-white font-semibold shadow-sm"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  <LinkIcon className={`w-3.5 h-3.5 ${destType === "sheet_url" ? "text-white" : "text-slate-400"}`} />
                  <span>Admin Link</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleToggleDestination("admin_email")}
                  className={`flex-1 sm:flex-initial py-2 px-3.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                    destType === "admin_email"
                      ? "bg-[#2563EB] text-white font-semibold shadow-sm"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  <Mail className={`w-3.5 h-3.5 ${destType === "admin_email" ? "text-white" : "text-slate-400"}`} />
                  <span>Admin Gmail</span>
                </button>
              </div>

              {destType === "sheet_url" ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label
                      htmlFor="admin-sheet-link-input"
                      className="block text-xs font-medium text-slate-200"
                    >
                      Admin Google Sheet URL
                    </label>
                    {extractedSheetId ? (
                      <span className="text-xs font-medium text-emerald-300 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 whitespace-nowrap select-none">
                        <Check className="w-3 h-3 text-emerald-400" />
                        Verified Sheet Link
                      </span>
                    ) : (
                      <span className="text-xs font-medium text-slate-300 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-800 border border-white/[0.08] whitespace-nowrap select-none">
                        Awaiting Sheet Link
                      </span>
                    )}
                  </div>
                  <input
                    id="admin-sheet-link-input"
                    type="text"
                    value={adminSheetUrl || ""}
                    onChange={(e) => onAdminSheetUrlChange && onAdminSheetUrlChange(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="w-full h-11 px-3.5 py-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25 text-xs sm:text-sm font-mono-code text-white placeholder-slate-500 focus:outline-none transition-all"
                  />
                  <p className="text-xs text-slate-400">
                    Updates directly into the <strong className="text-slate-200">&ldquo;{metadata?.className || "Class"}&rdquo;</strong> tab of this Admin Sheet.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label
                      htmlFor="admin-gmail-input"
                      className="block text-xs font-medium text-slate-200"
                    >
                      Admin Gmail Address
                    </label>
                    {adminEmailInput.includes("@") ? (
                      <span className="text-xs font-medium text-emerald-300 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 select-none">
                        <Check className="w-3 h-3" />
                        Email Ready
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleAdminEmailChange(adminEmailInput ? `${adminEmailInput}@gmail.com` : "admin@gmail.com")}
                        className="btn-secondary-outline text-xs px-2.5 py-0.5 rounded-lg cursor-pointer"
                      >
                        + @gmail.com
                      </button>
                    )}
                  </div>
                  <input
                    id="admin-gmail-input"
                    type="email"
                    value={adminEmailInput}
                    onChange={(e) => handleAdminEmailChange(e.target.value)}
                    placeholder="principal@school.edu.ng"
                    className="w-full h-11 px-3.5 py-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none transition-all"
                  />
                  <p className="text-xs text-emerald-300/90">
                    Creates a dedicated Google Sheet in Google Drive and shares it with <strong className="text-white">{adminEmailInput || "Admin Gmail"}</strong> with Edit access.
                  </p>
                </div>
              )}
            </div>

            <div className="p-4 bg-[#0B0F19] border-t border-white/10 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsDeliveryModalOpen(false)}
                className="btn-primary-blue px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Save &amp; Done
              </button>
            </div>
          </div>
        </div>
      )}

      <ScanSheetInstructionModal
        isOpen={showInstructionModal}
        onClose={handleCloseInstructions}
      />
    </div>
  );
};
