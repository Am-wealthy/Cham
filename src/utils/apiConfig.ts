/**
 * Global API Configuration & Transparent Cross-Origin Routing
 *
 * Supports:
 * 1. Unified local/AI Studio dev server (relative /api requests)
 * 2. Split hosting: Frontend on Vercel + Backend on Render or Railway
 * 3. Runtime configuration via localStorage for instant 1-click connection
 *
 * Environment variables supported in Vercel:
 *   VITE_API_URL, VITE_BACKEND_URL, BACKEND_URL, API_URL, RENDER_EXTERNAL_URL
 */

export function getApiBaseUrl(): string {
  if (typeof window !== "undefined") {
    try {
      const stored = localStorage.getItem("teachers_pride_backend_url");
      if (stored && stored.trim()) {
        return stored.trim().replace(/\/+$/, "");
      }
    } catch {}
  }

  const metaEnv = typeof import.meta !== "undefined" ? (import.meta as any).env : undefined;
  const raw =
    (metaEnv && (
      metaEnv.VITE_API_URL ||
      metaEnv.VITE_BACKEND_URL ||
      metaEnv.BACKEND_URL ||
      metaEnv.API_URL ||
      metaEnv.RENDER_EXTERNAL_URL
    )) || "";

  return String(raw).trim().replace(/\/+$/, "");
}

export let API_BASE_URL: string = getApiBaseUrl();

/**
 * Persists the backend API URL into localStorage so Vercel can talk to Render immediately
 */
export function setBackendUrl(url: string): void {
  const clean = url.trim().replace(/\/+$/, "");
  if (typeof window !== "undefined") {
    try {
      if (clean) {
        localStorage.setItem("teachers_pride_backend_url", clean);
      } else {
        localStorage.removeItem("teachers_pride_backend_url");
      }
    } catch {}
  }
  API_BASE_URL = getApiBaseUrl();
}

/**
 * Tests connection to a backend URL by calling /api/health with a timeout
 */
export async function testBackendConnection(url?: string): Promise<{
  ok: boolean;
  statusText: string;
  hasApiKey?: boolean;
}> {
  const target = (url || getApiBaseUrl()).trim().replace(/\/+$/, "");
  if (!target) {
    return { ok: false, statusText: "No backend URL configured." };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);

  try {
    const res = await fetch(`${target}/api/health`, {
      method: "GET",
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    clearTimeout(timer);

    if (!res.ok) {
      return { ok: false, statusText: `HTTP ${res.status}: ${res.statusText}` };
    }

    const data = await res.json().catch(() => ({}));
    return {
      ok: true,
      statusText: "Connected successfully",
      hasApiKey: Boolean(data?.hasApiKey),
    };
  } catch (err: any) {
    clearTimeout(timer);
    if (err.name === "AbortError") {
      return { ok: false, statusText: "Connection timed out (backend may be spinning up or asleep)." };
    }
    return { ok: false, statusText: err.message || "Failed to connect to backend server." };
  }
}

/**
 * Resolves a full API endpoint URL
 * e.g. apiUrl("/api/extract-scores") -> "https://your-backend.onrender.com/api/extract-scores"
 */
export function apiUrl(path: string): string {
  const base = getApiBaseUrl();
  if (!path) return base || "/";
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  if (!base) return cleanPath;
  return `${base}${cleanPath}`;
}

/**
 * Transparent fetch interceptor:
 * Automatically routes relative `/api/*` and `/uploads/*` requests to the configured backend URL
 * when frontend is hosted separately on Vercel.
 *
 * Implemented with safe, multi-level try-catch so it never throws if window.fetch has only a getter.
 */
let isInitialized = false;

export function initApiProxy(): void {
  if (isInitialized || typeof window === "undefined") return;
  isInitialized = true;

  try {
    const originalFetch = window.fetch.bind(window);

    const patchedFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const currentBaseUrl = getApiBaseUrl();
      let resolvedUrl = input;

      if (currentBaseUrl) {
        if (typeof input === "string") {
          if (input.startsWith("/api/") || input === "/api" || input.startsWith("/uploads/")) {
            resolvedUrl = `${currentBaseUrl}${input}`;
          }
        } else if (input instanceof URL) {
          if (input.pathname.startsWith("/api/") || input.pathname.startsWith("/uploads/")) {
            resolvedUrl = new URL(`${currentBaseUrl}${input.pathname}${input.search}`);
          }
        }
      }

      return originalFetch(resolvedUrl, init);
    };

    let patched = false;

    // 1. Try direct assignment
    try {
      (window as any).fetch = patchedFetch;
      patched = true;
    } catch {}

    // 2. If direct assignment is blocked (e.g. read-only getter on window), try Object.defineProperty on window
    if (!patched) {
      try {
        Object.defineProperty(window, "fetch", {
          value: patchedFetch,
          writable: true,
          configurable: true,
        });
        patched = true;
      } catch {}
    }

    // 3. If window is sealed/frozen, try on Window.prototype
    if (!patched && typeof Window !== "undefined" && Window.prototype) {
      try {
        Object.defineProperty(Window.prototype, "fetch", {
          value: patchedFetch,
          writable: true,
          configurable: true,
        });
        patched = true;
      } catch {}
    }
  } catch (err) {
    // Graceful fallback - never throw unhandled exception to client
    console.debug("[apiConfig] Fetch proxy notice:", err);
  }

  const active = getApiBaseUrl();
  if (active) {
    console.info(`[Teachers Pride] Connected to backend API at: ${active}`);
  }
}

// Auto-run safely in browser
if (typeof window !== "undefined") {
  try {
    initApiProxy();
  } catch {}
}
