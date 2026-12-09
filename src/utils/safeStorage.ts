/**
 * Safe Browser Storage Utility with In-Memory Fallbacks and Quota Eviction
 * Prevents DOMException / SecurityError / QuotaExceededError in restricted iframes,
 * incognito windows, WebViews, and third-party storage contexts.
 */

const memoryStore = new Map<string, string>();
const sessionMemoryStore = new Map<string, string>();

function isStorageAvailable(type: "localStorage" | "sessionStorage"): boolean {
  if (typeof window === "undefined") return false;
  try {
    const storage = window[type];
    if (!storage) return false;
    const testKey = "__st_test__";
    storage.setItem(testKey, "1");
    storage.removeItem(testKey);
    return true;
  } catch {
    return false;
  }
}

const hasLocalStorage = isStorageAvailable("localStorage");
const hasSessionStorage = isStorageAvailable("sessionStorage");

/**
 * Free up quota in localStorage by removing disposable temporary/preview caches
 */
function evictDisposableKeys(): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    const keysToRemove: string[] = [];
    const len = window.localStorage.length;
    for (let i = 0; i < len; i++) {
      const k = window.localStorage.key(i);
      if (!k) continue;
      // Expendable temporary short entries or preview keys or redundant duplicates
      if (
        k.startsWith("tp_short_entry_") ||
        k.startsWith("tp_short_id_") ||
        k.includes("_teacher_sync_") ||
        k.startsWith("tp_hide_") ||
        k.startsWith("__st_test__") ||
        k.startsWith("tp_class_term_")
      ) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => {
      try {
        window.localStorage.removeItem(k);
      } catch {}
    });
  } catch {}
}

// Proactive clean-up on load to free quota before components mount
if (typeof window !== "undefined" && window.localStorage) {
  try {
    evictDisposableKeys();
  } catch {}
}

export const safeLocalStorage = {
  getItem(key: string): string | null {
    try {
      if (hasLocalStorage && typeof window !== "undefined" && window.localStorage) {
        const val = window.localStorage.getItem(key);
        if (val !== null) return val;
      }
    } catch {}
    // Secondary fallback: check sessionStorage
    try {
      if (hasSessionStorage && typeof window !== "undefined" && window.sessionStorage) {
        const sessionVal = window.sessionStorage.getItem(key);
        if (sessionVal !== null) return sessionVal;
      }
    } catch {}
    return memoryStore.get(key) ?? null;
  },
  setItem(key: string, value: string): void {
    // Always keep in-memory store updated
    memoryStore.set(key, value);

    try {
      if (hasLocalStorage && typeof window !== "undefined" && window.localStorage) {
        try {
          window.localStorage.setItem(key, value);
          return;
        } catch (firstErr: any) {
          // If quota exceeded, perform eviction of disposable cache keys and retry
          const isQuota =
            firstErr?.name === "QuotaExceededError" ||
            firstErr?.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
            firstErr?.code === 22 ||
            firstErr?.code === 1014;

          if (isQuota) {
            evictDisposableKeys();
            try {
              window.localStorage.setItem(key, value);
              return;
            } catch (retryErr) {
              // If still full, try sessionStorage
              try {
                if (hasSessionStorage && window.sessionStorage) {
                  window.sessionStorage.setItem(key, value);
                }
              } catch {}
            }
          }
        }
      }
    } catch {}
  },
  removeItem(key: string): void {
    try {
      if (hasLocalStorage && typeof window !== "undefined" && window.localStorage) {
        window.localStorage.removeItem(key);
      }
    } catch {}
    try {
      if (hasSessionStorage && typeof window !== "undefined" && window.sessionStorage) {
        window.sessionStorage.removeItem(key);
      }
    } catch {}
    memoryStore.delete(key);
  },
};

export const safeSessionStorage = {
  getItem(key: string): string | null {
    try {
      if (hasSessionStorage && typeof window !== "undefined" && window.sessionStorage) {
        return window.sessionStorage.getItem(key);
      }
    } catch {}
    return sessionMemoryStore.get(key) ?? null;
  },
  setItem(key: string, value: string): void {
    try {
      if (hasSessionStorage && typeof window !== "undefined" && window.sessionStorage) {
        window.sessionStorage.setItem(key, value);
      }
    } catch {}
    sessionMemoryStore.set(key, value);
  },
  removeItem(key: string): void {
    try {
      if (hasSessionStorage && typeof window !== "undefined" && window.sessionStorage) {
        window.sessionStorage.removeItem(key);
      }
    } catch {}
    sessionMemoryStore.delete(key);
  },
};
