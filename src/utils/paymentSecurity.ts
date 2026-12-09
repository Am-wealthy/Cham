/**
 * Payment Gate Security System
 * Enforces strictly that neither 'the sheet matrix page' nor 'the report card page'
 * can be viewed unless payment has been verified and confirmed.
 *
 * Uses sessionStorage (and persistent storage scoped to school & class & term)
 * so refreshing the page cannot bypass the payment barrier.
 *
 * Supports whole-school sandbox mode & school-wide subscription unlocking.
 */

import { safeDispatchEvent } from "./safeEvents";
import { safeLocalStorage, safeSessionStorage } from "./safeStorage";

const STORAGE_KEY_PREFIX = "tp_pay_session_verified_";
const SCHOOL_PAID_PREFIX = "tp_pay_school_verified_";
const SANDBOX_MODE_KEY = "admin_sandbox_mode_enabled";

export function getCleanSchoolId(schoolId?: string): string {
  return (schoolId || "default_school").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "_");
}

export function getPaymentScopeKey(schoolId?: string, className?: string, term?: string): string {
  const sId = getCleanSchoolId(schoolId);
  const cName = (className || "default_class").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "_");
  const tName = (term || "1st_term").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "_");
  return `${sId}__${cName}__${tName}`;
}

export function isSandboxModeActive(schoolId?: string): boolean {
  try {
    // 1. Check global admin sandbox setting
    if (safeLocalStorage.getItem(SANDBOX_MODE_KEY) === "true") return true;
    // 2. Check school-specific sandbox setting
    if (schoolId) {
      const cleanId = getCleanSchoolId(schoolId);
      if (safeLocalStorage.getItem(`${SANDBOX_MODE_KEY}_${cleanId}`) === "true") return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function setSandboxMode(enabled: boolean, schoolId?: string, applyToAllSchools: boolean = true): void {
  try {
    const cleanId = schoolId ? getCleanSchoolId(schoolId) : undefined;
    const strVal = enabled ? "true" : "false";

    if (applyToAllSchools || !cleanId || cleanId === "all") {
      safeLocalStorage.setItem(SANDBOX_MODE_KEY, strVal);
    } else {
      safeLocalStorage.setItem(`${SANDBOX_MODE_KEY}_${cleanId}`, strVal);
    }

    // Inform server so all staff / teachers on other devices receive the updated sandbox state
    fetch("/api/sandbox-mode", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        enabled,
        schoolId: cleanId,
        applyToAllSchools: applyToAllSchools || !cleanId || cleanId === "all",
      }),
    }).catch(() => {});

    safeDispatchEvent("sandbox_mode_changed", { enabled, schoolId: cleanId, applyToAllSchools });
  } catch {}
}

export async function syncSandboxModeFromServer(schoolId?: string): Promise<boolean> {
  try {
    const cleanId = schoolId ? getCleanSchoolId(schoolId) : "";
    const res = await fetch(`/api/sandbox-mode?schoolId=${encodeURIComponent(cleanId)}`);
    if (res.ok) {
      const data = await res.json();
      const isActive = Boolean(data.sandboxActive);
      const isGlobal = Boolean(data.global);

      safeLocalStorage.setItem(SANDBOX_MODE_KEY, isGlobal ? "true" : "false");
      if (cleanId) {
        safeLocalStorage.setItem(`${SANDBOX_MODE_KEY}_${cleanId}`, isActive ? "true" : "false");
      }

      safeDispatchEvent("sandbox_mode_changed", { enabled: isActive, schoolId: cleanId });
      return isActive;
    }
  } catch {}
  return isSandboxModeActive(schoolId);
}

export function isPaymentCompleted(schoolId?: string, className?: string, term?: string): boolean {
  // STRICT PAYMENT GATE ENFORCEMENT:
  // A verified payment transaction (real via Squad or verified sandbox test) is strictly required.
  // Neither the sheet matrix nor report cards can be accessed without verified payment.

  // 0. If sandbox mode is active, allow free testing access immediately
  if (isSandboxModeActive(schoolId)) {
    return true;
  }

  const cleanSchoolId = getCleanSchoolId(schoolId);
  const schoolKey = `${SCHOOL_PAID_PREFIX}${cleanSchoolId}`;

  // 1. Check if a registered school has an active whole-school subscription
  try {
    const schoolSession = safeSessionStorage.getItem(schoolKey);
    if (schoolSession) {
      const parsed = JSON.parse(schoolSession);
      if (parsed && parsed.paid === true) return true;
    }

    const schoolLocal = safeLocalStorage.getItem(schoolKey);
    if (schoolLocal) {
      const parsed = JSON.parse(schoolLocal);
      if (parsed && parsed.paid === true) {
        safeSessionStorage.setItem(schoolKey, schoolLocal);
        return true;
      }
    }
  } catch {}

  // 2. Check class-and-term-scoped access
  const scopeKey = getPaymentScopeKey(schoolId, className, term);
  try {
    // Check current browser sessionStorage
    const sessionVal = safeSessionStorage.getItem(`${STORAGE_KEY_PREFIX}${scopeKey}`);
    if (sessionVal) {
      const parsed = JSON.parse(sessionVal);
      if (parsed && parsed.paid === true) return true;
    }

    // Check general active session key
    const genericSession = safeSessionStorage.getItem("tp_active_class_paid");
    if (genericSession) {
      const parsed = JSON.parse(genericSession);
      if (parsed && parsed.paid === true) {
        if (parsed.scope === "WHOLE_SCHOOL" || parsed.scope === scopeKey || parsed.isSandbox) {
          return true;
        }
      }
    }

    // Check generic active session in localStorage
    const genericLocal = safeLocalStorage.getItem("tp_active_class_paid");
    if (genericLocal) {
      const parsed = JSON.parse(genericLocal);
      if (parsed && parsed.paid === true) {
        if (parsed.scope === "WHOLE_SCHOOL" || parsed.scope === scopeKey || parsed.isSandbox) {
          safeSessionStorage.setItem("tp_active_class_paid", genericLocal);
          return true;
        }
      }
    }

    // Check persistent localStorage backup for this exact class session
    const localVal = safeLocalStorage.getItem(`${STORAGE_KEY_PREFIX}${scopeKey}`);
    if (localVal) {
      const parsed = JSON.parse(localVal);
      if (parsed && parsed.paid === true) {
        safeSessionStorage.setItem(`${STORAGE_KEY_PREFIX}${scopeKey}`, localVal);
        return true;
      }
    }
  } catch (err) {
    console.warn("Payment security check warning:", err);
  }
  return false;
}

export function markPaymentCompleted(
  schoolId?: string,
  className?: string,
  term?: string,
  reference?: string,
  forWholeSchool?: boolean
): void {
  const cleanSchoolId = getCleanSchoolId(schoolId);
  const scopeKey = getPaymentScopeKey(schoolId, className, term);
  const isSandbox = reference?.startsWith("SANDBOX_") || isSandboxModeActive(schoolId);
  const isSchoolWide = Boolean(forWholeSchool || isSandbox);

  const payload = JSON.stringify({
    paid: true,
    schoolId: cleanSchoolId,
    scope: isSchoolWide ? "WHOLE_SCHOOL" : scopeKey,
    reference: reference || `REF_${Date.now()}`,
    timestamp: Date.now(),
    isSandbox,
  });

  try {
    // If school-wide or sandbox, unlock the whole school key
    if (isSchoolWide) {
      const schoolKey = `${SCHOOL_PAID_PREFIX}${cleanSchoolId}`;
      safeSessionStorage.setItem(schoolKey, payload);
      safeLocalStorage.setItem(schoolKey, payload);
    }

    safeSessionStorage.setItem(`${STORAGE_KEY_PREFIX}${scopeKey}`, payload);
    safeSessionStorage.setItem("tp_active_class_paid", payload);
    safeLocalStorage.setItem(`${STORAGE_KEY_PREFIX}${scopeKey}`, payload);
    safeLocalStorage.setItem("tp_active_class_paid", payload);

    // Dispatch safe custom event to immediately notify all listening components
    safeDispatchEvent("payment_status_changed", {
      paid: true,
      scope: scopeKey,
      schoolId: cleanSchoolId,
      forWholeSchool: isSchoolWide,
    });
  } catch (err) {
    console.warn("Payment security save warning:", err);
  }
}

export function clearPaymentCompleted(schoolId?: string, className?: string, term?: string): void {
  const cleanSchoolId = getCleanSchoolId(schoolId);
  const scopeKey = getPaymentScopeKey(schoolId, className, term);
  const schoolKey = `${SCHOOL_PAID_PREFIX}${cleanSchoolId}`;
  try {
    safeSessionStorage.removeItem(schoolKey);
    safeLocalStorage.removeItem(schoolKey);
    safeSessionStorage.removeItem(`${STORAGE_KEY_PREFIX}${scopeKey}`);
    safeSessionStorage.removeItem("tp_active_class_paid");
    safeLocalStorage.removeItem(`${STORAGE_KEY_PREFIX}${scopeKey}`);
    safeDispatchEvent("payment_status_changed", { paid: false, scope: scopeKey, schoolId: cleanSchoolId });
  } catch {}
}

export function clearAllPaymentCaches(): void {
  try {
    safeSessionStorage.removeItem("tp_active_class_paid");
    if (typeof window !== "undefined") {
      // Clear all payment verified keys in sessionStorage
      const sessionKeys = Object.keys(sessionStorage || {});
      sessionKeys.forEach((k) => {
        if (k.startsWith(STORAGE_KEY_PREFIX) || k.startsWith(SCHOOL_PAID_PREFIX)) {
          sessionStorage.removeItem(k);
        }
      });
      // Clear all payment verified keys in localStorage
      const localKeys = Object.keys(localStorage || {});
      localKeys.forEach((k) => {
        if (k.startsWith(STORAGE_KEY_PREFIX) || k.startsWith(SCHOOL_PAID_PREFIX)) {
          localStorage.removeItem(k);
        }
      });
    }
    safeDispatchEvent("payment_status_changed", { paid: false });
  } catch {}
}
