import React, { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { MoonEntranceGate } from "./components/MoonEntranceGate";
import { PortalHeader } from "./components/PortalHeader";
import { ScoreCaptureView } from "./components/ScoreCaptureView";
import { DynamicSheetMatrix } from "./components/DynamicSheetMatrix";
import { ReportCardViewer } from "./components/ReportCardViewer";
import { SettingsModal } from "./components/SettingsModal";
import { ClassSetupModal } from "./components/ClassSetupModal";
import { SchoolAuthModal } from "./components/SchoolAuthModal";
import { TeacherInviteModal } from "./components/TeacherInviteModal";
import { TeacherClassPickerModal } from "./components/TeacherClassPickerModal";
import { HeadAdminDashboardModal } from "./components/HeadAdminDashboardModal";
import { SchoolAdminResultsHubModal } from "./components/SchoolAdminResultsHubModal";
import { TeacherClassWorkPage } from "./components/TeacherClassWorkPage";
import { PaymentGatedSyncModal } from "./components/PaymentGatedSyncModal";
import { PaymentBlockedGate } from "./components/PaymentBlockedGate";

const SchoolAdminResultsHubModalAny: any = SchoolAdminResultsHubModal;
const TeacherClassWorkPageAny: any = TeacherClassWorkPage;
import {
  StudentRaw,
  ClassMetadata,
  ExtractionResponse,
  AppThemeConfig,
  SchoolAccount,
  TeacherInviteDuration,
} from "./types";
import {
  DEFAULT_CLASS_META,
  SAMPLE_SUBJECTS_DEFAULT,
  SAMPLE_STUDENTS_DEFAULT,
} from "./data/sampleSheets";
import { computeClassResults } from "./utils/gradeEngine";
import { cleanSubjectName, findScoreForSubject } from "./utils/tabularScoreParser";
import {
  extractSpreadsheetId,
  exportToGoogleSheet,
  requestGoogleAccessToken,
} from "./utils/googleSheetsService";
import {
  getActiveSchool,
  setActiveSchool,
  applySchoolTheme,
  getSchoolScopedData,
  setSchoolScopedData,
  logoutSchoolAccount,
  parseTeacherInviteFromUrl,
  resolveTeacherInvite,
  updateSchoolAdminSheetUrl,
  saveTeacherSyncLog,
  updateWebsiteLogoFavicon,
} from "./utils/supabaseClient";
import {
  isPaymentCompleted,
  markPaymentCompleted,
  clearPaymentCompleted,
  clearAllPaymentCaches,
  syncSandboxModeFromServer,
  isSandboxModeActive,
} from "./utils/paymentSecurity";
import { safeLocalStorage, safeSessionStorage } from "./utils/safeStorage";


export default function App() {
  // 1. Entrance Gate: Immediately when the website opens, it lands on the Intro Page!
  const [hasEnteredPortal, setHasEnteredPortal] = useState<boolean>(false);

  // Instructions guide modal state (defaults to false so the user lands cleanly without popup obstruction)
  const [showInstructionGuide, setShowInstructionGuide] = useState<boolean>(false);

  // Auth modal mode: clicking Register School leads directly to the Login page, Settings opens Dashboard
  const [authModalMode, setAuthModalMode] = useState<"dashboard" | "login" | "register">("login");

  // Per user instruction: Lands on the scan sheet ("capture") page!
  const [currentTab, setCurrentTab] = useState<"capture" | "matrix" | "report">("capture");

  // Pop-out Class Setup & Admin Link form with pictures (pops out after landing on scan sheet)
  const [isClassSetupModalOpen, setIsClassSetupModalOpen] = useState<boolean>(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);

  // Active School Account (Supabase authenticated tenant)
  const [activeSchool, setActiveSchoolState] = useState<SchoolAccount | null>(() => {
    const direct = getActiveSchool();
    if (direct) return direct;
    try {
      const sess = sessionStorage.getItem("tp_active_teacher_session");
      if (sess) {
        const parsed = JSON.parse(sess);
        if (parsed?.schoolAccount) return parsed.schoolAccount;
      }
    } catch {}
    return null;
  });
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);

  // Teacher direct link access states (Persisted in sessionStorage so page refreshes never bounce to admin)
  const [isTeacherSession, setIsTeacherSession] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem("tp_is_teacher_session") === "true";
    } catch {
      return false;
    }
  });
  const [isTeacherInviteModalOpen, setIsTeacherInviteModalOpen] = useState<boolean>(false);
  const [isTeacherClassPickerOpen, setIsTeacherClassPickerOpen] = useState<boolean>(false);
  const [teacherInviteDuration, setTeacherInviteDuration] = useState<string>("24hrs");
  const [teacherInviteExpiresAt, setTeacherInviteExpiresAt] = useState<string | undefined>(undefined);

  // Head Admin (/admin - boboike600@gmail.com / qweasdzxc)
  const [isHeadAdminOpen, setIsHeadAdminOpen] = useState<boolean>(() => {
    return (
      window.location.pathname.startsWith("/admin") ||
      window.location.hash.includes("admin") ||
      new URLSearchParams(window.location.search).get("view") === "admin"
    );
  });

  // School Admin Results Hub (Extra Page where admin sees classes being worked on and opens master sheets)
  const [isResultsHubOpen, setIsResultsHubOpen] = useState<boolean>(false);

  // Teacher Class Work Page (isolated teacher monitoring of their active class & personal files)
  const [isTeacherClassWorkOpen, setIsTeacherClassWorkOpen] = useState<boolean>(false);

  // Class & School Data State: Enforce that all school fields strictly belong to the student's exact school
  const [metadata, setMetadata] = useState<ClassMetadata>(() => {
    let currentSch = getActiveSchool();
    if (!currentSch) {
      try {
        const sess = sessionStorage.getItem("tp_active_teacher_session");
        if (sess) {
          const parsed = JSON.parse(sess);
          if (parsed?.schoolAccount) currentSch = parsed.schoolAccount;
        }
      } catch {}
    }

    if (currentSch) {
      const scoped = getSchoolScopedData<ClassMetadata | null>(currentSch.id, "metadata", null);
      const safeLga = currentSch.lga || scoped?.lga || "";
      const safeState = currentSch.state || scoped?.state || "";
      const safeContact =
        currentSch.schoolContact ||
        (safeLga && safeState ? `${safeLga} L.G.A, ${safeState} STATE` : scoped?.schoolContact || "");
      const safeAddress = currentSch.schoolAddress || scoped?.schoolAddress || "";
      const safeAccount =
        currentSch.accountDetails ||
        (currentSch.schoolContact && currentSch.schoolContact.toLowerCase().includes("bank")
          ? currentSch.schoolContact
          : `${currentSch.schoolName} Official School Account`);

      return {
        ...DEFAULT_CLASS_META,
        ...(scoped || {}),
        schoolId: currentSch.id,
        schoolName: currentSch.schoolName,
        schoolLogoUrl: currentSch.schoolLogo || scoped?.schoolLogoUrl || "",
        principalName: currentSch.principalName || scoped?.principalName || "Principal",
        adminEmail: currentSch.adminEmail || scoped?.adminEmail || "",
        schoolMotto: currentSch.schoolMotto || scoped?.schoolMotto || "Excellence, Knowledge & Virtue",
        schoolAddress: safeAddress,
        lga: safeLga,
        state: safeState,
        schoolContact: safeContact,
        accountDetails: safeAccount,
      };
    }
    return DEFAULT_CLASS_META;
  });

  // Payment-gated sync modal state (appears in center and blurs background upon extraction)
  const [isPaymentGatedModalOpen, setIsPaymentGatedModalOpen] = useState<boolean>(false);
  const [hasPaidSubscription, setHasPaidSubscription] = useState<boolean>(() => {
    let schId = getActiveSchool()?.id;
    if (!schId) {
      try {
        const sess = sessionStorage.getItem("tp_active_teacher_session");
        if (sess) {
          const parsed = JSON.parse(sess);
          if (parsed?.schoolAccount?.id) schId = parsed.schoolAccount.id;
        }
      } catch {}
    }
    const savedMeta = (() => {
      try {
        const m = safeLocalStorage.getItem("app_class_metadata");
        if (m) return JSON.parse(m);
      } catch {}
      return null;
    })();
    return isPaymentCompleted(
      schId || savedMeta?.schoolId,
      savedMeta?.className || DEFAULT_CLASS_META.className,
      savedMeta?.term || DEFAULT_CLASS_META.term
    );
  });

  // Scroll position cache per tab (e.g. { capture: 540, matrix: 120, report: 0 })
  const tabScrollPositionsRef = useRef<Record<string, number>>({
    capture: 0,
    matrix: 0,
    report: 0,
  });
  const currentTabRef = useRef<"capture" | "matrix" | "report">(currentTab);

  useEffect(() => {
    currentTabRef.current = currentTab;
  }, [currentTab]);

  // Disable browser auto-scrolling on popstate so our exact location memory takes priority
  useEffect(() => {
    if (typeof window !== "undefined" && "scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }
  }, []);

  // Continuously record scroll position of the active tab so any scrolling by the user is remembered
  useEffect(() => {
    const handleScroll = () => {
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      tabScrollPositionsRef.current[currentTabRef.current] = y;
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Universal tab navigation with phone/browser history support, exact location memory, and strict payment gating
  const navigateToTab = useCallback((tab: "capture" | "matrix" | "report", addToHistory = true) => {
    if (typeof window !== "undefined") {
      const currentScrollY = window.scrollY || document.documentElement.scrollTop || 0;
      tabScrollPositionsRef.current[currentTabRef.current] = currentScrollY;
    }

    // STRICT PAYMENT ENFORCEMENT:
    // Sheet matrix and report cards strictly require payment.
    // Check payment completed synchronously from storage & sandbox state
    const isPaid = isPaymentCompleted(metadata.schoolId, metadata.className, metadata.term);
    if ((tab === "matrix" || tab === "report") && !isPaid) {
      setIsPaymentGatedModalOpen(true);
      setCurrentTab("capture");
      currentTabRef.current = "capture";
      if (addToHistory && typeof window !== "undefined") {
        window.history.replaceState({ type: "tab", tab: "capture" }, "", "#capture");
      }
      return;
    }

    if (isPaid) {
      setHasPaidSubscription(true);
      setIsPaymentGatedModalOpen(false);
    }

    setCurrentTab(tab);
    currentTabRef.current = tab;

    if (addToHistory && typeof window !== "undefined") {
      const currentHash = window.location.hash.replace("#", "");
      if (currentHash !== tab) {
        window.history.pushState({ type: "tab", tab }, "", `#${tab}`);
      }
    }

    // Restore scroll position for the incoming tab
    if (typeof window !== "undefined") {
      const targetY = tabScrollPositionsRef.current[tab] ?? 0;
      requestAnimationFrame(() => {
        window.scrollTo({ top: targetY, left: 0, behavior: "instant" as ScrollBehavior });
        setTimeout(() => {
          window.scrollTo({ top: targetY, left: 0, behavior: "instant" as ScrollBehavior });
        }, 40);
      });
    }
  }, [metadata.schoolId, metadata.className, metadata.term]);

  // Sync payment status & navigation events with secure storage and history
  useEffect(() => {
    const handleNav = (e: any) => {
      if (e.detail?.tab) {
        navigateToTab(e.detail.tab);
      }
    };
    const handlePayChange = (e: any) => {
      if (e.detail?.paid !== undefined) {
        setHasPaidSubscription(e.detail.paid);
      }
    };
    window.addEventListener("navigate_to_tab", handleNav);
    window.addEventListener("payment_status_changed", handlePayChange);
    return () => {
      window.removeEventListener("navigate_to_tab", handleNav);
      window.removeEventListener("payment_status_changed", handlePayChange);
    };
  }, [navigateToTab]);

  // Phone Back Button & Browser History (popstate) controller
  useEffect(() => {
    // 1. Initial State Sync
    if (typeof window !== "undefined") {
      const hash = window.location.hash.replace("#", "") as "capture" | "matrix" | "report";
      if (["capture", "matrix", "report"].includes(hash)) {
        setCurrentTab(hash);
        currentTabRef.current = hash;
        window.history.replaceState({ type: "tab", tab: hash }, "", `#${hash}`);
      } else {
        window.history.replaceState({ type: "tab", tab: "capture" }, "", "#capture");
      }
    }

    // 2. Handle phone/browser back button: restores previous page/tab at exact location or dismisses open modal
    const handlePopState = (e: PopStateEvent) => {
      const targetTab = (e.state?.tab || window.location.hash.replace("#", "")) as "capture" | "matrix" | "report";

      // If user navigated between tabs (e.g. from scan sheet to sheet matrix and pressed back):
      if (targetTab && ["capture", "matrix", "report"].includes(targetTab) && targetTab !== currentTabRef.current) {
        // Dismiss any open modal that belonged to the other view
        setIsHeadAdminOpen(false);
        setIsResultsHubOpen(false);
        setIsTeacherClassWorkOpen(false);
        setIsSettingsOpen(false);
        setIsAuthModalOpen(false);
        setIsClassSetupModalOpen(false);
        setIsTeacherInviteModalOpen(false);
        setIsTeacherClassPickerOpen(false);

        // STRICT PAYMENT ENFORCEMENT ON BROWSER/PHONE BACK/FORWARD:
        // If unpaid, phone back/forward button must never expose the Sheet Matrix or Report Cards!
        const isPaid = isPaymentCompleted(metadata.schoolId, metadata.className, metadata.term);
        if ((targetTab === "matrix" || targetTab === "report") && !isPaid) {
          setIsPaymentGatedModalOpen(true);
          setCurrentTab("capture");
          currentTabRef.current = "capture";
          window.history.replaceState({ type: "tab", tab: "capture" }, "", "#capture");
          return;
        } else {
          setIsPaymentGatedModalOpen(false);
          if (isPaid) setHasPaidSubscription(true);
        }

        // Switch to the previous tab
        setCurrentTab(targetTab);
        currentTabRef.current = targetTab;

        // Restore exact previous scroll position on that page
        const targetY = tabScrollPositionsRef.current[targetTab] ?? 0;
        requestAnimationFrame(() => {
          window.scrollTo({ top: targetY, left: 0, behavior: "instant" as ScrollBehavior });
          setTimeout(() => {
            window.scrollTo({ top: targetY, left: 0, behavior: "instant" as ScrollBehavior });
          }, 40);
        });
        return;
      }

      // If staying on the same tab, phone back button dismisses open modal in priority order
      if (isHeadAdminOpen) { setIsHeadAdminOpen(false); return; }
      if (isResultsHubOpen) { setIsResultsHubOpen(false); return; }
      if (isTeacherClassWorkOpen) { setIsTeacherClassWorkOpen(false); return; }
      if (isPaymentGatedModalOpen) {
        setIsPaymentGatedModalOpen(false);
        const isPaidNow = isPaymentCompleted(metadata.schoolId, metadata.className, metadata.term);
        // STRICT: If payment modal is dismissed while UNPAID on matrix or report, bounce back to capture view!
        if (!isPaidNow && (currentTabRef.current === "matrix" || currentTabRef.current === "report")) {
          setCurrentTab("capture");
          currentTabRef.current = "capture";
          window.history.replaceState({ type: "tab", tab: "capture" }, "", "#capture");
        }
        return;
      }
      if (isSettingsOpen) { setIsSettingsOpen(false); return; }
      if (isAuthModalOpen) { setIsAuthModalOpen(false); return; }
      if (isClassSetupModalOpen) { setIsClassSetupModalOpen(false); return; }
      if (isTeacherInviteModalOpen) { setIsTeacherInviteModalOpen(false); return; }
      if (isTeacherClassPickerOpen) { setIsTeacherClassPickerOpen(false); return; }

      // Default fallback
      if (targetTab && ["capture", "matrix", "report"].includes(targetTab)) {
        setCurrentTab(targetTab);
        currentTabRef.current = targetTab;
        const targetY = tabScrollPositionsRef.current[targetTab] ?? 0;
        requestAnimationFrame(() => {
          window.scrollTo({ top: targetY, left: 0, behavior: "instant" as ScrollBehavior });
        });
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, [
    isHeadAdminOpen,
    isResultsHubOpen,
    isTeacherClassWorkOpen,
    isPaymentGatedModalOpen,
    isSettingsOpen,
    isAuthModalOpen,
    isClassSetupModalOpen,
    isTeacherInviteModalOpen,
    isTeacherClassPickerOpen,
  ]);

  // Listen for permanent school deletion by Super Admin so active session clears instantly
  useEffect(() => {
    const handleSchoolDeleted = (e: any) => {
      const deletedId = e.detail?.schoolId;
      if (deletedId && activeSchool?.id === deletedId) {
        setActiveSchoolState(null);
        setMetadata((prev) => ({
          ...prev,
          schoolId: "",
          schoolName: "TEACHERS PRIDE",
          schoolLogoUrl: "",
        }));
      }
    };
    window.addEventListener("school_deleted", handleSchoolDeleted);
    return () => {
      window.removeEventListener("school_deleted", handleSchoolDeleted);
    };
  }, [activeSchool?.id]);


  // Keep payment status synced whenever school, class or term changes, or sandbox mode changes
  useEffect(() => {
    syncSandboxModeFromServer(metadata.schoolId || activeSchool?.id).then(() => {
      const paid = isPaymentCompleted(metadata.schoolId, metadata.className, metadata.term);
      setHasPaidSubscription(paid);
    });

    const paid = isPaymentCompleted(metadata.schoolId, metadata.className, metadata.term);
    setHasPaidSubscription(paid);

    const handleSandboxChange = () => {
      const isPaidNow = isPaymentCompleted(metadata.schoolId, metadata.className, metadata.term);
      setHasPaidSubscription(isPaidNow);
    };

    window.addEventListener("sandbox_mode_changed", handleSandboxChange);
    return () => window.removeEventListener("sandbox_mode_changed", handleSandboxChange);
  }, [metadata.schoolId, metadata.className, metadata.term, activeSchool?.id]);

  const [subjects, setSubjects] = useState<string[]>(() => {
    const currentSch = getActiveSchool();
    if (currentSch) {
      return getSchoolScopedData<string[]>(currentSch.id, "subjects", SAMPLE_SUBJECTS_DEFAULT);
    }
    return SAMPLE_SUBJECTS_DEFAULT;
  });

  const [students, setStudents] = useState<StudentRaw[]>(() => {
    const savedMeta = (() => {
      try {
        const m = safeLocalStorage.getItem("app_class_metadata");
        if (m) return JSON.parse(m);
      } catch {}
      return null;
    })();
    const term = savedMeta?.term || DEFAULT_CLASS_META.term || "1st Term";
    const className = savedMeta?.className || DEFAULT_CLASS_META.className || "Grade 10";
    const scopedKey = `class_term_${className}_${term}`.toLowerCase().replace(/[^a-z0-9]/g, "_");

    const currentSch = getActiveSchool();
    if (currentSch) {
      const termStudents = getSchoolScopedData<StudentRaw[] | null>(currentSch.id, scopedKey, null);
      if (termStudents && termStudents.length > 0) return termStudents;
      if (term === "1st Term") {
        const defaultStudents = getSchoolScopedData<StudentRaw[]>(currentSch.id, "students", SAMPLE_STUDENTS_DEFAULT);
        setSchoolScopedData(currentSch.id, scopedKey, defaultStudents);
        return defaultStudents;
      }
      return [];
    }

    try {
      const local = safeLocalStorage.getItem(`tp_${scopedKey}`);
      if (local) {
        const parsed = JSON.parse(local);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}

    if (term === "1st Term") {
      try {
        safeLocalStorage.setItem(`tp_${scopedKey}`, JSON.stringify(SAMPLE_STUDENTS_DEFAULT));
      } catch {}
      return SAMPLE_STUDENTS_DEFAULT;
    }
    return [];
  });

  const [selectedReportStudentId, setSelectedReportStudentId] = useState<string | undefined>(undefined);

  // Theme & Visual Style State
  const [themeConfig, setThemeConfig] = useState<AppThemeConfig>(() => {
    try {
      const saved = safeLocalStorage.getItem("app_theme_config");
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          palette: parsed?.palette || "linkedin",
          fontFamily: parsed?.fontFamily || "sans",
          mode: "dark",
        };
      }
    } catch {}
    return {
      palette: "linkedin",
      fontFamily: "sans",
      mode: "dark",
    };
  });

  // Check for teacher direct link from URL on startup
  useEffect(() => {
    let isCancelled = false;

    const setupSchoolSession = (
      school: SchoolAccount,
      duration?: TeacherInviteDuration,
      expiresAt?: string
    ) => {
      if (isCancelled) return;
      setIsTeacherSession(true);
      if (duration) setTeacherInviteDuration(duration);
      if (expiresAt) setTeacherInviteExpiresAt(expiresAt);
      setActiveSchoolState(school);
      setActiveSchool(school);
      applySchoolTheme(school.theme);

      // Persist teacher session across page reloads
      try {
        sessionStorage.setItem("tp_is_teacher_session", "true");
        sessionStorage.setItem("tp_active_teacher_session", JSON.stringify({
          isTeacherSession: true,
          schoolAccount: school,
          inviteDuration: duration || "24hrs",
          inviteExpiresAt: expiresAt,
        }));
      } catch {}

      // Teachers never see the auth modal or class setup modal
      setIsAuthModalOpen(false);
      setIsClassSetupModalOpen(false);
      
      // If teacher already entered portal before refreshing, keep them inside
      if (sessionStorage.getItem("tp_has_entered_portal") === "true") {
        setHasEnteredPortal(true);
      } else {
        setHasEnteredPortal(false);
      }

      // Update school branding metadata strictly from this exact school record
      const safeLga = school.lga || "";
      const safeState = school.state || "";
      const safeContact =
        school.schoolContact ||
        (safeLga && safeState ? `${safeLga} L.G.A, ${safeState} STATE` : "");
      const safeAddress = school.schoolAddress || "";
      const safeAccount =
        school.accountDetails ||
        (school.schoolContact && school.schoolContact.toLowerCase().includes("bank")
          ? school.schoolContact
          : `${school.schoolName} Official School Account`);

      const newSchoolMeta: ClassMetadata = {
        ...DEFAULT_CLASS_META,
        schoolId: school.id,
        schoolName: school.schoolName,
        schoolLogoUrl: school.schoolLogo,
        principalName: school.principalName,
        adminEmail: school.adminEmail,
        schoolMotto: school.schoolMotto || "Excellence, Knowledge & Virtue",
        schoolAddress: safeAddress,
        lga: safeLga,
        state: safeState,
        schoolContact: safeContact,
        accountDetails: safeAccount,
        className: school.registeredClasses?.[0] || DEFAULT_CLASS_META.className,
      };

      const schoolScopedMeta = getSchoolScopedData<ClassMetadata>(school.id, "metadata", newSchoolMeta);
      const sanitizedMeta: ClassMetadata = {
        ...schoolScopedMeta,
        schoolId: school.id,
        schoolName: school.schoolName,
        schoolLogoUrl: school.schoolLogo || schoolScopedMeta.schoolLogoUrl,
        schoolAddress: safeAddress,
        lga: safeLga,
        state: safeState,
        schoolContact: safeContact,
        accountDetails: safeAccount,
      };
      setMetadata(sanitizedMeta);
      setSchoolScopedData(school.id, "metadata", sanitizedMeta);

      const termKey = `class_term_${sanitizedMeta.className || "Grade 10"}_${sanitizedMeta.term || "1st Term"}`
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "_");
      const termStudents = getSchoolScopedData<StudentRaw[] | null>(school.id, termKey, null);
      if (termStudents && termStudents.length > 0) {
        setStudents(termStudents);
      } else if ((sanitizedMeta.term || "1st Term") === "1st Term") {
        const schoolScopedStudents = getSchoolScopedData<StudentRaw[]>(school.id, "students", SAMPLE_STUDENTS_DEFAULT);
        setStudents(schoolScopedStudents);
      } else {
        setStudents([]);
      }

      const schoolScopedSubjects = getSchoolScopedData<string[]>(school.id, "subjects", SAMPLE_SUBJECTS_DEFAULT);
      setSubjects(schoolScopedSubjects);

      // Automatically use the Google Sheet link the admin already added!
      const effectiveSheet = school.adminSheetUrl || getSchoolScopedData<string>(school.id, "sheet_url", "");
      setAdminSheetUrl(effectiveSheet);

      // Clean ugly query parameters from browser address bar
      try {
        if (window.location.search) {
          const cleanPath = window.location.pathname.startsWith("/s/")
            ? window.location.pathname
            : "/";
          window.history.replaceState({}, document.title, cleanPath);
        }
      } catch {}
    };

    // 1. Instant check from local/session storage
    const inviteInfo = parseTeacherInviteFromUrl();
    if (inviteInfo.isTeacherInvite && inviteInfo.schoolAccount) {
      setupSchoolSession(inviteInfo.schoolAccount, inviteInfo.inviteDuration, inviteInfo.inviteExpiresAt);
      return;
    }

    // 2. Full async resolver for teachers joining from new devices, phones, or external links
    resolveTeacherInvite().then((asyncInfo) => {
      if (!isCancelled && asyncInfo.isTeacherInvite && asyncInfo.schoolAccount) {
        setupSchoolSession(asyncInfo.schoolAccount, asyncInfo.inviteDuration, asyncInfo.inviteExpiresAt);
      }
    });

    return () => {
      isCancelled = true;
    };
  }, []);

  // Listen for Head Admin navigation (/admin, #admin, ?view=admin)
  useEffect(() => {
    const checkHeadAdminRoute = () => {
      if (
        window.location.pathname.startsWith("/admin") ||
        window.location.hash.includes("admin") ||
        new URLSearchParams(window.location.search).get("view") === "admin"
      ) {
        setIsHeadAdminOpen(true);
      }
    };

    window.addEventListener("popstate", checkHeadAdminRoute);
    window.addEventListener("hashchange", checkHeadAdminRoute);
    return () => {
      window.removeEventListener("popstate", checkHeadAdminRoute);
      window.removeEventListener("hashchange", checkHeadAdminRoute);
    };
  }, []);

  // Heartbeat ping to report online users (updates head admin live counters)
  useEffect(() => {
    const sendHeartbeat = () => {
      try {
        const schoolId = activeSchool?.id || "unregistered";
        const role = isTeacherSession ? "teacher" : activeSchool ? "admin" : "visitor";
        const teacherName = metadata.teacherName || undefined;
        fetch("/api/heartbeat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ schoolId, role, teacherName }),
        }).catch(() => {});
      } catch {}
    };

    sendHeartbeat();
    const interval = setInterval(sendHeartbeat, 20000); // 20s
    return () => clearInterval(interval);
  }, [activeSchool?.id, isTeacherSession, metadata.teacherName]);

  // Apply school brand theme on startup or when active school changes
  useEffect(() => {
    if (activeSchool?.schoolLogo) {
      updateWebsiteLogoFavicon(activeSchool.schoolLogo);
    } else if (metadata.schoolLogoUrl) {
      updateWebsiteLogoFavicon(metadata.schoolLogoUrl);
    }
    if (activeSchool?.theme) {
      applySchoolTheme(activeSchool.theme);
      setThemeConfig((prev) => ({
        ...prev,
        fontFamily: activeSchool.theme.fontFamily,
      }));
    } else {
      // Default Midnight Slate & Royal Blue
      applySchoolTheme({
        primaryColor: "#2563EB",
        secondaryColor: "#111827",
        accentColor: "#059669",
        fontFamily: "sans",
        mode: "dark",
        presetName: "Midnight Slate & Royal Blue",
      });
    }
  }, [activeSchool]);

  // Persist Theme changes
  const handleThemeChange = (newConfig: AppThemeConfig) => {
    setThemeConfig(newConfig);
    try {
      safeLocalStorage.setItem("app_theme_config", JSON.stringify(newConfig));
    } catch {}
  };

  // Persist metadata with tenant isolation
  const handleSaveMetadata = (newMeta: ClassMetadata) => {
    setMetadata(newMeta);
    if (activeSchool) {
      setSchoolScopedData(activeSchool.id, "metadata", newMeta);
    } else {
      try {
        safeLocalStorage.setItem("app_class_metadata", JSON.stringify(newMeta));
      } catch {}
    }
  };

  // Admin Google Sheet link shared by the admin teacher (Tenant-isolated per school)
  const [adminSheetUrl, setAdminSheetUrl] = useState<string>(() => {
    const currentSch = getActiveSchool();
    if (currentSch) {
      return getSchoolScopedData<string>(currentSch.id, "sheet_url", "");
    }
    try {
      return safeLocalStorage.getItem("admin_google_sheet_url") || "";
    } catch {
      return "";
    }
  });

  const handleAdminSheetUrlChange = (url: string) => {
    setAdminSheetUrl(url);
    if (activeSchool) {
      setSchoolScopedData(activeSchool.id, "sheet_url", url);
      updateSchoolAdminSheetUrl(activeSchool.id, url);
    } else {
      try {
        safeLocalStorage.setItem("admin_google_sheet_url", url);
      } catch {}
    }
  };

  // Persist students helper with strict ID deduplication
  const updateStudents = (action: StudentRaw[] | ((prev: StudentRaw[]) => StudentRaw[])) => {
    setStudents((prev) => {
      const rawNext = typeof action === "function" ? action(prev) : action;
      const seenIds = new Set<string>();
      const next = rawNext.map((s, idx) => {
        let id = s.id ? String(s.id).trim() : `stu-${Date.now()}-${idx + 1}`;
        if (seenIds.has(id)) {
          id = `${id}-${idx}-${Math.random().toString(36).substring(2, 6)}`;
        }
        seenIds.add(id);
        return id === s.id ? s : { ...s, id };
      });
      const currentTerm = metadata.term || "1st Term";
      const className = metadata.className || "Grade 10";
      const scopedKey = `class_term_${className}_${currentTerm}`
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "_");

      if (activeSchool) {
        setSchoolScopedData(activeSchool.id, scopedKey, next);
      } else {
        try {
          safeLocalStorage.setItem(`tp_${scopedKey}`, JSON.stringify(next));
        } catch {}
      }
      return next;
    });
  };

  // Handle term 1 and 2 score updates for 3rd term annual calculations
  const handleUpdateTermScore = (
    studentId: string,
    subject: string,
    term: "term1" | "term2",
    score: number
  ) => {
    updateStudents((prev) =>
      prev.map((s) => {
        if (s.id !== studentId) return s;
        if (term === "term1") {
          return {
            ...s,
            term1Scores: {
              ...(s.term1Scores || {}),
              [subject]: score,
            },
          };
        } else {
          return {
            ...s,
            term2Scores: {
              ...(s.term2Scores || {}),
              [subject]: score,
            },
          };
        }
      })
    );
  };

  // Persist subjects helper
  const updateSubjects = (action: string[] | ((prev: string[]) => string[])) => {
    setSubjects((prev) => {
      const next = typeof action === "function" ? action(prev) : action;
      if (activeSchool) {
        setSchoolScopedData(activeSchool.id, "subjects", next);
      }
      return next;
    });
  };

  // Handle successful login or school registration
  const handleSchoolRegistered = (school: SchoolAccount) => {
    setActiveSchoolState(school);
    setActiveSchool(school);
    applySchoolTheme(school.theme);
    if (school.schoolLogo) {
      updateWebsiteLogoFavicon(school.schoolLogo);
    }
    setThemeConfig((prev) => ({
      ...prev,
      fontFamily: school.theme.fontFamily,
    }));
    const isIndividual = school.accountType === "individual" || Boolean(school.teacherName);
    const chosenClass = school.primaryClass || school.registeredClasses?.[0] || "Primary 1";
    setMetadata((prev) => ({
      ...prev,
      schoolName: school.schoolName,
      schoolLogoUrl: school.schoolLogo,
      className: chosenClass || prev.className,
      teacherName: isIndividual ? (school.teacherName || school.principalName) : prev.teacherName,
      schoolMotto: school.schoolMotto || prev.schoolMotto,
      principalName: isIndividual ? (school.teacherName || school.principalName) : (school.principalName || prev.principalName),
      schoolAddress: school.schoolAddress || prev.schoolAddress,
      schoolContact: school.schoolContact || prev.schoolContact,
    }));
  };

  const handleLoginSuccess = (school: SchoolAccount, isFirstLogin?: boolean) => {
    setActiveSchoolState(school);
    setActiveSchool(school);
    applySchoolTheme(school.theme);
    if (school.schoolLogo) {
      updateWebsiteLogoFavicon(school.schoolLogo);
    }

    // Update frontend typography to match school
    setThemeConfig((prev) => ({
      ...prev,
      fontFamily: school.theme.fontFamily,
    }));

    const isIndividual = school.accountType === "individual" || Boolean(school.teacherName);
    const chosenClass = school.primaryClass || school.registeredClasses?.[0] || DEFAULT_CLASS_META.className || "Primary 1";

    // Update School Metadata to strictly reflect new school / individual educator
    const newSchoolMeta: ClassMetadata = {
      ...DEFAULT_CLASS_META,
      schoolName: school.schoolName,
      schoolLogoUrl: school.schoolLogo,
      principalName: isIndividual ? (school.teacherName || school.principalName) : school.principalName,
      teacherName: isIndividual ? (school.teacherName || school.principalName) : (DEFAULT_CLASS_META.teacherName || "Form Teacher"),
      className: chosenClass,
      adminEmail: school.adminEmail,
      schoolMotto: school.schoolMotto || DEFAULT_CLASS_META.schoolMotto,
      schoolAddress: school.schoolAddress || DEFAULT_CLASS_META.schoolAddress,
      schoolContact: school.schoolContact || DEFAULT_CLASS_META.schoolContact,
    };

    // Load this school's isolated data (guaranteeing no school sees other schools' data)
    const schoolScopedMeta = getSchoolScopedData<ClassMetadata>(school.id, "metadata", newSchoolMeta);
    // Ensure individual's chosen primary class is preserved
    if (isIndividual && school.primaryClass) {
      schoolScopedMeta.className = school.primaryClass;
    }
    setMetadata(schoolScopedMeta);

    const scopedKey = `class_term_${schoolScopedMeta.className || chosenClass}_${schoolScopedMeta.term || "1st Term"}`
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "_");
    const termStudents = getSchoolScopedData<StudentRaw[] | null>(school.id, scopedKey, null);
    if (termStudents && termStudents.length > 0) {
      setStudents(termStudents);
    } else if ((schoolScopedMeta.term || "1st Term") === "1st Term") {
      const schoolScopedStudents = getSchoolScopedData<StudentRaw[]>(school.id, "students", SAMPLE_STUDENTS_DEFAULT);
      setStudents(schoolScopedStudents);
    } else {
      setStudents([]);
    }

    const schoolScopedSubjects = getSchoolScopedData<string[]>(school.id, "subjects", SAMPLE_SUBJECTS_DEFAULT);
    setSubjects(schoolScopedSubjects);

    const schoolScopedSheet = school.adminSheetUrl || getSchoolScopedData<string>(school.id, "sheet_url", "");
    setAdminSheetUrl(schoolScopedSheet);

    setIsAuthModalOpen(false);

    if (isIndividual) {
      // Individual educator: jump straight to sheet capture view ready to upload!
      setIsClassSetupModalOpen(false);
      navigateToTab("capture");
    } else {
      // Institutional School Admin: opens Google Sheet / admin Gmail popup
      setIsClassSetupModalOpen(true);
    }
  };

  // Handle Logout
  const handleLogout = async () => {
    await logoutSchoolAccount();
    setActiveSchoolState(null);
    setIsTeacherSession(false);
    updateWebsiteLogoFavicon("/assets/website_logo_square.jpg");
    setMetadata(DEFAULT_CLASS_META);
    setStudents(SAMPLE_STUDENTS_DEFAULT);
    setSubjects(SAMPLE_SUBJECTS_DEFAULT);
    setAdminSheetUrl("");
  };

  // When user enters from the landing / intro page:
  // If admin: lands directly on score sheet extraction page carrying verify google sheet link & admin tools
  // If teacher: opens class picker FIRST (instruction page comes out AFTER she finishes choosing class!)
  const handleEnterFromMoonGate = () => {
    setHasEnteredPortal(true);
    navigateToTab("capture");
    setIsAuthModalOpen(false);
    setIsClassSetupModalOpen(false);
    setShowInstructionGuide(false);

    if (isTeacherSession && activeSchool) {
      setIsTeacherClassPickerOpen(true);
    }
  };

  // Clicking "Register School" button leads directly to the Login page as requested
  const handleOpenLoginFromRegisterButton = () => {
    setAuthModalMode("login");
    setIsAuthModalOpen(true);
  };

  // Teacher Workspace Bottom Navigation: Toggles from 1st Term to 2nd Term to 3rd Term
  const handleSwitchTerm = (targetTerm: "1st Term" | "2nd Term" | "3rd Term") => {
    if (metadata.term === targetTerm) return;

    const className = metadata.className || "Grade 10";
    const currentTerm = metadata.term || "1st Term";
    const schoolId = activeSchool?.id || "default_school";

    // 1. Persist current students under current term key
    const currentKey = `class_term_${className}_${currentTerm}`
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "_");
    if (activeSchool) {
      setSchoolScopedData(schoolId, currentKey, students);
    } else {
      try {
        safeLocalStorage.setItem(`tp_${currentKey}`, JSON.stringify(students));
      } catch {}
    }

    // 2. Load target term data if previously saved
    const targetKey = `class_term_${className}_${targetTerm}`
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "_");

    let savedForTarget: StudentRaw[] | null = null;
    if (activeSchool) {
      savedForTarget = getSchoolScopedData<StudentRaw[] | null>(schoolId, targetKey, null);
    }
    if (!savedForTarget || savedForTarget.length === 0) {
      try {
        const local = safeLocalStorage.getItem(`tp_${targetKey}`);
        if (local) {
          const parsed = JSON.parse(local);
          if (Array.isArray(parsed) && parsed.length > 0) {
            savedForTarget = parsed;
          }
        }
      } catch {}
    }

    // Strict Term Isolation: If nothing was done in target term, it becomes completely empty!
    // The results of the first term are NOT seen in second term or third term, and vice versa.
    if (Array.isArray(savedForTarget) && savedForTarget.length > 0) {
      setStudents(savedForTarget);
    } else {
      setStudents([]);
    }

    // 3. Update metadata with new term
    const updatedMeta: ClassMetadata = {
      ...metadata,
      term: targetTerm,
    };
    handleSaveMetadata(updatedMeta);
  };

  // When teacher picks a class, term, and academic session from the modal:
  const handleTeacherSelectClass = (
    className: string,
    selectedTerm?: string,
    academicYear?: string
  ) => {
    setIsTeacherClassPickerOpen(false);

    // Per user instruction:
    // The instruction page in the teachers pages comes out AFTER she has finished choosing class and everything!
    setShowInstructionGuide(true);

    const chosenTerm = selectedTerm || metadata.term || "1st Term";
    const chosenYear = academicYear || metadata.academicYear || "2025/2026";
    const updatedMeta: ClassMetadata = {
      ...metadata,
      className,
      term: chosenTerm,
      academicYear: chosenYear,
    };
    handleSaveMetadata(updatedMeta);

    // If data was previously saved for this class and term, load it!
    const schoolId = activeSchool?.id || "default_school";
    const scopedKey = `class_term_${className}_${chosenTerm}`
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "_");
    let saved: StudentRaw[] | null = null;
    if (activeSchool) {
      saved = getSchoolScopedData<StudentRaw[] | null>(schoolId, scopedKey, null);
    }
    if (!saved || saved.length === 0) {
      try {
        const local = safeLocalStorage.getItem(`tp_${scopedKey}`);
        if (local) {
          const parsed = JSON.parse(local);
          if (Array.isArray(parsed) && parsed.length > 0) saved = parsed;
        }
      } catch {}
    }

    if (Array.isArray(saved) && saved.length > 0) {
      setStudents(saved);
      navigateToTab("matrix");
    } else {
      setStudents([]);
      navigateToTab("capture");
    }
  };

  const handleImportStudentsFromSheet = (
    importedStudents: StudentRaw[],
    importedSubjects?: string[]
  ) => {
    if (importedSubjects && importedSubjects.length > 0) {
      setSubjects(importedSubjects);
    }
    if (importedStudents && importedStudents.length > 0) {
      setStudents(importedStudents);
      if (activeSchool) {
        const scopedKey = `class_term_${metadata.className}_${metadata.term}`
          .toLowerCase()
          .replace(/[^a-z0-9]/g, "_");
        setSchoolScopedData(activeSchool.id, scopedKey, importedStudents);
      }
    }
    navigateToTab("matrix");
  };

  // Instant Mathematical Engine: Computes all subject totals, grand totals, averages,
  // and competition ranks with automatic tie-skipping
  const {
    computedStudents,
    subjectAverages,
    subjectHighest,
    subjectLowest,
    classAverage,
  } = useMemo(() => {
    return computeClassResults(students, subjects);
  }, [students, subjects]);

  // Handle successful Gemini AI Score Extraction
  const handleExtractionComplete = (data: ExtractionResponse) => {
    // 1. Update Class metadata if AI detected it
    if (data.className || data.term || data.academicYear) {
      setMetadata((prev) => {
        const updated = {
          ...prev,
          className: data.className || prev.className,
          term: data.term || prev.term,
          academicYear: data.academicYear || prev.academicYear,
        };
        try {
          safeLocalStorage.setItem("app_class_metadata", JSON.stringify(updated));
        } catch {}
        return updated;
      });
    }

    // 2. Build subjects dynamically on the fly
    const allDetectedSubjectsMap = new Map<string, string>();
    const registerSubj = (raw: string) => {
      if (!raw || typeof raw !== "string") return;
      const cleaned = cleanSubjectName(raw.trim());
      if (!cleaned) return;
      const key = cleaned.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (!allDetectedSubjectsMap.has(key)) {
        allDetectedSubjectsMap.set(key, cleaned);
      }
    };

    (data.subjects || []).forEach(registerSubj);

    if (Array.isArray(data.students)) {
      data.students.forEach((s) => {
        if (Array.isArray(s.subjectScores)) {
          s.subjectScores.forEach((sub) => {
            if (sub?.subject) registerSubj(sub.subject);
          });
        }
        const rawScores = (s as any).scores;
        if (rawScores && typeof rawScores === "object") {
          Object.keys(rawScores).forEach((subj) => {
            if (subj) registerSubj(subj);
          });
        }
      });
    }

    const extractedSubjects =
      allDetectedSubjectsMap.size > 0
        ? Array.from(allDetectedSubjectsMap.values())
        : SAMPLE_SUBJECTS_DEFAULT;
    updateSubjects(extractedSubjects);

    // 3. Populate student rows with extracted test & exam marks
    const newStudents: StudentRaw[] = data.students.map((stu, idx) => {
      // Build raw scores dictionary and confidence maps for this student
      const rawScoreMap: Record<string, { test: number; exam: number }> = {};
      const rawConfMap: Record<string, { test?: number; exam?: number }> = {};
      const rawLowConfMap: Record<string, { test?: boolean; exam?: boolean }> = {};

      if (Array.isArray(stu.subjectScores)) {
        stu.subjectScores.forEach((item: any) => {
          if (item && item.subject) {
            rawScoreMap[item.subject] = {
              test: Math.min(40, Math.max(0, Number(item.test) || 0)),
              exam: Math.min(60, Math.max(0, Number(item.exam) || 0)),
            };

            const tConf = typeof item.testConfidence === "number" ? item.testConfidence : undefined;
            const eConf = typeof item.examConfidence === "number" ? item.examConfidence : undefined;
            const tLow = item.testLowConfidence === true || item.testReviewRequired === true || (tConf !== undefined && tConf < 0.85);
            const eLow = item.examLowConfidence === true || item.examReviewRequired === true || (eConf !== undefined && eConf < 0.85);

            rawConfMap[item.subject] = { test: tConf, exam: eConf };
            if (tLow || eLow) {
              rawLowConfMap[item.subject] = { test: tLow, exam: eLow };
            }
          }
        });
      }

      // Also merge student-level confidence records if provided
      if ((stu as any).scoreConfidence) {
        Object.assign(rawConfMap, (stu as any).scoreConfidence);
      }
      if ((stu as any).lowConfidenceFlags) {
        Object.assign(rawLowConfMap, (stu as any).lowConfidenceFlags);
      }

      const scoreMap: Record<string, { test: number; exam: number }> = {};
      const scoreConfidence: Record<string, { test?: number; exam?: number }> = {};
      const lowConfidenceFlags: Record<string, { test?: boolean; exam?: boolean }> = {};

      extractedSubjects.forEach((subj) => {
        scoreMap[subj] = findScoreForSubject(rawScoreMap, subj);
        if (rawConfMap[subj]) scoreConfidence[subj] = rawConfMap[subj];
        if (rawLowConfMap[subj]) lowConfidenceFlags[subj] = rawLowConfMap[subj];
      });

      const nameConf = (stu as any).nameConfidence ?? (rawConfMap as any).name;
      const isNameLowConf = Boolean(
        (stu as any).nameLowConfidence ||
        (stu as any).nameReviewRequired ||
        (rawLowConfMap as any).name ||
        (nameConf !== undefined && nameConf < 0.85)
      );

      return {
        id: `stu-ai-${idx + 1}-${Date.now()}`,
        name: stu.name || `Student ${idx + 1}`,
        gender: stu.gender || (idx % 2 === 0 ? "F" : "M"),
        rollNumber: `SAR/2026/${String(100 + idx + 1).padStart(3, "0")}`,
        nameConfidence: nameConf,
        nameLowConfidence: isNameLowConf,
        nameReviewRequired: isNameLowConf,
        scores: scoreMap,
        scoreConfidence,
        lowConfidenceFlags,
        reviewRequiredFlags: lowConfidenceFlags,
      };
    });

    if (newStudents.length > 0) {
      updateStudents(newStudents);
    }

    // STRICT PAYMENT LOCK: Every newly extracted score sheet is a brand new batch.
    // Explicitly clear any stale cached payment record so this sheet requires fresh subscription.
    const targetClass = data.className || metadata.className;
    const targetTerm = data.term || metadata.term;
    clearAllPaymentCaches();
    clearPaymentCompleted(metadata.schoolId, targetClass, targetTerm);
    setHasPaidSubscription(false);

    // Immediately pop up the payment-gated preview modal with background blurred
    setIsPaymentGatedModalOpen(true);
  };

  // Cell Update Handlers
  const handleUpdateScore = (
    studentId: string,
    subject: string,
    type: "test" | "exam",
    val: number
  ) => {
    const maxVal = type === "test" ? 40 : 60;
    const cleanVal = Math.min(maxVal, Math.max(0, val));

    updateStudents((prev) =>
      prev.map((s) => {
        if (s.id !== studentId) return s;
        const currentSubj = s.scores[subject] || { test: 0, exam: 0 };
        const updatedLowConf = { ...s.lowConfidenceFlags };
        if (updatedLowConf[subject]) {
          updatedLowConf[subject] = {
            ...updatedLowConf[subject],
            [type]: false, // Cleared because teacher verified/corrected this number
          };
        }
        return {
          ...s,
          scores: {
            ...s.scores,
            [subject]: {
              ...currentSubj,
              [type]: cleanVal,
            },
          },
          lowConfidenceFlags: updatedLowConf,
        };
      })
    );
  };

  // High-performance batch score update (zero lag for 1 to 50+ edits)
  const handleBatchUpdateScores = (
    updates: Array<{
      studentId: string;
      subject: string;
      type: "test" | "exam";
      val: number;
    }>
  ) => {
    if (updates.length === 0) return;
    updateStudents((prev) => {
      const studentMap = new Map(
        prev.map((s) => [
          s.id,
          {
            ...s,
            scores: { ...s.scores },
            lowConfidenceFlags: s.lowConfidenceFlags ? { ...s.lowConfidenceFlags } : {},
          },
        ])
      );
      for (const u of updates) {
        const student = studentMap.get(u.studentId);
        if (!student) continue;
        const maxVal = u.type === "test" ? 40 : 60;
        const cleanVal = Math.min(maxVal, Math.max(0, u.val));
        const currentSubj = student.scores[u.subject] || { test: 0, exam: 0 };
        student.scores[u.subject] = {
          ...currentSubj,
          [u.type]: cleanVal,
        };
        // Cleared because teacher verified/corrected this number
        if (student.lowConfidenceFlags && student.lowConfidenceFlags[u.subject]) {
          student.lowConfidenceFlags[u.subject] = {
            ...student.lowConfidenceFlags[u.subject],
            [u.type]: false,
          };
        }
      }
      return Array.from(studentMap.values());
    });
  };

  // Student Name updates directly inline
  const handleUpdateStudentName = (studentId: string, newName: string) => {
    updateStudents((prev) =>
      prev.map((s) =>
        s.id === studentId
          ? {
              ...s,
              name: newName,
              nameLowConfidence: false,
              nameReviewRequired: false,
            }
          : s
      )
    );
  };

  // Dynamic Subject Add/Remove
  const handleAddSubject = (subjectName: string) => {
    const trimmed = subjectName.trim();
    if (!trimmed || subjects.includes(trimmed)) return;
    updateSubjects((prev) => [...prev, trimmed]);
    updateStudents((prev) =>
      prev.map((s) => ({
        ...s,
        scores: {
          ...s.scores,
          [trimmed]: { test: 0, exam: 0 },
        },
      }))
    );
  };

  const handleRemoveSubject = (subjectName: string) => {
    if (subjects.length <= 1) return;
    updateSubjects((prev) => prev.filter((sub) => sub !== subjectName));
    updateStudents((prev) =>
      prev.map((s) => {
        const copy = { ...s.scores };
        delete copy[subjectName];
        return { ...s, scores: copy };
      })
    );
  };

  // Dynamic Student Add/Remove
  const handleAddStudent = (name?: string, gender: string = "M") => {
    const trimmed = (name && typeof name === "string" ? name.trim() : "") || `Student ${students.length + 1}`;
    const defaultScores: Record<string, { test: number; exam: number }> = {};
    subjects.forEach((sub) => {
      defaultScores[sub] = { test: 0, exam: 0 };
    });

    const newStudent: StudentRaw = {
      id: `stu-custom-${Date.now()}`,
      name: trimmed,
      gender,
      rollNumber: `KQ/2026/${String(students.length + 1).padStart(3, "0")}`,
      scores: defaultScores,
    };

    updateStudents((prev) => [...prev, newStudent]);
  };

  // Remove Student Row
  const handleRemoveStudent = (studentId: string) => {
    updateStudents((prev) => prev.filter((s) => s.id !== studentId));
  };

  // Reset to default demo data
  const handleResetData = () => {
    handleSaveMetadata(DEFAULT_CLASS_META);
    updateSubjects(SAMPLE_SUBJECTS_DEFAULT);
    updateStudents(SAMPLE_STUDENTS_DEFAULT);
  };

  const handleNavigateToReportCards = (studentId?: string) => {
    if (studentId) {
      setSelectedReportStudentId(studentId);
    }
    navigateToTab("report");
  };

  const handlePrintAll = () => {
    navigateToTab("report");
    setTimeout(() => {
      window.print();
    }, 200);
  };

  // Counts of students recorded in each term for the active class
  const termStudentCounts = useMemo(() => {
    const className = metadata.className || "Grade 10";
    const schoolId = activeSchool?.id || "default_school";
    const termsList: Array<"1st Term" | "2nd Term" | "3rd Term"> = [
      "1st Term",
      "2nd Term",
      "3rd Term",
    ];

    const counts: Record<"1st Term" | "2nd Term" | "3rd Term", number> = {
      "1st Term": 0,
      "2nd Term": 0,
      "3rd Term": 0,
    };

    termsList.forEach((t) => {
      if (metadata.term === t) {
        counts[t] = students.length;
        return;
      }
      const key = `class_term_${className}_${t}`
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "_");
      let saved: StudentRaw[] | null = null;
      if (activeSchool) {
        saved = getSchoolScopedData<StudentRaw[] | null>(schoolId, key, null);
      }
      if (!saved || saved.length === 0) {
        try {
          const local = safeLocalStorage.getItem(`tp_${key}`);
          if (local) {
            const parsed = JSON.parse(local);
            if (Array.isArray(parsed)) saved = parsed;
          }
        } catch {}
      }
      counts[t] = saved && Array.isArray(saved) ? saved.length : 0;
    });

    return counts;
  }, [metadata.className, metadata.term, students.length, activeSchool]);

  const hasAdminSheet = Boolean(extractSpreadsheetId(adminSheetUrl));

  // If user has not entered the portal, render ONLY the Intro Page with 100% solid opaque background!
  // This completely eliminates any bleed-through or visibility of the workspace underneath.
  if (!hasEnteredPortal) {
    return (
      <div
        className="fixed inset-0 z-[9999] w-full h-full bg-[#0B0F19] intro-solid-bg text-slate-50 overflow-y-auto overflow-x-hidden select-none antialiased"
        style={{ backgroundColor: "#0B0F19", opacity: 1 }}
      >
        <MoonEntranceGate
          onEnter={handleEnterFromMoonGate}
          activeSchool={activeSchool}
          schoolName={metadata.schoolName || activeSchool?.schoolName}
          schoolMotto={activeSchool?.schoolMotto || metadata.schoolMotto}
          schoolLogo={activeSchool?.schoolLogo || metadata.schoolLogoUrl}
          onOpenAuthModal={handleOpenLoginFromRegisterButton}
          isTeacherSession={isTeacherSession}
        />

        {/* Multi-Tenant School Registration & Login Modal for Intro Page */}
        <SchoolAuthModal
          isOpen={isAuthModalOpen}
          onClose={() => setIsAuthModalOpen(false)}
          activeSchool={activeSchool}
          onLoginSuccess={handleLoginSuccess}
          onLogout={handleLogout}
          onSchoolRegistered={handleSchoolRegistered}
          initialMode={authModalMode}
          adminSheetUrl={adminSheetUrl}
        />

        {/* Class Selection Modal if needed during auth flow */}
        {activeSchool && (
          <TeacherClassPickerModal
            isOpen={isTeacherClassPickerOpen}
            school={activeSchool}
            onSelectClass={handleTeacherSelectClass}
            onClose={() => setIsTeacherClassPickerOpen(false)}
            currentTerm={metadata.term}
            currentAcademicYear={metadata.academicYear}
          />
        )}
      </div>
    );
  }

  return (
    <div
      className={`min-h-[100dvh] w-full max-w-full overflow-x-clip theme-${themeConfig.palette} font-theme-${themeConfig.fontFamily} theme-mode-${themeConfig.mode} bg-[#0B0F19] text-[#F8FAFC] flex flex-col antialiased transition-colors duration-200`}
      style={{
        fontFamily: "var(--app-font-family, inherit)",
      }}
    >
      {/* 1. Top Navbar */}
      <PortalHeader
        currentTab={currentTab}
        onTabChange={navigateToTab}
        metadata={metadata}
        onOpenSettings={() => {
          setAuthModalMode("dashboard");
          setIsAuthModalOpen(true);
        }}
        onOpenClassSetup={() => setIsClassSetupModalOpen(true)}
        onResetData={handleResetData}
        onPrintAll={handlePrintAll}
        onOpenMoonGate={() => setHasEnteredPortal(false)}
        studentCount={students.length}
        classAverage={classAverage}
        themeConfig={themeConfig}
        onThemeChange={handleThemeChange}
        adminSheetConnected={hasAdminSheet}
        activeSchool={activeSchool}
        onOpenAuthModal={() => setIsAuthModalOpen(true)}
        onOpenTeacherInvite={() => setIsTeacherInviteModalOpen(true)}
        onSwitchClass={() => setIsTeacherClassPickerOpen(true)}
        onOpenResultsHub={() => setIsResultsHubOpen(true)}
        onOpenClassWork={() => setIsTeacherClassWorkOpen(true)}
        onOpenHeadAdmin={() => setIsHeadAdminOpen(true)}
        isTeacherSession={isTeacherSession}
        hasPaidSubscription={hasPaidSubscription}
        onOpenPaymentModal={() => setIsPaymentGatedModalOpen(true)}
      />

      {/* 2. Central Content Container (Balanced for Desktop: 1280px to 1440px, centered horizontally) */}
      <div className="flex-1 w-full max-w-[1280px] xl:max-w-[1380px] 2xl:max-w-[1440px] mx-auto px-3 sm:px-6 py-3 sm:py-6 central-content-container">
        <main className="w-full">
          {/* 1. Score Capture View: Kept mounted so uploaded images, inputs, and exact location are never wiped */}
          <div className={currentTab === "capture" ? "w-full" : "hidden"} key="tab-view-capture">
            <ScoreCaptureView
              onExtractionComplete={handleExtractionComplete}
              onNavigateToMatrix={() => navigateToTab("matrix")}
              adminSheetUrl={adminSheetUrl}
              onAdminSheetUrlChange={handleAdminSheetUrlChange}
              metadata={metadata}
              onOpenClassSetup={() => setIsClassSetupModalOpen(true)}
              onUpdateMetadata={setMetadata}
              isTeacherSession={isTeacherSession}
              isOpenInstructions={showInstructionGuide}
              onCloseInstructions={() => setShowInstructionGuide(false)}
              onOpenAuthModal={handleOpenLoginFromRegisterButton}
              activeSchool={activeSchool}
              hasPaidSubscription={hasPaidSubscription}
              onOpenPaymentModal={() => setIsPaymentGatedModalOpen(true)}
            />
          </div>

          {/* 2. Dynamic Sheet Matrix View */}
          <div className={currentTab === "matrix" ? "w-full" : "hidden"} key="tab-view-matrix">
            <DynamicSheetMatrix
              isActive={currentTab === "matrix"}
              students={students}
              subjects={subjects}
              computedStudents={computedStudents}
              metadata={metadata}
              classAverage={classAverage}
              subjectAverages={subjectAverages}
              subjectHighest={subjectHighest}
              onUpdateScore={handleUpdateScore}
              onBatchUpdateScores={handleBatchUpdateScores}
              onUpdateStudentName={handleUpdateStudentName}
              onAddSubject={handleAddSubject}
              onRemoveSubject={handleRemoveSubject}
              onAddStudent={handleAddStudent}
              onRemoveStudent={handleRemoveStudent}
              onNavigateToReportCards={handleNavigateToReportCards}
              adminSheetUrl={adminSheetUrl}
              onAdminSheetUrlChange={handleAdminSheetUrlChange}
              onImportStudents={handleImportStudentsFromSheet}
              onUpdateMetadata={(updater) => {
                const nextMeta = typeof updater === 'function' ? updater(metadata) : updater;
                handleSaveMetadata(nextMeta);
              }}
              isTeacherSession={isTeacherSession}
              hasPaidSubscription={hasPaidSubscription}
              onOpenPaymentModal={() => setIsPaymentGatedModalOpen(true)}
              onSwitchTerm={handleSwitchTerm}
            />
          </div>

          {/* 3. Report Card Viewer */}
          <div className={currentTab === "report" ? "w-full" : "hidden"} key="tab-view-report">
            <ReportCardViewer
              isActive={currentTab === "report"}
              students={computedStudents}
              rawStudents={students}
              metadata={metadata}
              selectedStudentId={selectedReportStudentId}
              subjects={subjects}
              classAverage={classAverage}
              onNavigateToMatrix={() => navigateToTab("matrix")}
              adminSheetUrl={adminSheetUrl}
              onUpdateTermScore={handleUpdateTermScore}
              hasPaidSubscription={hasPaidSubscription}
              onOpenPaymentModal={() => setIsPaymentGatedModalOpen(true)}
            />
          </div>
        </main>
      </div>

      {/* 3. Pop-out Class & Admin Setup Form Modal (with Teacher Picture & Crest Upload) */}
      <ClassSetupModal
        isOpen={isClassSetupModalOpen && !isTeacherSession}
        onClose={() => setIsClassSetupModalOpen(false)}
        metadata={metadata}
        onSaveMetadata={handleSaveMetadata}
        adminSheetUrl={adminSheetUrl}
        onAdminSheetUrlChange={handleAdminSheetUrlChange}
      />

      {/* 4. Full School & Term Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        metadata={metadata}
        onSaveMetadata={handleSaveMetadata}
        onOpenClassSetup={() => setIsClassSetupModalOpen(true)}
        isTeacherSession={isTeacherSession}
      />

      {/* 5. Supabase Multi-Tenant School Registration & Login Modal */}
      <SchoolAuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        activeSchool={activeSchool}
        onLoginSuccess={handleLoginSuccess}
        onLogout={handleLogout}
        onSchoolRegistered={handleSchoolRegistered}
        initialMode={authModalMode}
        onOpenResultsHub={() => setIsResultsHubOpen(true)}
        onOpenHeadAdmin={() => setIsHeadAdminOpen(true)}
        adminSheetUrl={adminSheetUrl}
      />

      {/* 6. Admin Shareable Teacher Invite Modal (Pops out after registration & accessible via navbar) */}
      {activeSchool && (
        <TeacherInviteModal
          isOpen={isTeacherInviteModalOpen}
          onClose={() => setIsTeacherInviteModalOpen(false)}
          school={activeSchool}
        />
      )}

      {/* 7. Teacher Class Picker Modal (Triggered on link entry or class switch) */}
      {activeSchool && (
        <TeacherClassPickerModal
          isOpen={isTeacherClassPickerOpen}
          school={activeSchool}
          onSelectClass={handleTeacherSelectClass}
          onClose={() => setIsTeacherClassPickerOpen(false)}
          currentTerm={metadata.term}
          currentAcademicYear={metadata.academicYear}
        />
      )}

      {/* 8. Head Administrator Dashboard Modal (/admin - boboike600@gmail.com / qweasdzxc) */}
      <HeadAdminDashboardModal
        isOpen={isHeadAdminOpen}
        onClose={() => setIsHeadAdminOpen(false)}
      />

      {/* 9. School Admin Results Hub Modal (Extra Page: Live Classes Worked On & Broadsheet Opener) */}
      {activeSchool && (
        <SchoolAdminResultsHubModalAny
          isOpen={isResultsHubOpen}
          onClose={() => setIsResultsHubOpen(false)}
          school={activeSchool}
          adminSheetUrl={adminSheetUrl}
        />
      )}

      {/* 10. Teacher Class Work Page (Teacher Monitoring & Direct Silent Sync) */}
      <TeacherClassWorkPageAny
        isOpen={isTeacherClassWorkOpen}
        onClose={() => setIsTeacherClassWorkOpen(false)}
        metadata={metadata}
        students={students}
        subjects={subjects}
        computedStudents={computedStudents}
        school={activeSchool}
        inviteDuration={teacherInviteDuration}
        inviteExpiresAt={teacherInviteExpiresAt}
        onTriggerSync={async () => {
          const token = await requestGoogleAccessToken(false);
          const targetId = extractSpreadsheetId(adminSheetUrl) || undefined;
          const res = await exportToGoogleSheet({
            metadata,
            students,
            subjects,
            computedStudents,
            token,
            targetSpreadsheetId: targetId,
          });
          const compMap = new Map();
          computedStudents.forEach((c) => compMap.set(c.id, c));
          await saveTeacherSyncLog({
            id: `sync_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
            school_id: activeSchool?.id || "default_school",
            teacher_name: metadata.teacherName || "Teacher",
            class_name: metadata.className || "Class",
            term: metadata.term || "1st Term",
            academic_year: metadata.academicYear || "2025/2026",
            generated_sheet_url: res.spreadsheetUrl,
            spreadsheet_id: res.spreadsheetId,
            sheet_title: res.sheetTitle,
            student_count: students.length,
            synced_at: new Date().toISOString(),
            status: "synced",
            class_arm: (metadata as any).classArm || undefined,
            average_percentage: classAverage,
            student_data: {
              students: students.map((s) => ({
                id: s.id,
                name: s.name,
                gender: s.gender,
                scores: s.scores,
                totalScore: compMap.get(s.id)?.grandTotal || 0,
                average: compMap.get(s.id)?.averagePercentage || 0,
                position: compMap.get(s.id)?.classPosition || 0,
              })),
              subjects,
            },
          });
          return res.spreadsheetUrl;
        }}
      />

      {/* 8. Payment-Gated Sync Modal (Squad Co Integration) */}
      <PaymentGatedSyncModal
        isOpen={isPaymentGatedModalOpen}
        onClose={() => setIsPaymentGatedModalOpen(false)}
        students={students}
        computedStudents={computedStudents}
        subjects={subjects}
        metadata={metadata}
        activeSchool={activeSchool}
        onPaymentSuccess={(ref) => {
          const isSandbox = ref?.startsWith("SANDBOX_") || isSandboxModeActive(metadata.schoolId);
          markPaymentCompleted(metadata.schoolId, metadata.className, metadata.term, ref, isSandbox);
          setHasPaidSubscription(true);
          setIsPaymentGatedModalOpen(false);
          navigateToTab("matrix");
        }}
      />
    </div>
  );
}
