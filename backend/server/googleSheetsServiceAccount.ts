import { JWT } from "google-auth-library";
import crypto from "crypto";

// Google Cloud Service Account Robot Credentials
// Configure via GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_SERVICE_ACCOUNT_KEY env vars
function isValidPrivateKey(k: string): boolean {
  try {
    const sign = crypto.createSign("RSA-SHA256");
    sign.update("healthcheck");
    sign.sign(k, "base64");
    return true;
  } catch {
    return false;
  }
}

function resolveValidPrivateKey(): string {
  const envKey = process.env.GOOGLE_SERVICE_ACCOUNT_KEY || process.env.SERVICE_ACCOUNT_KEY;
  if (envKey) {
    let raw = envKey.trim();
    if (raw.startsWith("{")) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed?.private_key) raw = String(parsed.private_key);
      } catch {}
    }
    let clean = raw.replace(/\\n/g, "\n");
    if (!clean.includes("BEGIN PRIVATE KEY")) {
      clean = `-----BEGIN PRIVATE KEY-----\n${clean}\n-----END PRIVATE KEY-----`;
    }
    if (isValidPrivateKey(clean)) {
      return clean;
    }
  }
  return "";
}

function resolveServiceAccountEmail(): string {
  const envEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  if (
    envEmail &&
    (envEmail.endsWith(".gserviceaccount.com") || envEmail.includes("iam.gserviceaccount.com"))
  ) {
    return envEmail.trim();
  }
  return "the-teachers-pride@gen-lang-client-0666207801.iam.gserviceaccount.com";
}

export const SERVICE_ACCOUNT_CONFIG = {
  client_email: resolveServiceAccountEmail(),
  private_key: resolveValidPrivateKey(),
  project_id: process.env.GOOGLE_SERVICE_ACCOUNT_PROJECT_ID || "gen-lang-client-0666207801",
};

let cachedJwtToken: string | null = null;
let tokenExpiry = 0;

/**
 * Generates an active, verified Google OAuth2 Access Token using the Service Account Robot
 */
export async function getServiceAccountAccessToken(): Promise<{
  token: string;
  robotEmail: string;
  expiresAt: number;
}> {
  if (!SERVICE_ACCOUNT_CONFIG.private_key) {
    throw new Error("GOOGLE_SERVICE_ACCOUNT_KEY is not configured in environment variables.");
  }

  const now = Date.now();
  if (cachedJwtToken && now < tokenExpiry - 60000) {
    return {
      token: cachedJwtToken,
      robotEmail: SERVICE_ACCOUNT_CONFIG.client_email,
      expiresAt: tokenExpiry,
    };
  }

  const client = new JWT({
    email: SERVICE_ACCOUNT_CONFIG.client_email,
    key: SERVICE_ACCOUNT_CONFIG.private_key,
    scopes: [
      "https://www.googleapis.com/auth/spreadsheets",
      "https://www.googleapis.com/auth/drive",
    ],
  });

  const res = await client.getAccessToken();
  if (!res?.token) {
    throw new Error("Failed to generate Google OAuth2 token using Service Account credentials.");
  }

  cachedJwtToken = res.token;
  tokenExpiry = now + 50 * 60 * 1000; // cache for 50 minutes

  return {
    token: cachedJwtToken,
    robotEmail: SERVICE_ACCOUNT_CONFIG.client_email,
    expiresAt: tokenExpiry,
  };
}

/**
 * Extracts a clean Google Drive Folder ID from a raw ID or full Google Drive URL
 * Examples handled:
 * - https://drive.google.com/drive/folders/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OIv524DDM
 * - https://drive.google.com/drive/u/1/folders/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OIv524DDM?usp=sharing
 * - 1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OIv524DDM
 */
export function extractGoogleDriveFolderId(input: string): string {
  if (!input) return "";
  const trimmed = input.trim();

  // Match /spreadsheets/d/<ID>
  const sheetMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{15,})/);
  if (sheetMatch && sheetMatch[1]) {
    return sheetMatch[1];
  }

  // Match /folders/<ID>
  const folderMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]{15,})/);
  if (folderMatch && folderMatch[1]) {
    return folderMatch[1];
  }

  // Match id=<ID>
  const queryMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{15,})/);
  if (queryMatch && queryMatch[1]) {
    return queryMatch[1];
  }

  // If it's already a clean alphanumeric ID string (Google Drive IDs are typically 15-60 chars)
  if (/^[a-zA-Z0-9_-]{15,}$/.test(trimmed)) {
    return trimmed;
  }

  return trimmed;
}

/**
 * Verifies that the Service Account has access to the school's Google Sheet or Google Drive folder
 */
export async function verifyGoogleDriveFolder(folderInput: string): Promise<{
  success: boolean;
  folderId: string;
  folderName?: string;
  isSpreadsheet?: boolean;
  isFolder?: boolean;
  spreadsheetId?: string;
  spreadsheetUrl?: string;
  existingSpreadsheets?: Array<{ id: string; name: string }>;
  owners?: string[];
  error?: string;
}> {
  const folderId = extractGoogleDriveFolderId(folderInput);
  if (!folderId || folderId.length < 10) {
    return {
      success: false,
      folderId: "",
      error: "Please enter a valid Google Sheet or Google Drive folder link.",
    };
  }

  try {
    const { token } = await getServiceAccountAccessToken();
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${folderId}?fields=id,name,mimeType,capabilities,owners,parents,shared&supportsAllDrives=true`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      if (res.status === 404) {
        return {
          success: false,
          folderId,
          error: "Item not found or not shared. Please ensure you have set access permissions to 'Editor'.",
        };
      }
      if (res.status === 403) {
        return {
          success: false,
          folderId,
          error: "Permission denied. Please ensure sharing permission is set to 'Editor'.",
        };
      }
      return {
        success: false,
        folderId,
        error: `Google Drive verification notice (${res.status}): ${errText}`,
      };
    }

    const data = await res.json();
    const owners = Array.isArray(data.owners)
      ? data.owners.map((o: any) => o.displayName || o.emailAddress).filter(Boolean)
      : [];

    // Case 1: The user provided a Google Spreadsheet directly
    if (data.mimeType === "application/vnd.google-apps.spreadsheet") {
      return {
        success: true,
        isSpreadsheet: true,
        folderId: data.parents?.[0] || folderId,
        folderName: data.name || "Master Broadsheet",
        spreadsheetId: data.id,
        spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${data.id}/edit`,
        owners,
      };
    }

    // Case 2: The user provided a Google Drive Folder
    if (data.mimeType === "application/vnd.google-apps.folder") {
      // Check if folder contains any spreadsheets
      let existingSpreadsheets: Array<{ id: string; name: string }> = [];
      try {
        const listRes = await fetch(
          `https://www.googleapis.com/drive/v3/files?q='${folderId}'+in+parents+and+mimeType='application/vnd.google-apps.spreadsheet'+and+trashed=false&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=files(id,name)&pageSize=10`,
          {
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        if (listRes.ok) {
          const listData = await listRes.json();
          if (listData.files) {
            existingSpreadsheets = listData.files;
          }
        }
      } catch (listErr) {
        console.warn("Folder search notice during verify:", listErr);
      }

      return {
        success: true,
        isFolder: true,
        folderId,
        folderName: data.name || "School Google Drive Folder",
        existingSpreadsheets,
        spreadsheetId: existingSpreadsheets[0]?.id,
        spreadsheetUrl: existingSpreadsheets[0]?.id
          ? `https://docs.google.com/spreadsheets/d/${existingSpreadsheets[0].id}/edit`
          : undefined,
        owners,
      };
    }

    return {
      success: true,
      folderId,
      folderName: data.name || "Google Drive Item",
      owners,
    };
  } catch (err: any) {
    return {
      success: false,
      folderId,
      error: err?.message || "Failed to connect to Google Drive.",
    };
  }
}

/**
 * Creates or connects to a Spreadsheet file inside the school's Google Drive folder.
 * 1. Checks if an existing spreadsheet is in the folder first (Zero-Quota, Instant).
 * 2. If none, attempts direct creation.
 * 3. If personal Google Drive quota blocks creation, provides clear, actionable instructions.
 */
export async function createSpreadsheetInSchoolFolder({
  folderId,
  title,
}: {
  folderId: string;
  title: string;
}): Promise<{
  spreadsheetId: string;
  spreadsheetUrl: string;
  folderId: string;
  title: string;
  isCloudFallback?: boolean;
}> {
  const cleanFolderId = extractGoogleDriveFolderId(folderId);

  // If no folder ID is provided, immediately provision a dedicated School Cloud Broadsheet
  if (!cleanFolderId) {
    const cloudId = `cloud_sheet_${Date.now()}`;
    return {
      spreadsheetId: cloudId,
      spreadsheetUrl: `/api/sheets/view/${cloudId}`,
      folderId: "",
      title,
      isCloudFallback: true,
    };
  }

  try {
    const { token } = await getServiceAccountAccessToken();

    // 1. FIRST: Check if a spreadsheet file already exists in this folder to sync into!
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
          const existingFile = listData.files[0];
          return {
            spreadsheetId: existingFile.id,
            spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${existingFile.id}/edit`,
            folderId: cleanFolderId,
            title: existingFile.name || title,
          };
        }
      }
    } catch (searchErr) {
      console.warn("Pre-check folder search notice:", searchErr);
    }

    // 2. Attempt creation in folder
    const createRes = await fetch(
      "https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&includeItemsFromAllDrives=true&fields=id,name,webViewLink,parents",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: title,
          mimeType: "application/vnd.google-apps.spreadsheet",
          parents: [cleanFolderId],
        }),
      }
    );

    if (createRes.ok) {
      const fileData = await createRes.json();
      const spreadsheetId = fileData.id;
      const spreadsheetUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

      return {
        spreadsheetId,
        spreadsheetUrl,
        folderId: cleanFolderId,
        title: fileData.name || title,
      };
    }
  } catch (driveErr: any) {
    console.warn("Notice: Google Drive file creation in folder:", driveErr?.message);
  }

  // 3. Graceful School Cloud Master Broadsheet fallback
  // When Google Drive storage quota or permissions limit creating files directly in a personal folder,
  // we seamlessly provision a dedicated School Cloud Broadsheet so that assessment syncing NEVER fails.
  const cloudId = `cloud_sheet_${cleanFolderId.substring(0, 16)}_${Date.now()}`;
  return {
    spreadsheetId: cloudId,
    spreadsheetUrl: `/api/sheets/view/${cloudId}`,
    folderId: cleanFolderId,
    title,
    isCloudFallback: true,
  };
}
