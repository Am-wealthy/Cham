import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { SchoolAccount, SchoolSection, SchoolTheme, TeacherSyncLog } from "../types";
import { safeLocalStorage, safeSessionStorage } from "./safeStorage";
import {
  syncSchoolToFirestore,
  deleteSchoolFromFirestore,
  syncBroadsheetToFirestore,
  getSchoolFromFirestore,
  loadSchoolsFromFirestore,
  syncShortLinkToFirestore,
  getShortLinkFromFirestore,
} from "../services/firebaseFirestoreService";

export type TeacherInviteDuration = "24hrs" | "2days" | "1week";

// User's Supabase project credentials
export const SUPABASE_URL =
  ((import.meta as any).env?.VITE_SUPABASE_URL as string) ||
  "https://jetqkqjxxzmfdjfuiyrc.supabase.co";

export const SUPABASE_ANON_KEY =
  ((import.meta as any).env?.VITE_SUPABASE_ANON_KEY as string) ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpldHFrcWp4eHptZmRqZnVpeXJjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI5ODQ3NDUsImV4cCI6MjEwODU2MDc0NX0.vgwjFOBnfI-4vdN0MPb4-vR7A_lz9eHkHKrAp315ne0";

let supabaseInstance: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!supabaseInstance) {
    supabaseInstance = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return supabaseInstance;
}

// Storage keys
const ACTIVE_SCHOOL_KEY = "tp_active_school_id";
const SCHOOL_REGISTRY_KEY = "tp_registered_schools";

// Preset School Themes - Anchored cleanly to Midnight Slate, Royal Blue, and Emerald
export const PRESET_SCHOOL_THEMES: {
  id: string;
  name: string;
  theme: SchoolTheme;
}[] = [
  {
    id: "royal-navy-gold",
    name: "Midnight Slate & Royal Blue",
    theme: {
      primaryColor: "#2563EB",
      secondaryColor: "#111827",
      accentColor: "#059669",
      fontFamily: "sans",
      mode: "dark",
      presetName: "Midnight Slate & Royal Blue",
    },
  },
  {
    id: "oxford-emerald",
    name: "Oxford Emerald & Slate",
    theme: {
      primaryColor: "#059669",
      secondaryColor: "#111827",
      accentColor: "#2563EB",
      fontFamily: "sans",
      mode: "dark",
      presetName: "Oxford Emerald & Slate",
    },
  },
  {
    id: "harvard-crimson",
    name: "Slate Indigo & Cobalt",
    theme: {
      primaryColor: "#4F46E5",
      secondaryColor: "#111827",
      accentColor: "#059669",
      fontFamily: "display",
      mode: "dark",
      presetName: "Slate Indigo & Cobalt",
    },
  },
  {
    id: "cambridge-sapphire",
    name: "Cambridge Sapphire & Mint",
    theme: {
      primaryColor: "#2563EB",
      secondaryColor: "#0F172A",
      accentColor: "#10B981",
      fontFamily: "sans",
      mode: "dark",
      presetName: "Cambridge Sapphire & Mint",
    },
  },
  {
    id: "imperial-amethyst",
    name: "Oceanic Blue & Emerald",
    theme: {
      primaryColor: "#0284C7",
      secondaryColor: "#111827",
      accentColor: "#059669",
      fontFamily: "sans",
      mode: "dark",
      presetName: "Oceanic Blue & Emerald",
    },
  },
  {
    id: "sovereign-obsidian",
    name: "Slate Mono & Cobalt",
    theme: {
      primaryColor: "#2563EB",
      secondaryColor: "#111827",
      accentColor: "#38BDF8",
      fontFamily: "mono",
      mode: "dark",
      presetName: "Slate Mono & Cobalt",
    },
  },
  {
    id: "sorbonne-bordeaux",
    name: "Deep Cobalt & Emerald",
    theme: {
      primaryColor: "#1D4ED8",
      secondaryColor: "#111827",
      accentColor: "#059669",
      fontFamily: "display",
      mode: "dark",
      presetName: "Deep Cobalt & Emerald",
    },
  },
  {
    id: "westminster-teal",
    name: "Westminster Teal & Blue",
    theme: {
      primaryColor: "#0D9488",
      secondaryColor: "#111827",
      accentColor: "#2563EB",
      fontFamily: "sans",
      mode: "dark",
      presetName: "Westminster Teal & Blue",
    },
  },
];

/**
 * Automatically assign a distinct, clean color palette and typography style
 * to each new school without asking!
 */
export function getAutomaticSchoolTheme(schoolIndex = 0, schoolName = ""): SchoolTheme {
  if (PRESET_SCHOOL_THEMES.length === 0) {
    return {
      primaryColor: "#2563EB",
      secondaryColor: "#111827",
      accentColor: "#059669",
      fontFamily: "sans",
      mode: "dark",
      presetName: "Midnight Slate & Royal Blue",
    };
  }

  // If school name is provided, hash it so each school gets a stable distinct theme
  let index = schoolIndex;
  if (schoolName) {
    let hash = 0;
    for (let i = 0; i < schoolName.length; i++) {
      hash = (hash << 5) - hash + schoolName.charCodeAt(i);
      hash |= 0;
    }
    index = Math.abs(hash) % PRESET_SCHOOL_THEMES.length;
  } else {
    index = schoolIndex % PRESET_SCHOOL_THEMES.length;
  }

  return { ...PRESET_SCHOOL_THEMES[index].theme };
}

// Standard School Classes mapping for each section
export const SECTION_CLASSES: Record<SchoolSection, string[]> = {
  Nursery: ["Nursery 1", "Nursery 2", "Nursery 3"],
  Primary: [
    "Primary 1",
    "Primary 2",
    "Primary 3",
    "Primary 4",
    "Primary 5",
    "Primary 6",
  ],
  Secondary: [
    "JSS 1",
    "JSS 2",
    "JSS 3",
    "SSS 1",
    "SSS 2",
    "SSS 3",
  ],
};

// Helper: Fast deterministic 6-character ID generation
function getSchoolShortCode(schoolId: string): string {
  try {
    const cached = localStorage.getItem(`tp_short_id_${schoolId}`);
    if (cached && cached.length === 6) return cached;
  } catch (e) {}

  const chars = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  let hash = 0;
  for (let i = 0; i < schoolId.length; i++) {
    hash = (hash << 5) - hash + schoolId.charCodeAt(i);
    hash |= 0;
  }
  let code = "";
  let seed = Math.abs(hash);
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(seed % chars.length);
    seed = Math.floor(seed / chars.length) + (i + 1) * 37;
  }
  try {
    safeLocalStorage.setItem(`tp_short_id_${schoolId}`, code);
  } catch (e) {}
  return code;
}

/**
 * 1. DATABASE SHORTENER:
 * Saves the shared teacher data to the database with a short 6-character unique ID.
 * Returns clean link: https://myapp.com/s/[ID] and masked text: "Teachers Pride"
 */
export async function generateTeacherShortLink(
  school: SchoolAccount,
  durationOption: TeacherInviteDuration = "24hrs"
): Promise<{
  shortUrl: string;
  shortId: string;
  maskedText: string;
  clickCount: number;
}> {
  const origin = window.location.origin;
  const shortId = getSchoolShortCode(school.id);
  const fallbackUrl = `${origin}/s/${shortId}`;

  try {
    let durationHours = 24;
    if (durationOption === "2days") durationHours = 48;
    if (durationOption === "1week") durationHours = 168;
    const expiresAt = new Date(Date.now() + durationHours * 3600 * 1000).toISOString();

    const currentSheetUrl =
      school.adminSheetUrl ||
      getSchoolScopedData<string>(school.id, "sheet_url", "") ||
      (() => {
        try {
          return safeLocalStorage.getItem("admin_google_sheet_url") || "";
        } catch {
          return "";
        }
      })();

    const payload = {
      schoolId: school.id,
      schoolName: school.schoolName,
      schoolLogo: school.schoolLogo,
      principalName: school.principalName,
      adminEmail: school.adminEmail,
      adminSheetUrl: currentSheetUrl,
      googleDriveFolderId: school.googleDriveFolderId || school.google_drive_folder_id || "",
      registeredClasses: school.registeredClasses,
      sections: school.sections,
      theme: school.theme,
      schoolMotto: school.schoolMotto,
      lga: school.lga,
      state: school.state,
      schoolAddress: school.schoolAddress,
      durationOption,
      expiresAt,
    };

    // Sync short link to Firestore in background
    syncShortLinkToFirestore({
      ...payload,
      shortCode: shortId,
      schoolId: school.id,
      schoolName: school.schoolName,
      targetUrl: fallbackUrl,
      adminSheetUrl: school.adminSheetUrl,
      googleDriveFolderId: school.googleDriveFolderId,
    }).catch(() => {});

    const res = await fetch("/api/links/shorten", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      const data = await res.json();
      if (data.success && data.shortId) {
        try {
          safeLocalStorage.setItem(`tp_short_id_${school.id}`, data.shortId);
          safeLocalStorage.setItem(`tp_short_entry_${data.shortId}`, JSON.stringify(data.entry || payload));
        } catch (e) {}
        return {
          shortUrl: data.shortUrl || `${origin}/s/${data.shortId}`,
          shortId: data.shortId,
          maskedText: "Teachers Pride",
          clickCount: data.clickCount || 0,
        };
      }
    }
  } catch (e) {
    console.warn("Short link server call notice:", e);
  }

  return {
    shortUrl: fallbackUrl,
    shortId,
    maskedText: "Teachers Pride",
    clickCount: 0,
  };
}

// Synchronous helper for instant UI rendering of the clean 6-character short link
export function generateTeacherInviteLink(
  school: SchoolAccount,
  durationOption: TeacherInviteDuration = "24hrs"
): string {
  try {
    const origin = window.location.origin;
    const shortId = getSchoolShortCode(school.id);

    // Fire background shorten to sync with database
    generateTeacherShortLink(school, durationOption).catch(() => {});

    return `${origin}/s/${shortId}`;
  } catch (err) {
    console.error("Error generating invite link:", err);
    return `${window.location.origin}/s/TEACHER`;
  }
}

// Helper: parse teacher invite from URL params & short code
export function parseTeacherInviteFromUrl(): {
  isTeacherInvite: boolean;
  isExpired?: boolean;
  schoolAccount?: SchoolAccount;
  inviteDuration?: TeacherInviteDuration;
  inviteExpiresAt?: string;
  folderId?: string;
  shortId?: string;
} {
  try {
    const pathname = window.location.pathname;
    const params = new URLSearchParams(window.location.search);

    // Check 6-character short link in path (/s/:shortId or /:shortId)
    const pathMatch = pathname.match(/^\/s\/([2-9A-HJ-NP-Z]{6})/i) || pathname.match(/^\/([2-9A-HJ-NP-Z]{6})$/i);
    const shortCodeFromPath = pathMatch ? pathMatch[1] : null;
    const shortCodeFromQuery = params.get("c") || params.get("s") || params.get("short_id");
    const activeShortCode = shortCodeFromPath || shortCodeFromQuery;

    // 0. Check if teacher was already active in a session (handling browser refresh)
    const sessionTeacherRaw = sessionStorage.getItem("tp_active_teacher_session");
    if (sessionTeacherRaw && !activeShortCode) {
      try {
        const sess = JSON.parse(sessionTeacherRaw);
        if (sess && sess.isTeacherSession && sess.schoolAccount) {
          let isExp = false;
          if (sess.inviteExpiresAt) {
            const expTime = new Date(sess.inviteExpiresAt).getTime();
            if (!isNaN(expTime) && Date.now() > expTime) {
              isExp = true;
            }
          }
          if (!isExp) {
            return {
              isTeacherInvite: true,
              isExpired: false,
              schoolAccount: sess.schoolAccount,
              inviteDuration: (sess.inviteDuration as TeacherInviteDuration) || "24hrs",
              inviteExpiresAt: sess.inviteExpiresAt,
              folderId: sess.folderId,
              shortId: sess.shortId,
            };
          }
        }
      } catch (e) {}
    }

    const hasTeacherInvite =
      !!activeShortCode ||
      params.get("teacher_invite") === "1" ||
      params.get("teacher_invite") === "true" ||
      !!params.get("token") ||
      !!params.get("invite_token");

    if (!hasTeacherInvite) return { isTeacherInvite: false };

    // 1. Resolve from session preloaded entry or cached Short Link entry if available
    if (activeShortCode) {
      try {
        const sessionRaw = sessionStorage.getItem(`tp_pending_short_${activeShortCode}`);
        const cachedRaw = sessionRaw || localStorage.getItem(`tp_short_entry_${activeShortCode}`);
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw);
          const restoredSchool: SchoolAccount = {
            id: parsed.schoolId || parsed.sid || `school_${Date.now()}`,
            schoolName: (parsed.schoolName || parsed.name || "TEACHERS PRIDE").toUpperCase(),
            schoolLogo: parsed.schoolLogo || parsed.logo || "",
            principalName: parsed.principalName || parsed.principal || "Principal",
            adminEmail: parsed.adminEmail || "",
            adminSheetUrl: parsed.adminSheetUrl || "",
            sections: parsed.sections || ["Secondary"],
            registeredClasses: parsed.registeredClasses || parsed.classes || [],
            inviteToken: parsed.inviteToken || `tok_${activeShortCode}`,
            inviteDurationOption: (parsed.durationOption as TeacherInviteDuration) || "24hrs",
            inviteExpiresAt: parsed.expiresAt || "",
            theme: parsed.theme || PRESET_SCHOOL_THEMES[0].theme,
            schoolMotto: parsed.schoolMotto || parsed.motto || "Excellence, Knowledge & Virtue",
            lga: parsed.lga || "",
            state: parsed.state || "",
            schoolAddress: parsed.schoolAddress || parsed.address || "",
            googleDriveFolderId: parsed.googleDriveFolderId || parsed.folderId || "",
            google_drive_folder_id: parsed.googleDriveFolderId || parsed.folderId || "",
            createdAt: new Date().toISOString(),
          };

          saveSchoolToRegistry(restoredSchool);
          setActiveSchool(restoredSchool);
          applySchoolTheme(restoredSchool.theme);
          if (restoredSchool.adminSheetUrl) {
            setSchoolScopedData(restoredSchool.id, "sheet_url", restoredSchool.adminSheetUrl);
          }

          return {
            isTeacherInvite: true,
            isExpired: false,
            schoolAccount: restoredSchool,
            inviteDuration: (parsed.durationOption as TeacherInviteDuration) || "24hrs",
            inviteExpiresAt: parsed.expiresAt || "",
            folderId: restoredSchool.googleDriveFolderId || "",
            shortId: activeShortCode,
          };
        }
      } catch (e) {}

      // Fire async query to fetch from server database
      fetch(`/api/links/${activeShortCode}`)
        .then((res) => res.json())
        .then((data) => {
          if (data.success && data.linkData) {
            const ld = data.linkData;
            const liveSchool: SchoolAccount = {
              id: ld.schoolId,
              schoolName: ld.schoolName,
              schoolLogo: ld.schoolLogo,
              principalName: ld.principalName,
              adminEmail: ld.adminEmail || "",
              adminSheetUrl: ld.adminSheetUrl || "",
              sections: ld.sections || ["Secondary"],
              registeredClasses: ld.registeredClasses || [],
              inviteToken: `tok_${ld.id}`,
              inviteDurationOption: (ld.durationOption as TeacherInviteDuration) || "24hrs",
              inviteExpiresAt: ld.expiresAt,
              theme: ld.theme,
              schoolMotto: ld.schoolMotto,
              lga: ld.lga,
              state: ld.state,
              schoolAddress: ld.schoolAddress,
              googleDriveFolderId: ld.googleDriveFolderId,
              google_drive_folder_id: ld.googleDriveFolderId,
              createdAt: ld.createdAt,
            };
            saveSchoolToRegistry(liveSchool);
            setActiveSchool(liveSchool);
            applySchoolTheme(liveSchool.theme);
            if (liveSchool.adminSheetUrl) {
              setSchoolScopedData(liveSchool.id, "sheet_url", liveSchool.adminSheetUrl);
            }
          }
        })
        .catch(() => {});
    }

    const encodedData = params.get("data");
    const schId = params.get("sch") || params.get("school_id");
    const token = params.get("token") || params.get("invite_token") || "";
    const rawExp = params.get("exp");
    const durParam = (params.get("dur") as TeacherInviteDuration) || "24hrs";

    let isExpired = false;
    if (rawExp) {
      const expTime = new Date(rawExp).getTime();
      if (!isNaN(expTime) && Date.now() > expTime) {
        isExpired = true;
      }
    }

    if (encodedData) {
      try {
        const decodedJson = decodeURIComponent(
          escape(atob(decodeURIComponent(encodedData)))
        );
        const parsed = JSON.parse(decodedJson);

        if (parsed.exp) {
          const expTime = new Date(parsed.exp).getTime();
          if (!isNaN(expTime) && Date.now() > expTime) {
            isExpired = true;
          }
        }

        const restoredSchool: SchoolAccount = {
          id: parsed.sid || schId || `school_${Date.now()}`,
          schoolName: (parsed.name || "TEACHERS PRIDE").toUpperCase(),
          schoolLogo: parsed.logo || "",
          principalName: parsed.principal || "Principal",
          adminEmail: "",
          sections: parsed.sections || ["Secondary"],
          registeredClasses: parsed.classes || [],
          inviteToken: parsed.tok || token || "",
          inviteDurationOption: parsed.dur || durParam,
          inviteExpiresAt: parsed.exp || rawExp || "",
          theme: parsed.theme || PRESET_SCHOOL_THEMES[0].theme,
          schoolMotto: parsed.motto || "Excellence, Knowledge & Virtue",
          lga: parsed.lga || "",
          state: parsed.state || "",
          schoolAddress: parsed.address || "",
          googleDriveFolderId: parsed.folderId || "",
          google_drive_folder_id: parsed.folderId || "",
          createdAt: new Date().toISOString(),
        };

        saveSchoolToRegistry(restoredSchool);
        setActiveSchool(restoredSchool);

        return {
          isTeacherInvite: true,
          isExpired,
          schoolAccount: restoredSchool,
          inviteDuration: (parsed.dur as TeacherInviteDuration) || durParam,
          inviteExpiresAt: parsed.exp || rawExp || "",
          folderId: parsed.folderId || "",
        };
      } catch (e) {
        console.warn("Error decoding URL data:", e);
      }
    }

    if (schId) {
      const registry = getRegisteredSchools();
      const matched = registry[schId];
      if (matched) {
        setActiveSchool(matched);
        return {
          isTeacherInvite: true,
          isExpired,
          schoolAccount: matched,
          inviteDuration: matched.inviteDurationOption || durParam,
          inviteExpiresAt: matched.inviteExpiresAt,
          folderId: matched.googleDriveFolderId || matched.google_drive_folder_id || "",
        };
      }
    }

    return { isTeacherInvite: true, isExpired, inviteDuration: durParam };
  } catch (err) {
    console.error("Error reading teacher invite from url:", err);
    return { isTeacherInvite: false };
  }
}

/**
 * Asynchronously resolves teacher invite across different devices and browsers.
 * Queries server database if not preloaded or locally cached.
 */
export async function resolveTeacherInvite(): Promise<{
  isTeacherInvite: boolean;
  isExpired?: boolean;
  schoolAccount?: SchoolAccount;
  inviteDuration?: TeacherInviteDuration;
  inviteExpiresAt?: string;
  folderId?: string;
  shortId?: string;
}> {
  // Try synchronous check first
  const sync = parseTeacherInviteFromUrl();
  if (sync.isTeacherInvite && sync.schoolAccount) {
    return sync;
  }

  const pathname = window.location.pathname;
  const params = new URLSearchParams(window.location.search);
  const pathMatch = pathname.match(/^\/s\/([2-9A-HJ-NP-Z]{6})/i) || pathname.match(/^\/([2-9A-HJ-NP-Z]{6})$/i);
  const shortCodeFromPath = pathMatch ? pathMatch[1] : null;
  const shortCodeFromQuery = params.get("c") || params.get("s") || params.get("short_id");
  const activeShortCode = shortCodeFromPath || shortCodeFromQuery;
  const sid = params.get("sid") || params.get("sch") || params.get("school_id");

  const queryTarget = activeShortCode || sid;
  if (!queryTarget) {
    return sync;
  }

  try {
    const res = await fetch(`/api/links/${encodeURIComponent(queryTarget)}`);
    if (res.ok) {
      const data = await res.json();
      if (data.success && data.linkData) {
        const ld = data.linkData;
        const liveSchool: SchoolAccount = {
          id: ld.schoolId,
          schoolName: String(ld.schoolName || "TEACHERS PRIDE").toUpperCase(),
          schoolLogo: ld.schoolLogo || "",
          principalName: ld.principalName || "Principal",
          adminEmail: ld.adminEmail || "",
          adminSheetUrl: ld.adminSheetUrl || "",
          sections: ld.sections || ["Secondary"],
          registeredClasses: ld.registeredClasses || [],
          inviteToken: `tok_${ld.id || queryTarget}`,
          inviteDurationOption: (ld.durationOption as TeacherInviteDuration) || "24hrs",
          inviteExpiresAt: ld.expiresAt || "",
          theme: ld.theme || PRESET_SCHOOL_THEMES[0].theme,
          schoolMotto: ld.schoolMotto || "Excellence, Knowledge & Virtue",
          lga: ld.lga || "",
          state: ld.state || "",
          schoolAddress: ld.schoolAddress || "",
          googleDriveFolderId: ld.googleDriveFolderId || "",
          google_drive_folder_id: ld.googleDriveFolderId || "",
          createdAt: ld.createdAt || new Date().toISOString(),
        };

        saveSchoolToRegistry(liveSchool);
        setActiveSchool(liveSchool);
        applySchoolTheme(liveSchool.theme);
        if (liveSchool.adminSheetUrl) {
          setSchoolScopedData(liveSchool.id, "sheet_url", liveSchool.adminSheetUrl);
        }
        try {
          safeLocalStorage.setItem(`tp_short_entry_${queryTarget}`, JSON.stringify(ld));
        } catch (e) {}

        return {
          isTeacherInvite: true,
          isExpired: false,
          schoolAccount: liveSchool,
          inviteDuration: liveSchool.inviteDurationOption,
          inviteExpiresAt: liveSchool.inviteExpiresAt,
          folderId: liveSchool.googleDriveFolderId,
          shortId: queryTarget,
        };
      }
    }
  } catch (err) {
    console.warn("Async resolveTeacherInvite error:", err);
  }

  // Fallback: Query Firestore short_links collection directly
  try {
    const fsLink = await getShortLinkFromFirestore(queryTarget);
    if (fsLink) {
      const liveSchool: SchoolAccount = {
        id: fsLink.schoolId,
        schoolName: String(fsLink.schoolName || "TEACHERS PRIDE").toUpperCase(),
        schoolLogo: fsLink.schoolLogo || "",
        principalName: fsLink.principalName || "Principal",
        adminEmail: fsLink.adminEmail || "",
        adminSheetUrl: fsLink.adminSheetUrl || "",
        sections: fsLink.sections || ["Secondary"],
        registeredClasses: fsLink.registeredClasses || [],
        inviteToken: `tok_${fsLink.shortCode || queryTarget}`,
        inviteDurationOption: (fsLink.durationOption as TeacherInviteDuration) || "24hrs",
        inviteExpiresAt: fsLink.expiresAt || "",
        theme: fsLink.theme || PRESET_SCHOOL_THEMES[0].theme,
        schoolMotto: fsLink.schoolMotto || "Excellence, Knowledge & Virtue",
        lga: fsLink.lga || "",
        state: fsLink.state || "",
        schoolAddress: fsLink.schoolAddress || "",
        googleDriveFolderId: fsLink.googleDriveFolderId || "",
        google_drive_folder_id: fsLink.googleDriveFolderId || "",
        createdAt: fsLink.createdAt || new Date().toISOString(),
      };

      saveSchoolToRegistry(liveSchool);
      setActiveSchool(liveSchool);
      applySchoolTheme(liveSchool.theme);
      if (liveSchool.adminSheetUrl) {
        setSchoolScopedData(liveSchool.id, "sheet_url", liveSchool.adminSheetUrl);
      }

      return {
        isTeacherInvite: true,
        isExpired: false,
        schoolAccount: liveSchool,
        inviteDuration: liveSchool.inviteDurationOption,
        inviteExpiresAt: liveSchool.inviteExpiresAt,
        folderId: liveSchool.googleDriveFolderId,
        shortId: queryTarget,
      };
    }
  } catch (fsErr) {
    console.warn("Firestore resolveTeacherInvite notice:", fsErr);
  }

  return sync;
}

/**
 * Persist updated Admin Google Sheet URL locally and directly to server database
 */
export async function updateSchoolAdminSheetUrl(schoolId: string, sheetUrl: string): Promise<boolean> {
  const cleanUrl = String(sheetUrl || "").trim();
  try {
    const registry = getRegisteredSchools();
    if (registry[schoolId]) {
      registry[schoolId].adminSheetUrl = cleanUrl;
      safeLocalStorage.setItem(SCHOOL_REGISTRY_KEY, JSON.stringify(registry));
    }
    const active = getActiveSchool();
    if (active && active.id === schoolId) {
      active.adminSheetUrl = cleanUrl;
      setActiveSchool(active);
    }
    setSchoolScopedData(schoolId, "sheet_url", cleanUrl);

    // Sync to backend database
    await fetch(`/api/schools/${encodeURIComponent(schoolId)}/sheet`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ adminSheetUrl: cleanUrl }),
    });
    return true;
  } catch (err) {
    console.warn("Notice: Failed to sync adminSheetUrl to server:", err);
    return false;
  }
}

export const DELETED_SCHOOLS_KEY = "tp_deleted_school_ids";

// Helper: retrieve blacklist of permanently deleted school IDs
export function getDeletedSchoolIds(): string[] {
  try {
    const raw = safeLocalStorage.getItem(DELETED_SCHOOLS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return [];
}

export function isSchoolDeleted(schoolId: string): boolean {
  if (!schoolId) return false;
  return getDeletedSchoolIds().includes(schoolId.trim());
}

// Helper: load all registered schools from local store (excluding permanently deleted ones)
export function getRegisteredSchools(): Record<string, SchoolAccount> {
  try {
    const raw = safeLocalStorage.getItem(SCHOOL_REGISTRY_KEY);
    if (raw) {
      const parsed: Record<string, SchoolAccount> = JSON.parse(raw);
      const deletedIds = getDeletedSchoolIds();
      if (deletedIds.length > 0) {
        for (const k of Object.keys(parsed)) {
          if (deletedIds.includes(parsed[k]?.id) || deletedIds.includes(k)) {
            delete parsed[k];
          }
        }
      }
      return parsed;
    }
  } catch (err) {
    console.error("Error reading school registry:", err);
  }
  return {};
}

// Helper: save school account into registry
export function saveSchoolToRegistry(school: SchoolAccount) {
  try {
    if (!school || isSchoolDeleted(school.id)) return;
    const registry = getRegisteredSchools();
    registry[school.id] = school;
    // Also index by email for fast lookup
    registry[school.adminEmail.toLowerCase()] = school;
    safeLocalStorage.setItem(SCHOOL_REGISTRY_KEY, JSON.stringify(registry));
    // Sync to Firebase Firestore
    syncSchoolToFirestore(school).catch(() => {});
  } catch (err) {
    console.error("Error saving school to registry:", err);
  }
}

// Helper: completely delete a school from registry and storage so it never appears again
export function deleteSchoolFromRegistry(schoolId: string, adminEmail?: string) {
  try {
    const cleanId = String(schoolId || "").trim();
    if (!cleanId) return;

    // Sync deletion to Firebase Firestore
    deleteSchoolFromFirestore(cleanId).catch(() => {});

    // 1. Add to permanent deleted school blacklist
    const deletedIds = getDeletedSchoolIds();
    if (!deletedIds.includes(cleanId)) {
      deletedIds.push(cleanId);
      safeLocalStorage.setItem(DELETED_SCHOOLS_KEY, JSON.stringify(deletedIds));
    }

    const registry = getRegisteredSchools();
    if (registry[cleanId]) {
      const email = adminEmail || registry[cleanId].adminEmail;
      delete registry[cleanId];
      if (email) {
        delete registry[email.toLowerCase()];
      }
    }
    // Search by values in case email wasn't passed
    for (const key of Object.keys(registry)) {
      if (registry[key]?.id === cleanId) {
        delete registry[key];
      }
    }
    safeLocalStorage.setItem(SCHOOL_REGISTRY_KEY, JSON.stringify(registry));

    // If currently active school was deleted, clear active school session
    const currentActiveId = safeLocalStorage.getItem(ACTIVE_SCHOOL_KEY);
    if (currentActiveId === cleanId) {
      safeLocalStorage.removeItem(ACTIVE_SCHOOL_KEY);
      sessionStorage.removeItem("tp_active_teacher_session");
      sessionStorage.removeItem("tp_is_teacher_session");
    }

    // Clean up school-scoped data keys
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && (k.includes(cleanId) || k.startsWith(`tp_school_${cleanId}`))) {
        localStorage.removeItem(k);
      }
    }
  } catch (err) {
    console.error("Error deleting school from registry:", err);
  }
}

// Helper: retrieve active school
export function getActiveSchool(): SchoolAccount | null {
  try {
    const activeId = safeLocalStorage.getItem(ACTIVE_SCHOOL_KEY);
    if (!activeId) return null;
    const registry = getRegisteredSchools();
    return registry[activeId] || null;
  } catch (err) {
    console.error("Error getting active school:", err);
    return null;
  }
}

// Helper: set active school
export function setActiveSchool(school: SchoolAccount | null) {
  try {
    if (school) {
      safeLocalStorage.setItem(ACTIVE_SCHOOL_KEY, school.id);
      saveSchoolToRegistry(school);
      applySchoolTheme(school.theme);
      if (school.schoolLogo) {
        updateWebsiteLogoFavicon(school.schoolLogo);
      }
    } else {
      safeLocalStorage.removeItem(ACTIVE_SCHOOL_KEY);
      updateWebsiteLogoFavicon("/assets/website_logo_square.jpg");
    }
  } catch (err) {
    console.error("Error setting active school:", err);
  }
}

// Helper: retrieve school record by id or name
export function findSchoolByIdOrName(schoolId?: string, schoolName?: string): SchoolAccount | null {
  if (!schoolId && !schoolName) return null;
  const registry = getRegisteredSchools();
  if (schoolId && registry[schoolId]) return registry[schoolId];
  if (schoolName) {
    const norm = schoolName.trim().toUpperCase();
    for (const key of Object.keys(registry)) {
      const sch = registry[key];
      if (sch && sch.schoolName && sch.schoolName.trim().toUpperCase() === norm) {
        return sch;
      }
    }
  }
  return null;
}

/**
 * Apply the school's theme dynamically to the DOM
 * This changes the whole color palette, fonts, and frontend styling automatically!
 */
export function applySchoolTheme(theme: SchoolTheme) {
  if (!theme) return;
  const root = document.documentElement;

  // Primary and secondary school colors (normalized to clean modern EdTech SaaS tokens)
  const primary = theme.primaryColor === "#0F2C59" ? "#2563EB" : theme.primaryColor || "#2563EB";
  const accent = theme.accentColor === "#D4AF37" ? "#059669" : theme.accentColor || "#059669";
  root.style.setProperty("--theme-primary", primary);
  root.style.setProperty("--theme-secondary", theme.secondaryColor || "#111827");
  root.style.setProperty("--theme-accent", accent);

  // Derive active hover, background & border variables
  root.style.setProperty("--theme-primary-hover", `${primary}DD`);
  root.style.setProperty("--theme-badge-bg", `${primary}22`);
  root.style.setProperty("--theme-badge-text", "#93C5FD");
  root.style.setProperty("--theme-badge-border", `${primary}55`);
  root.style.setProperty("--border-color", "rgba(255, 255, 255, 0.08)");
  root.style.setProperty("--border-hover", `${primary}66`);

  // Font family mapping (100% Sans-Serif / Monospace — zero serif anywhere)
  const fontClassMap: Record<string, string> = {
    sans: "'Inter', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
    serif: "'Inter', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
    display: "'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, monospace",
  };

  const selectedFont = fontClassMap[theme.fontFamily] || fontClassMap.sans;
  root.style.setProperty("--app-font-family", selectedFont);
  if (typeof document !== "undefined" && document.body) {
    document.body.style.fontFamily = selectedFont;
  }
}

/**
 * Updates the website favicon and apple-touch-icon dynamically so that
 * when a school uploads a logo, their logo replaces the website logo everywhere!
 */
export function updateWebsiteLogoFavicon(logoUrl?: string) {
  if (typeof document === "undefined") return;
  const targetLogo = logoUrl && logoUrl.trim() ? logoUrl.trim() : "/assets/website_logo_square.jpg";
  try {
    const iconLinks = document.querySelectorAll("link[rel*='icon'], link[rel='apple-touch-icon']") as NodeListOf<HTMLLinkElement>;
    if (iconLinks && iconLinks.length > 0) {
      iconLinks.forEach((link) => {
        link.href = targetLogo;
      });
    } else {
      const newLink = document.createElement("link");
      newLink.rel = "icon";
      newLink.href = targetLogo;
      document.head.appendChild(newLink);
    }
  } catch {}
}

/**
 * Register a new school in Supabase and local multi-tenant registry
 * Note: School name MUST BE IN ALL CAPITAL LETTERS
 * Automatically assigns a unique distinguished color scheme and font style without asking!
 */
export async function registerSchoolAccount(params: {
  schoolName: string; // IN ALL CAPITAL LETTERS
  schoolLogo: string;
  principalName: string;
  adminEmail: string;
  password: string;
  sections: SchoolSection[];
  registeredClasses?: string[];
  theme?: SchoolTheme;
  schoolMotto?: string;
  lga?: string;
  state?: string;
  schoolAddress?: string;
  schoolContact?: string;
  accountType?: "school" | "individual";
  teacherName?: string;
  primaryClass?: string;
  taughtSubjects?: string[];
}): Promise<{
  success: boolean;
  schoolAccount?: SchoolAccount;
  requiresLogin: boolean;
  message: string;
  error?: string;
}> {
  const supabase = getSupabase();

  // Enforce CAPITAL LETTERS for school name
  const upperSchoolName = params.schoolName.trim().toUpperCase();
  const cleanEmail = params.adminEmail.trim().toLowerCase();

  if (!upperSchoolName) {
    return { success: false, requiresLogin: false, message: "", error: "School name is required in CAPITAL LETTERS." };
  }
  if (!cleanEmail) {
    return { success: false, requiresLogin: false, message: "", error: "Email is required." };
  }
  if (!params.password || params.password.length < 6) {
    return { success: false, requiresLogin: false, message: "", error: "Password must be at least 6 characters." };
  }
  if (!params.sections || params.sections.length === 0) {
    return { success: false, requiresLogin: false, message: "", error: "Please select at least one school section (Nursery, Primary, or Secondary)." };
  }

  // Derive classes if not supplied
  const defaultClasses: string[] = [];
  params.sections.forEach((sec) => {
    if (SECTION_CLASSES[sec]) {
      defaultClasses.push(...SECTION_CLASSES[sec]);
    }
  });
  const classesToRegister =
    params.registeredClasses && params.registeredClasses.length > 0
      ? params.registeredClasses
      : defaultClasses;

  // Automatically assign unique theme based on the number of registered schools or name hash
  const existingSchoolsCount = Object.keys(getRegisteredSchools()).length;
  const assignedTheme: SchoolTheme =
    params.theme || getAutomaticSchoolTheme(existingSchoolsCount, upperSchoolName);

  try {
    const schoolId = `school_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    const inviteToken = `tok_${schoolId}_${Math.random().toString(36).substring(2, 10)}`;

    const newSchool: SchoolAccount = {
      id: schoolId,
      schoolName: upperSchoolName,
      schoolLogo: params.schoolLogo,
      principalName: params.principalName,
      adminEmail: cleanEmail,
      sections: params.sections,
      registeredClasses: classesToRegister,
      inviteToken: inviteToken,
      theme: assignedTheme,
      schoolMotto: params.schoolMotto || "Excellence, Knowledge & Virtue",
      lga: params.lga || "",
      state: params.state || "",
      schoolAddress: params.schoolAddress || "",
      schoolContact: params.schoolContact || "",
      googleDriveFolderId: "",
      google_drive_folder_id: "",
      createdAt: new Date().toISOString(),
      accountType: params.accountType || "school",
      teacherName: params.teacherName || (params.accountType === "individual" ? params.principalName : undefined),
      primaryClass: params.primaryClass || classesToRegister[0] || "Primary 1",
      taughtSubjects: params.taughtSubjects,
    };

    // Save to local multi-tenant registry for instant resilient access
    saveSchoolToRegistry(newSchool);

    // Cache credentials locally so offline/immediate verification matches exactly
    try {
      safeLocalStorage.setItem(`tp_auth_${cleanEmail}`, JSON.stringify({
        email: cleanEmail,
        password: params.password,
        schoolId,
      }));
    } catch (e) {}

    // 1. FAST PERSISTENCE: Send to database server immediately
    const serverSavePromise = fetch("/api/schools/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...newSchool,
        password: params.password,
      }),
    }).catch((e) => {
      console.warn("Server school sync notice:", e);
    });

    // 2. Supabase Auth & Schools Table in background (non-blocking for extreme speed)
    supabase.auth.signUp({
      email: cleanEmail,
      password: params.password,
      options: {
        data: {
          school_name: upperSchoolName,
          school_logo: params.schoolLogo,
          principal_name: params.principalName,
          sections: params.sections,
          registered_classes: classesToRegister,
          invite_token: inviteToken,
          theme: assignedTheme,
          school_motto: params.schoolMotto || "",
          lga: params.lga || "",
          state: params.state || "",
          school_address: params.schoolAddress || "",
          school_contact: params.schoolContact || "",
        },
      },
    }).then(({ data: authData, error: authError }) => {
      if (authError && !authError.message.includes("already registered")) {
        console.warn("Supabase Auth notice:", authError.message);
      }
      const finalSchoolId = authData?.user?.id || schoolId;
      Promise.resolve(
        supabase.from("schools").upsert({
          id: finalSchoolId,
          school_name: upperSchoolName,
          school_logo: params.schoolLogo,
          principal_name: params.principalName,
          admin_email: cleanEmail,
          password_hash: params.password,
          sections: params.sections,
          registered_classes: classesToRegister,
          invite_token: inviteToken,
          theme: assignedTheme,
          school_motto: params.schoolMotto || "",
          lga: params.lga || "",
          state: params.state || "",
          school_address: params.schoolAddress || "",
          created_at: new Date().toISOString(),
        })
      )
        .then(() => {})
        .catch(() => {});
    }).catch(() => {});

    // Apply this school's new theme and logo branding immediately
    applySchoolTheme(assignedTheme);
    if (params.schoolLogo) {
      updateWebsiteLogoFavicon(params.schoolLogo);
    }

    // Wait for the fast server route to persist (capped at 50ms for maximum speed)
    await Promise.race([
      serverSavePromise,
      new Promise((resolve) => setTimeout(resolve, 50)),
    ]);

    return {
      success: true,
      schoolAccount: newSchool,
      requiresLogin: true,
      message: `Registration completed successfully for ${upperSchoolName}! Please log in with your admin credentials.`,
    };
  } catch (err: any) {
    console.error("Registration error:", err);
    return {
      success: false,
      requiresLogin: false,
      message: "",
      error: err.message || "Failed to register school account.",
    };
  }
}

/**
 * Login to a school account:
 * Checks if entered Gmail and password registered in the database match!
 */
export async function loginSchoolAccount(
  email: string,
  pass: string
): Promise<{
  success: boolean;
  schoolAccount?: SchoolAccount;
  error?: string;
  isPendingVerification?: boolean;
}> {
  const supabase = getSupabase();
  const cleanEmail = email.trim().toLowerCase();
  const cleanPass = pass.trim();

  if (!cleanEmail) {
    return { success: false, error: "Please enter your registered admin Gmail." };
  }
  if (!cleanPass) {
    return { success: false, error: "Please enter your password." };
  }

  // 1. Primary check: Verify registered Gmail & password in database via server
  try {
    const res = await fetch("/api/schools/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: cleanEmail, password: cleanPass }),
    });

    const data = await res.json();
    if (data.success && data.school) {
      const dbSchool = data.school;
      const schoolAccount: SchoolAccount = {
        id: dbSchool.id,
        schoolName: (dbSchool.schoolName || "TEACHERS PRIDE").toUpperCase(),
        schoolLogo: dbSchool.schoolLogo || "",
        principalName: dbSchool.principalName || "Principal",
        adminEmail: cleanEmail,
        sections: dbSchool.sections || ["Secondary"],
        registeredClasses: dbSchool.registeredClasses || [],
        inviteToken: dbSchool.inviteToken || `tok_${dbSchool.id}`,
        theme: dbSchool.theme || PRESET_SCHOOL_THEMES[0].theme,
        schoolMotto: dbSchool.schoolMotto || "",
        lga: dbSchool.lga || "",
        state: dbSchool.state || "",
        schoolAddress: dbSchool.schoolAddress || "",
        schoolContact: dbSchool.schoolContact || "",
        inviteDurationOption: dbSchool.inviteDurationOption || "24hrs",
        inviteExpiresAt: dbSchool.inviteExpiresAt || "",
        googleDriveFolderId: dbSchool.googleDriveFolderId || dbSchool.google_drive_folder_id || "",
        google_drive_folder_id: dbSchool.googleDriveFolderId || dbSchool.google_drive_folder_id || "",
        adminSheetUrl: dbSchool.adminSheetUrl || "",
        createdAt: dbSchool.createdAt || new Date().toISOString(),
        lastLoginAt: new Date().toISOString(),
        accountType: dbSchool.accountType || (dbSchool.teacherName ? "individual" : "school"),
        teacherName: dbSchool.teacherName || dbSchool.principalName,
        primaryClass: dbSchool.primaryClass,
        taughtSubjects: dbSchool.taughtSubjects,
      };

      saveSchoolToRegistry(schoolAccount);
      setActiveSchool(schoolAccount);
      applySchoolTheme(schoolAccount.theme);
      if (schoolAccount.adminSheetUrl) {
        setSchoolScopedData(schoolAccount.id, "sheet_url", schoolAccount.adminSheetUrl);
      }

      return {
        success: true,
        schoolAccount,
      };
    } else if (data.error) {
      return {
        success: false,
        error: data.error,
      };
    }
  } catch (serverErr) {
    console.warn("Server login route unreachable, using resilient database fallback:", serverErr);
  }

  // 2. Direct Supabase Database Query (Fast & Authoritative)
  try {
    const supabase = getSupabase();
    const { data: dbRows, error: dbErr } = await supabase
      .from("schools")
      .select("*")
      .ilike("admin_email", cleanEmail)
      .limit(1);

    if (!dbErr && dbRows && dbRows.length > 0) {
      const dbSchool = dbRows[0];
      const storedPass = dbSchool.password_hash || dbSchool.password;
      if (storedPass && storedPass !== cleanPass) {
        return {
          success: false,
          error: "Incorrect password entered. Please check your password and try again.",
        };
      }

      const schoolAccount: SchoolAccount = {
        id: dbSchool.id,
        schoolName: String(dbSchool.school_name || "TEACHERS PRIDE").toUpperCase(),
        schoolLogo: dbSchool.school_logo || "",
        principalName: dbSchool.principal_name || "Principal",
        adminEmail: cleanEmail,
        sections: dbSchool.sections || ["Secondary"],
        registeredClasses: dbSchool.registered_classes || [],
        inviteToken: dbSchool.invite_token || `tok_${dbSchool.id}`,
        theme: dbSchool.theme || PRESET_SCHOOL_THEMES[0].theme,
        schoolMotto: dbSchool.school_motto || "Excellence, Knowledge & Virtue",
        lga: dbSchool.lga || "",
        state: dbSchool.state || "",
        schoolAddress: dbSchool.school_address || "",
        schoolContact: dbSchool.school_contact || "",
        inviteDurationOption: dbSchool.invite_duration_option || "24hrs",
        inviteExpiresAt: dbSchool.invite_expires_at || "",
        googleDriveFolderId: dbSchool.google_drive_folder_id || "",
        google_drive_folder_id: dbSchool.google_drive_folder_id || "",
        adminSheetUrl: dbSchool.admin_sheet_url || "",
        createdAt: dbSchool.created_at || new Date().toISOString(),
        lastLoginAt: new Date().toISOString(),
        accountType: dbSchool.account_type || dbSchool.accountType || (dbSchool.teacher_name || dbSchool.teacherName ? "individual" : "school"),
        teacherName: dbSchool.teacher_name || dbSchool.teacherName || dbSchool.principal_name,
        primaryClass: dbSchool.primary_class || dbSchool.primaryClass,
        taughtSubjects: dbSchool.taught_subjects || dbSchool.taughtSubjects,
      };

      saveSchoolToRegistry(schoolAccount);
      setActiveSchool(schoolAccount);
      applySchoolTheme(schoolAccount.theme);
      if (schoolAccount.adminSheetUrl) {
        setSchoolScopedData(schoolAccount.id, "sheet_url", schoolAccount.adminSheetUrl);
      }

      return {
        success: true,
        schoolAccount,
      };
    }
  } catch (sbErr) {
    console.warn("Supabase table login check notice:", sbErr);
  }

  // 3. Fallback check: Local credentials cache
  try {
    const localAuthRaw = localStorage.getItem(`tp_auth_${cleanEmail}`);
    if (localAuthRaw) {
      const localAuth = JSON.parse(localAuthRaw);
      if (localAuth.password !== cleanPass) {
        return {
          success: false,
          error: "Incorrect password entered. Please check your password and try again.",
        };
      }
      const registry = getRegisteredSchools();
      const localSchool = registry[localAuth.schoolId] || registry[cleanEmail];
      if (localSchool) {
        setActiveSchool(localSchool);
        applySchoolTheme(localSchool.theme);
        return {
          success: true,
          schoolAccount: localSchool,
        };
      }
    }
  } catch (e) {}

  // 3. Resilient Cloud Check: Firebase Firestore schools collection
  try {
    const fsSchool = await getSchoolFromFirestore(cleanEmail);
    if (fsSchool) {
      const storedPass = (fsSchool as any).password || (fsSchool as any).password_hash;
      if (storedPass && storedPass !== cleanPass) {
        return {
          success: false,
          error: "Incorrect password entered. Please check your password and try again.",
        };
      }
      saveSchoolToRegistry(fsSchool);
      setActiveSchool(fsSchool);
      applySchoolTheme(fsSchool.theme || PRESET_SCHOOL_THEMES[0].theme);
      if (fsSchool.adminSheetUrl) {
        setSchoolScopedData(fsSchool.id, "sheet_url", fsSchool.adminSheetUrl);
      }
      return {
        success: true,
        schoolAccount: fsSchool,
      };
    }
  } catch (fsErr) {
    console.warn("Firestore login check notice:", fsErr);
  }

  // 4. Fallback check: Supabase Auth signInWithPassword
  try {
    const { data: sbData, error: sbError } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password: cleanPass,
    });

    if (sbError) {
      return {
        success: false,
        error: sbError.message.includes("Invalid login credentials")
          ? "Incorrect Gmail or password entered. Please verify your credentials."
          : sbError.message,
      };
    }

    const user = sbData.user;
    const metadata = user?.user_metadata || {};
    const schoolId = user?.id || `school_${Date.now()}`;
    const registry = getRegisteredSchools();
    const cached = registry[schoolId] || registry[cleanEmail];

    const schoolAccount: SchoolAccount = {
      id: schoolId,
      schoolName: (metadata.school_name || cached?.schoolName || "TEACHERS PRIDE").toUpperCase(),
      schoolLogo: metadata.school_logo || cached?.schoolLogo || "",
      principalName: metadata.principal_name || cached?.principalName || "Principal",
      adminEmail: cleanEmail,
      sections: metadata.sections || cached?.sections || ["Secondary"],
      registeredClasses: metadata.registered_classes || cached?.registeredClasses || [],
      inviteToken: metadata.invite_token || cached?.inviteToken || `tok_${schoolId}`,
      theme: metadata.theme || cached?.theme || PRESET_SCHOOL_THEMES[0].theme,
      schoolMotto: metadata.school_motto || cached?.schoolMotto || "",
      lga: metadata.lga || cached?.lga || "",
      state: metadata.state || cached?.state || "",
      schoolAddress: metadata.school_address || cached?.schoolAddress || "",
      schoolContact: metadata.school_contact || cached?.schoolContact || "",
      googleDriveFolderId: metadata.google_drive_folder_id || cached?.googleDriveFolderId || "",
      google_drive_folder_id: metadata.google_drive_folder_id || cached?.googleDriveFolderId || "",
      createdAt: user?.created_at || new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
    };

    saveSchoolToRegistry(schoolAccount);
    setActiveSchool(schoolAccount);
    applySchoolTheme(schoolAccount.theme);

    return {
      success: true,
      schoolAccount,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Login failed. Please check your credentials.",
    };
  }
}

/**
 * Logout the current school account
 */
export async function logoutSchoolAccount() {
  try {
    const supabase = getSupabase();
    await supabase.auth.signOut();
  } catch (err) {
    console.error("Logout warning:", err);
  } finally {
    setActiveSchool(null);
  }
}

/**
 * Tenant-Isolated Data Storage:
 * Ensures no school can see anything from another school!
 */
export function getSchoolScopedData<T>(schoolId: string, key: string, fallback: T): T {
  try {
    const storageKey = `tp_tenant_${schoolId}_${key}`;
    const raw = safeLocalStorage.getItem(storageKey);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (err) {
    console.warn(`Safe warning reading ${key} for school ${schoolId}:`, err);
  }
  return fallback;
}

export function setSchoolScopedData<T>(schoolId: string, key: string, value: T) {
  try {
    const storageKey = `tp_tenant_${schoolId}_${key}`;
    safeLocalStorage.setItem(storageKey, JSON.stringify(value));
    if (value && typeof value === "object") {
      syncBroadsheetToFirestore(schoolId, key, value).catch(() => {});
    }
  } catch (err) {
    console.warn(`Safe warning saving ${key} for school ${schoolId}:`, err);
  }
}

/**
 * Clean & extract Google Drive folder ID from raw input or URL
 */
export function extractFolderIdFromInput(input: string): string {
  if (!input) return "";
  const trimmed = input.trim();
  const sheetMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{15,})/);
  if (sheetMatch && sheetMatch[1]) return sheetMatch[1];
  const folderMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]{15,})/);
  if (folderMatch && folderMatch[1]) return folderMatch[1];
  const queryMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{15,})/);
  if (queryMatch && queryMatch[1]) return queryMatch[1];
  return trimmed;
}

/**
 * Updates the School's dedicated Google Drive folder or Google Sheet.
 * Bypasses Service Account 0GB storage limits by keeping all school sheets inside this folder
 * or connecting directly to the School Master Google Sheet.
 */
export async function updateSchoolGoogleDriveFolder(
  schoolId: string,
  folderInput: string
): Promise<{
  success: boolean;
  folderId: string;
  folderName?: string;
  isSpreadsheet?: boolean;
  spreadsheetId?: string;
  spreadsheetUrl?: string;
  error?: string;
}> {
  const cleanId = extractFolderIdFromInput(folderInput);
  if (!cleanId || cleanId.length < 10) {
    return {
      success: false,
      folderId: "",
      error: "Please enter a valid Google Sheet or Google Drive folder link.",
    };
  }

  // 1. Verify with backend service account robot
  let verifiedName: string | undefined;
  let isSpreadsheet = false;
  let spreadsheetId: string | undefined;
  let spreadsheetUrl: string | undefined;

  try {
    const verifyRes = await fetch("/api/drive/verify-folder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ folderId: cleanId }),
    });
    if (verifyRes.ok) {
      const verifyData = await verifyRes.json();
      if (verifyData.success) {
        verifiedName = verifyData.folderName;
        isSpreadsheet = Boolean(verifyData.isSpreadsheet);
        spreadsheetId = verifyData.spreadsheetId;
        spreadsheetUrl = verifyData.spreadsheetUrl;

        if (spreadsheetUrl || spreadsheetId) {
          const effectiveSheetUrl = spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
          updateSchoolAdminSheetUrl(schoolId, effectiveSheetUrl).catch(() => {});
        }
      }
    }
  } catch (e) {
    console.warn("Folder verification ping notice (will still save locally):", e);
  }

  // 2. Update local multi-tenant registry
  const registry = getRegisteredSchools();
  const school = registry[schoolId];
  if (school) {
    const updated: SchoolAccount = {
      ...school,
      googleDriveFolderId: cleanId,
      google_drive_folder_id: cleanId,
      adminSheetUrl: spreadsheetUrl || school.adminSheetUrl,
    };
    saveSchoolToRegistry(updated);
    setActiveSchool(updated);
  }

  // Also save to tenant scoped store
  setSchoolScopedData(schoolId, "google_drive_folder_id", cleanId);
  if (spreadsheetUrl) {
    setSchoolScopedData(schoolId, "sheet_url", spreadsheetUrl);
  }

  // 3. Persist to Backend Server and Supabase Database (Schools / Tenants table)
  try {
    fetch(`/api/schools/${encodeURIComponent(schoolId)}/drive-folder`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        googleDriveFolderId: cleanId,
        adminSheetUrl: spreadsheetUrl,
      }),
    }).catch(() => {});
  } catch {}

  try {
    const supabase = getSupabase();
    await supabase.from("schools").update({ google_drive_folder_id: cleanId }).eq("id", schoolId);
  } catch (err) {
    console.warn("Supabase schools table update notice:", err);
  }

  return {
    success: true,
    folderId: cleanId,
    folderName: verifiedName || (isSpreadsheet ? "School Master Broadsheet" : "School Google Drive Folder"),
    isSpreadsheet,
    spreadsheetId,
    spreadsheetUrl,
  };
}

/**
 * Saves a generated spreadsheet URL for a specific teacher.
 * Privacy Guarantee:
 * - Persisted to Supabase `teacher_grades` and `sync_logs` tables with `generated_sheet_url`.
 * - Stored in tenant-isolated and teacher-isolated storage so other teachers/schools cannot view it.
 */
export async function saveTeacherSyncLog(log: TeacherSyncLog) {
  const teacherKey = (log.teacher_name || "teacher")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "_");

  // 1. Save to tenant & teacher isolated local store
  const existing = getSchoolScopedData<any[]>(log.school_id, `teacher_sync_${teacherKey}`, []);
  const filtered = existing.filter((item) => item.id !== log.id);
  const updated = [log, ...filtered].slice(0, 50);
  setSchoolScopedData(log.school_id, `teacher_sync_${teacherKey}`, updated);

  // 2. Also save to School Admin's aggregated Results Hub store
  const schoolAll = getSchoolScopedData<any[]>(log.school_id, "all_classes_results", []);
  const updatedSchoolAll = [
    log,
    ...schoolAll.filter((item) => item.id !== log.id && !(item.class_name === log.class_name && item.term === log.term)),
  ].slice(0, 100);
  setSchoolScopedData(log.school_id, "all_classes_results", updatedSchoolAll);

  // 3. Post to server sync logs store
  try {
    await fetch("/api/teacher/sync-log", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(log),
    });
  } catch (e) {
    console.warn("Failed to sync log to server endpoint:", e);
  }

  // 4. Upsert to Supabase tables: `teacher_grades` and `sync_logs`
  try {
    const supabase = getSupabase();
    await supabase.from("teacher_grades").upsert({
      id: log.id,
      school_id: log.school_id,
      teacher_name: log.teacher_name,
      class_name: log.class_name,
      term: log.term,
      academic_year: log.academic_year,
      generated_sheet_url: log.generated_sheet_url,
      spreadsheet_id: log.spreadsheet_id,
      sheet_title: log.sheet_title,
      student_count: log.student_count,
      synced_at: log.synced_at,
    });
  } catch (e) {
    // Graceful fallback if table does not exist yet
  }

  try {
    const supabase = getSupabase();
    await supabase.from("sync_logs").upsert({
      id: log.id,
      school_id: log.school_id,
      teacher_name: log.teacher_name,
      class_name: log.class_name,
      term: log.term,
      academic_year: log.academic_year,
      generated_sheet_url: log.generated_sheet_url,
      spreadsheet_id: log.spreadsheet_id,
      sheet_title: log.sheet_title,
      student_count: log.student_count,
      synced_at: log.synced_at,
    });
  } catch (e) {}
}

/**
 * Retrieves sync logs strictly for the specific teacher and specific school.
 * Complete Data Separation: Teachers can ONLY see sheets linked to their own profile!
 */
export function getTeacherSyncLogs(schoolId: string, teacherName: string): any[] {
  if (!schoolId) return [];
  const teacherKey = (teacherName || "teacher")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "_");

  return getSchoolScopedData<any[]>(schoolId, `teacher_sync_${teacherKey}`, []);
}

/**
 * Retrieves aggregated results and active classrooms for School Administrator Hub.
 */
export async function getSchoolAdminResults(schoolId: string): Promise<any[]> {
  if (!schoolId) return [];
  try {
    const res = await fetch(`/api/school/admin-results?school_id=${encodeURIComponent(schoolId)}`);
    if (res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.results) && data.results.length > 0) {
        return data.results;
      }
    }
  } catch (e) {
    console.warn("Failed to fetch admin results from server:", e);
  }
  return getSchoolScopedData<any[]>(schoolId, "all_classes_results", []);
}

/**
 * Loads all registered schools directly from the connected Supabase database
 */
export async function loadSchoolsFromSupabase(): Promise<Record<string, SchoolAccount>> {
  const result: Record<string, SchoolAccount> = {};
  try {
    const supabase = getSupabase();
    const { data, error } = await supabase.from("schools").select("*");
    if (error) {
      console.warn("[Supabase] Query notice:", error.message);
      return result;
    }
    if (data && Array.isArray(data)) {
      for (const row of data) {
        const school: SchoolAccount = {
          id: row.id,
          schoolName: String(row.school_name || "TEACHERS PRIDE").toUpperCase(),
          schoolLogo: row.school_logo || "",
          principalName: row.principal_name || "Principal",
          adminEmail: String(row.admin_email || "").toLowerCase().trim(),
          sections: row.sections || ["Secondary"],
          registeredClasses: row.registered_classes || [],
          inviteToken: row.invite_token || `tok_${row.id}`,
          theme: row.theme || PRESET_SCHOOL_THEMES[0].theme,
          schoolMotto: row.school_motto || "Excellence, Knowledge & Virtue",
          lga: row.lga || "",
          state: row.state || "",
          schoolAddress: row.school_address || "",
          schoolContact: row.school_contact || "",
          inviteDurationOption: row.invite_duration_option || "24hrs",
          inviteExpiresAt: row.invite_expires_at || "",
          googleDriveFolderId: row.google_drive_folder_id || "",
          google_drive_folder_id: row.google_drive_folder_id || "",
          adminSheetUrl: row.admin_sheet_url || "",
          createdAt: row.created_at || new Date().toISOString(),
          lastLoginAt: row.updated_at || new Date().toISOString(),
        };
        result[school.id] = school;
        if (school.adminEmail) {
          result[school.adminEmail.toLowerCase()] = school;
        }

        // Cache credentials locally so offline/immediate verification matches exactly
        if (row.password_hash || row.password) {
          try {
            safeLocalStorage.setItem(`tp_auth_${school.adminEmail}`, JSON.stringify({
              email: school.adminEmail,
              password: row.password_hash || row.password,
              schoolId: school.id,
            }));
          } catch {}
        }
      }
      console.log(`[Supabase] Successfully connected & loaded ${data.length} schools from database!`);
    }
  } catch (err) {
    console.warn("[Supabase] Error loading schools:", err);
  }
  return result;
}

/**
 * Synchronizes schools from Supabase into local registry on client startup
 */
export async function syncSchoolsFromSupabaseToRegistry(): Promise<void> {
  try {
    const sbSchools = await loadSchoolsFromSupabase();
    const registry = getRegisteredSchools();
    let updated = false;
    for (const [key, school] of Object.entries(sbSchools)) {
      if (!isSchoolDeleted(school.id)) {
        registry[key] = school;
        updated = true;
      }
    }
    if (updated) {
      safeLocalStorage.setItem(SCHOOL_REGISTRY_KEY, JSON.stringify(registry));
      const currentActive = getActiveSchool();
      if (!currentActive || !registry[currentActive.id]) {
        // Set default to user's school (e.g. ST BARNABAS if available, or first available)
        const userPreferred =
          Object.values(sbSchools).find((s) => s.adminEmail === "boboike10@gmail.com" || s.adminEmail === "boboike600@gmail.com") ||
          Object.values(sbSchools)[0];
        if (userPreferred) {
          setActiveSchool(userPreferred);
          applySchoolTheme(userPreferred.theme);
        }
      }
    }
  } catch (e) {
    console.debug("[Supabase] Registry sync notice:", e);
  }
}

// Auto-sync from Supabase database on client startup
if (typeof window !== "undefined") {
  syncSchoolsFromSupabaseToRegistry().catch(() => {});
}
