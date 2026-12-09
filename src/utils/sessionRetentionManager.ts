/**
 * sessionRetentionManager.ts
 * Manages the 10-day retention and automatic database wipe lifecycle
 * for annual results across 1st, 2nd, 3rd terms and cumulative annual sheets.
 *
 * Rule Enforced:
 * After an annual result is generated, all results (1st term, 2nd term, 3rd term, and annual)
 * stay for exactly 10 days before they are automatically deleted from the database
 * and storage everywhere to clear the classroom for the next academic session.
 */

import { getSchoolScopedData, setSchoolScopedData } from "./supabaseClient";
import { safeDispatchEvent } from "./safeEvents";

export interface AnnualLifecycleRecord {
  id: string;
  schoolId: string;
  schoolName: string;
  className: string;
  academicSession: string;
  annualGeneratedAt: string; // ISO string
  expiresAt: string; // ISO string (annualGeneratedAt + 10 days)
  retentionDays: number;
  status: "active" | "expired" | "purged";
  purgedAt?: string;
}

const LIFECYCLE_STORAGE_KEY = "annual_results_retention_registry";

/**
 * Calculates remaining time in milliseconds, days, hours, and minutes
 */
export function calculateRemainingTime(expiresAtIso: string): {
  isExpired: boolean;
  totalMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  formattedCountdown: string;
} {
  const expiresAt = new Date(expiresAtIso).getTime();
  const now = Date.now();
  const totalMs = expiresAt - now;

  if (totalMs <= 0 || isNaN(totalMs)) {
    return {
      isExpired: true,
      totalMs: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      formattedCountdown: "Expired (Awaiting deletion)",
    };
  }

  const seconds = Math.floor((totalMs / 1000) % 60);
  const minutes = Math.floor((totalMs / (1000 * 60)) % 60);
  const hours = Math.floor((totalMs / (1000 * 60 * 60)) % 24);
  const days = Math.floor(totalMs / (1000 * 60 * 60 * 24));

  return {
    isExpired: false,
    totalMs,
    days,
    hours,
    minutes,
    seconds,
    formattedCountdown: `${days}d ${hours}h ${minutes}m remaining`,
  };
}

/**
 * Registers that an annual result has been generated for a specific school & class.
 * Starts the 10-day retention clock.
 */
export async function registerAnnualResultGeneration(
  schoolId: string,
  schoolName: string,
  className: string,
  academicSession = "2025/2026"
): Promise<AnnualLifecycleRecord> {
  if (!schoolId || !className) {
    throw new Error("schoolId and className are required.");
  }

  const cleanClass = className.trim();
  const id = `retention_${schoolId}_${cleanClass}_${academicSession}`
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "_");

  const registry = getSchoolScopedData<Record<string, AnnualLifecycleRecord>>(
    schoolId,
    LIFECYCLE_STORAGE_KEY,
    {}
  );

  const existing = registry[id];
  // If already active within retention period, keep existing timeline so clock isn't reset improperly
  if (existing && existing.status === "active") {
    const check = calculateRemainingTime(existing.expiresAt);
    if (!check.isExpired) {
      return existing;
    }
  }

  const now = new Date();
  const RETENTION_DAYS = 10;
  const expiresAtDate = new Date(now.getTime() + RETENTION_DAYS * 24 * 60 * 60 * 1000);

  const record: AnnualLifecycleRecord = {
    id,
    schoolId,
    schoolName: schoolName || "School",
    className: cleanClass,
    academicSession,
    annualGeneratedAt: now.toISOString(),
    expiresAt: expiresAtDate.toISOString(),
    retentionDays: RETENTION_DAYS,
    status: "active",
  };

  registry[id] = record;
  setSchoolScopedData(schoolId, LIFECYCLE_STORAGE_KEY, registry);

  // Notify backend server for multi-device sync and server-side scheduler
  try {
    await fetch("/api/results/annual-lifecycle", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(record),
    });
  } catch (err) {
    console.warn("Notice: could not sync retention lifecycle to server:", err);
  }

  return record;
}

/**
 * Gets the retention status of an annual result for a school & class
 */
export function getAnnualRetentionStatus(
  schoolId: string,
  className: string,
  academicSession = "2025/2026"
): {
  record: AnnualLifecycleRecord | null;
  isActive: boolean;
  isExpired: boolean;
  timeInfo: ReturnType<typeof calculateRemainingTime> | null;
} {
  if (!schoolId || !className) {
    return { record: null, isActive: false, isExpired: false, timeInfo: null };
  }

  const id = `retention_${schoolId}_${className.trim()}_${academicSession}`
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "_");

  const registry = getSchoolScopedData<Record<string, AnnualLifecycleRecord>>(
    schoolId,
    LIFECYCLE_STORAGE_KEY,
    {}
  );

  const record = registry[id] || null;
  if (!record || record.status === "purged") {
    return { record, isActive: false, isExpired: false, timeInfo: null };
  }

  const timeInfo = calculateRemainingTime(record.expiresAt);
  const isExpired = timeInfo.isExpired;
  const isActive = record.status === "active" && !isExpired;

  return {
    record,
    isActive,
    isExpired,
    timeInfo,
  };
}

/**
 * Gets all annual retention records for a school
 */
export function getAllSchoolRetentionRecords(schoolId: string): AnnualLifecycleRecord[] {
  if (!schoolId) return [];
  const registry = getSchoolScopedData<Record<string, AnnualLifecycleRecord>>(
    schoolId,
    LIFECYCLE_STORAGE_KEY,
    {}
  );
  return Object.values(registry);
}

/**
 * Purges all results (1st term, 2nd term, 3rd term, and annual) for a classroom.
 * Cleans the database, local storage, and sync logs everywhere for the next academic session.
 */
export async function purgeClassResultsEverywhere(
  schoolId: string,
  className: string,
  academicSession = "2025/2026"
): Promise<{ success: boolean; message: string }> {
  if (!schoolId || !className) {
    return { success: false, message: "Missing schoolId or className." };
  }

  const cleanClass = className.trim();
  const classKey = cleanClass.toLowerCase().replace(/[^a-z0-9]/g, "_");

  // 1. Remove 1st, 2nd, 3rd, and Annual cached term records from localStorage
  const keysToRemove = [
    `class_term_${classKey}_1st_term`,
    `class_term_${classKey}_2nd_term`,
    `class_term_${classKey}_3rd_term`,
    `class_term_${classKey}_annual`,
  ];

  keysToRemove.forEach((k) => {
    try {
      localStorage.removeItem(`tp_tenant_${schoolId}_${k}`);
      localStorage.removeItem(k);
    } catch {}
  });

  // 2. Clean from aggregate results hub
  try {
    const allResults = getSchoolScopedData<any[]>(schoolId, "all_classes_results", []);
    const filtered = allResults.filter(
      (r) =>
        !(
          (r.class_name || "").toLowerCase() === cleanClass.toLowerCase() &&
          (r.academic_year || "").includes(academicSession.split("/")[0])
        )
    );
    setSchoolScopedData(schoolId, "all_classes_results", filtered);
  } catch {}

  // 3. Mark the retention record as "purged"
  const registry = getSchoolScopedData<Record<string, AnnualLifecycleRecord>>(
    schoolId,
    LIFECYCLE_STORAGE_KEY,
    {}
  );
  const id = `retention_${schoolId}_${cleanClass}_${academicSession}`
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "_");

  if (registry[id]) {
    registry[id].status = "purged";
    registry[id].purgedAt = new Date().toISOString();
    setSchoolScopedData(schoolId, LIFECYCLE_STORAGE_KEY, registry);
  }

  // 4. Request backend server to purge from server sync logs and Supabase
  try {
    await fetch("/api/results/annual-purge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        schoolId,
        className: cleanClass,
        academicSession,
      }),
    });
  } catch (err) {
    console.warn("Backend purge notice:", err);
  }

  // 5. Broadcast global event so active views re-render cleanly
  try {
    safeDispatchEvent("session_purged_for_next_session", {
      schoolId,
      className: cleanClass,
      academicSession,
    });
  } catch {}

  return {
    success: true,
    message: `All 1st, 2nd, 3rd term and annual results for ${cleanClass} have been completely deleted for the next academic session.`,
  };
}

/**
 * Checks all active annual records and automatically executes deletion
 * if the 10-day retention has expired!
 */
export async function checkAndAutoPurgeExpiredSessions(
  schoolId: string
): Promise<string[]> {
  if (!schoolId) return [];

  const registry = getSchoolScopedData<Record<string, AnnualLifecycleRecord>>(
    schoolId,
    LIFECYCLE_STORAGE_KEY,
    {}
  );

  const purgedClasses: string[] = [];

  for (const record of Object.values(registry)) {
    if (record.status === "active") {
      const timeInfo = calculateRemainingTime(record.expiresAt);
      if (timeInfo.isExpired) {
        await purgeClassResultsEverywhere(
          record.schoolId,
          record.className,
          record.academicSession
        );
        purgedClasses.push(record.className);
      }
    }
  }

  return purgedClasses;
}
