import fs from "fs";
import path from "path";
import crypto from "crypto";
import { createClient } from "@supabase/supabase-js";

// Cloud Storage Directory for immediate file persistence
const CLOUD_STORAGE_DIR = path.join(process.cwd(), "uploads", "cloud-storage");
const PDF_STORAGE_DIR = path.join(CLOUD_STORAGE_DIR, "pdfs");

// Ensure directories exist immediately
if (!fs.existsSync(CLOUD_STORAGE_DIR)) {
  fs.mkdirSync(CLOUD_STORAGE_DIR, { recursive: true });
}
if (!fs.existsSync(PDF_STORAGE_DIR)) {
  fs.mkdirSync(PDF_STORAGE_DIR, { recursive: true });
}

// Supabase client instance for remote storage bucket sync
const SUPABASE_URL = process.env.VITE_SUPABASE_URL || "https://jetqkqjxxzmfdjfuiyrc.supabase.co";
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpldHFrcWp4eHptZmRqZnVpeXJjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI5ODQ3NDUsImV4cCI6MjEwODU2MDc0NX0.vgwjFOBnfI-4vdN0MPb4-vR7A_lz9eHkHKrAp315ne0";
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: false },
});

export interface StoredCloudFile {
  id: string;
  filename: string;
  path: string;
  storageUrl: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  savedAt: string;
}

/**
 * Immediately saves an uploaded file (Base64 data or raw string/buffer) to cloud storage
 * Returns stored file descriptor in milliseconds so the web request can exit immediately.
 */
export async function saveUploadedFileToCloud(
  taskId: string,
  index: number,
  input: string,
  defaultMime = "image/jpeg"
): Promise<StoredCloudFile> {
  const fileId = `file_${taskId}_${index}_${Date.now()}`;
  let mimeType = defaultMime;
  let fileBuffer: Buffer;
  let extension = "jpg";

  // Check if input is a data URL (e.g. data:image/jpeg;base64,...)
  if (input.startsWith("data:")) {
    const match = input.match(/^data:([^;]+);base64,(.+)$/);
    if (match) {
      mimeType = match[1];
      fileBuffer = Buffer.from(match[2], "base64");
    } else {
      fileBuffer = Buffer.from(input, "utf-8");
    }
  } else if (/^[A-Za-z0-9+/=]+$/.test(input.slice(0, 200).replace(/\s/g, ""))) {
    // Pure base64
    fileBuffer = Buffer.from(input, "base64");
  } else {
    // Text data
    mimeType = "text/plain";
    extension = "txt";
    fileBuffer = Buffer.from(input, "utf-8");
  }

  if (mimeType.includes("png")) extension = "png";
  else if (mimeType.includes("webp")) extension = "webp";
  else if (mimeType.includes("pdf")) extension = "pdf";
  else if (mimeType.includes("text") || mimeType.includes("csv")) extension = "txt";

  const filename = `${fileId}.${extension}`;
  const localFilePath = path.join(CLOUD_STORAGE_DIR, filename);

  // Write immediately to local persistent disk storage
  await fs.promises.writeFile(localFilePath, fileBuffer);

  const sha256 = crypto.createHash("sha256").update(fileBuffer).digest("hex");
  const storageUrl = `/uploads/cloud-storage/${filename}`;

  // Optional background upload to Supabase Storage bucket (non-blocking)
  (async () => {
    try {
      await supabase.storage.from("grade-sheets").upload(`uploads/${filename}`, fileBuffer, {
        contentType: mimeType,
        upsert: true,
      });
    } catch {
      // Non-fatal, local persistent cloud storage serves as authoritative primary
    }
  })().catch(() => {});

  return {
    id: fileId,
    filename,
    path: localFilePath,
    storageUrl,
    mimeType,
    sizeBytes: fileBuffer.length,
    sha256,
    savedAt: new Date().toISOString(),
  };
}

/**
 * Saves generated PDF from background worker directly into cloud storage
 */
export async function saveGeneratedPdfToCloud(taskId: string, pdfBuffer: Buffer): Promise<string> {
  const filename = `results_report_${taskId}.pdf`;
  const localPdfPath = path.join(PDF_STORAGE_DIR, filename);

  await fs.promises.writeFile(localPdfPath, pdfBuffer);
  const pdfUrl = `/uploads/cloud-storage/pdfs/${filename}`;

  // Non-blocking upload to Supabase bucket
  (async () => {
    try {
      await supabase.storage.from("grade-sheets").upload(`pdfs/${filename}`, pdfBuffer, {
        contentType: "application/pdf",
        upsert: true,
      });
    } catch {}
  })().catch(() => {});

  return pdfUrl;
}

/**
 * Retrieves the local path or buffer for a cloud file
 */
export async function getCloudFileBuffer(filePath: string): Promise<Buffer> {
  return fs.promises.readFile(filePath);
}
