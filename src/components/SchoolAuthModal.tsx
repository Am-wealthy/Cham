import React, { useState, useRef, useEffect } from "react";
import {
  School,
  Upload,
  Sparkles,
  Lock,
  Mail,
  User,
  ShieldCheck,
  Check,
  X,
  Palette,
  Layers,
  ArrowRight,
  LogOut,
  AlertCircle,
  Eye,
  EyeOff,
  Image as ImageIcon,
  GraduationCap,
  Plus,
  ArrowLeft,
  Copy,
  ExternalLink,
  Loader2,
  HardDrive,
  MapPin,
  ShieldAlert,
  Quote,
} from "lucide-react";
import {
  SchoolAccount,
  SchoolSection,
  SchoolTheme,
  FontFamilyId,
  TeacherInviteDuration,
} from "../types";
import {
  registerSchoolAccount,
  loginSchoolAccount,
  PRESET_SCHOOL_THEMES,
  getRegisteredSchools,
  SECTION_CLASSES,
  updateSchoolGoogleDriveFolder,
  extractFolderIdFromInput,
  generateTeacherInviteLink,
} from "../utils/supabaseClient";
import { safeDispatchEvent } from "../utils/safeEvents";

interface SchoolAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeSchool: SchoolAccount | null;
  onLoginSuccess: (school: SchoolAccount, isFirstLogin?: boolean) => void;
  onLogout: () => void;
  initialMode?: "dashboard" | "login" | "register";
  onOpenResultsHub?: () => void;
  onOpenHeadAdmin?: () => void;
  adminSheetUrl?: string;
  onSchoolRegistered?: (school: SchoolAccount) => void;
}

// Curated default crest badge icons with official website emblem first
export const SAMPLE_CREST_SVGS = [
  {
    id: "crest-website-logo",
    name: "Teachers Pride Official Emblem",
    url: "/assets/website_logo_square.jpg",
  },
  {
    id: "crest-eagle",
    name: "Golden Eagle Crest",
    url: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><circle cx='50' cy='50' r='48' fill='%230A3D62' stroke='%23D4AF37' stroke-width='4'/><polygon points='50,16 62,38 86,38 66,54 74,78 50,62 26,78 34,54 14,38 38,38' fill='%23D4AF37'/><circle cx='50' cy='50' r='14' fill='%23051F33' stroke='%23D4AF37' stroke-width='2'/></svg>",
  },
  {
    id: "crest-torch",
    name: "Torch of Wisdom",
    url: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><circle cx='50' cy='50' r='48' fill='%230B5345' stroke='%2334D399' stroke-width='4'/><path d='M50 20 L58 35 L42 35 Z' fill='%23F5B041'/><path d='M44 35 L56 35 L53 65 L47 65 Z' fill='%23D4AF37'/><rect x='42' y='65' width='16' height='15' rx='3' fill='%2306362C'/></svg>",
  },
  {
    id: "crest-crown",
    name: "Royal Crown & Shield",
    url: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><circle cx='50' cy='50' r='48' fill='%238B0000' stroke='%23F5B041' stroke-width='4'/><path d='M30 38 L40 50 L50 32 L60 50 L70 38 L68 68 L32 68 Z' fill='%23F5B041' stroke='%23FFF' stroke-width='1.5'/></svg>",
  },
  {
    id: "crest-book",
    name: "Open Book of Light",
    url: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><circle cx='50' cy='50' r='48' fill='%230A66C2' stroke='%2370B5F9' stroke-width='4'/><path d='M25 45 C35 40 45 42 50 48 C55 42 65 40 75 45 L75 75 C65 70 55 72 50 78 C45 72 35 70 25 75 Z' fill='%23FFF' stroke='%2370B5F9' stroke-width='2'/></svg>",
  },
];

export const SchoolAuthModal: React.FC<SchoolAuthModalProps> = ({
  isOpen,
  onClose,
  activeSchool,
  onLoginSuccess,
  onLogout,
  initialMode = "login",
  onOpenResultsHub,
  onOpenHeadAdmin,
  adminSheetUrl,
  onSchoolRegistered,
}) => {
  const [authMode, setAuthMode] = useState<"dashboard" | "login" | "register">(
    activeSchool ? "dashboard" : (initialMode === "dashboard" ? "login" : initialMode)
  );

  // Google Drive SaaS Multi-School Folder Integration State
  const [driveFolderInput, setDriveFolderInput] = useState<string>(() => {
    return activeSchool?.adminSheetUrl || activeSchool?.googleDriveFolderId || activeSchool?.google_drive_folder_id || adminSheetUrl || "";
  });
  const [isVerifyingDrive, setIsVerifyingDrive] = useState<boolean>(false);
  const [driveVerifySuccess, setDriveVerifySuccess] = useState<string | null>(() => {
    return (activeSchool?.googleDriveFolderId || activeSchool?.google_drive_folder_id || activeSchool?.adminSheetUrl || adminSheetUrl) ? "✓ Connection Verified ✓" : null;
  });
  const [driveVerifyError, setDriveVerifyError] = useState<string | null>(null);
  const [copiedInviteLink, setCopiedInviteLink] = useState<boolean>(false);
  const [inviteDuration, setInviteDuration] = useState<TeacherInviteDuration>(() => {
    return activeSchool?.inviteDurationOption || "24hrs";
  });

  const handleCopyInviteLink = () => {
    if (!activeSchool) return;
    const url = generateTeacherInviteLink(activeSchool, inviteDuration);
    navigator.clipboard.writeText(url);
    setCopiedInviteLink(true);
    setTimeout(() => setCopiedInviteLink(false), 2500);
  };

  const handleVerifyAndSaveDrive = async () => {
    if (!activeSchool) {
      setDriveVerifyError("No active school session found. Please sign in first.");
      return;
    }
    const folderId = extractFolderIdFromInput(driveFolderInput);
    if (!folderId) {
      setDriveVerifyError("Please enter a valid Google Sheet or Google Drive folder link.");
      return;
    }
    setIsVerifyingDrive(true);
    setDriveVerifyError(null);
    setDriveVerifySuccess(null);
    try {
      const res = await updateSchoolGoogleDriveFolder(activeSchool.id, folderId);
      if (!res.success) {
        setDriveVerifyError(res.error || "Failed to verify access. Please ensure access permissions are set to 'Editor'.");
      } else {
        const successLabel = res.isSpreadsheet
          ? `Master Broadsheet Connected: ${res.folderName || "Spreadsheet"}`
          : `Google Drive Folder Connected: ${res.folderName || "Folder"}`;
        setDriveVerifySuccess(successLabel);
        activeSchool.googleDriveFolderId = folderId;
        activeSchool.google_drive_folder_id = folderId;
        if (res.spreadsheetUrl) {
          activeSchool.adminSheetUrl = res.spreadsheetUrl;
        }
      }
    } catch (err: any) {
      setDriveVerifyError(err.message || "Failed to update Google Drive connection.");
    } finally {
      setIsVerifyingDrive(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      if (initialMode === "dashboard" && activeSchool) {
        setAuthMode("dashboard");
      } else if (activeSchool) {
        setAuthMode("dashboard");
      } else {
        setAuthMode(initialMode === "dashboard" ? "login" : initialMode);
      }
      setErrorMessage(null);
      setSuccessNotice(null);
      const initialSheet = activeSchool?.adminSheetUrl || activeSchool?.googleDriveFolderId || activeSchool?.google_drive_folder_id || adminSheetUrl || "";
      if (initialSheet) {
        setDriveFolderInput(initialSheet);
      }
      if (activeSchool?.googleDriveFolderId || activeSchool?.google_drive_folder_id || activeSchool?.adminSheetUrl || adminSheetUrl) {
        setDriveVerifySuccess("✓ Connection Verified ✓");
      }
    }
  }, [isOpen, activeSchool, initialMode, adminSheetUrl]);

  // Handle escape key to close modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Registration Form States
  const [registrationType, setRegistrationType] = useState<"individual" | "school">("individual");
  const [teacherName, setTeacherName] = useState<string>("");
  const [primaryClass, setPrimaryClass] = useState<string>("");
  const [taughtSubjects, setTaughtSubjects] = useState<string>("");
  const [schoolName, setSchoolName] = useState<string>("");
  const [schoolMotto, setSchoolMotto] = useState<string>("");
  const [schoolLogo, setSchoolLogo] = useState<string>(SAMPLE_CREST_SVGS[0].url);
  const [principalName, setPrincipalName] = useState<string>("");
  const [adminEmail, setAdminEmail] = useState<string>("");
  const [lga, setLga] = useState<string>("");
  const [stateName, setStateName] = useState<string>("");
  const [schoolAddress, setSchoolAddress] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [confirmPassword, setConfirmPassword] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [sections, setSections] = useState<SchoolSection[]>([
    "Primary",
    "Secondary",
  ]);
  const [selectedThemePreset, setSelectedThemePreset] = useState<string>(
    PRESET_SCHOOL_THEMES[0].id
  );
  const [customPrimaryColor, setCustomPrimaryColor] = useState<string>(
    PRESET_SCHOOL_THEMES[0].theme.primaryColor
  );
  const [customAccentColor, setCustomAccentColor] = useState<string>(
    PRESET_SCHOOL_THEMES[0].theme.accentColor
  );
  const [selectedFont, setSelectedFont] = useState<FontFamilyId>("sans");

  // Registration sub-step tab: "profile" | "classes"
  const [regSubTab, setRegSubTab] = useState<"profile" | "classes">("profile");
  const [selectedClasses, setSelectedClasses] = useState<string[]>(() => {
    return [
      ...SECTION_CLASSES["Primary"],
      ...SECTION_CLASSES["Secondary"],
    ];
  });
  const [newCustomClass, setNewCustomClass] = useState<string>("");
  const [hasJustRegistered, setHasJustRegistered] = useState<boolean>(false);

  // Login Form States
  const [loginEmail, setLoginEmail] = useState<string>("");
  const [loginPassword, setLoginPassword] = useState<string>("");
  const [showLoginPassword, setShowLoginPassword] = useState<boolean>(false);

  // Status & Feedback
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  // Toggle school section (multi-select allowed)
  const toggleSection = (sec: SchoolSection) => {
    setSections((prev) => {
      let updated: SchoolSection[];
      if (prev.includes(sec)) {
        if (prev.length === 1) return prev; // At least one section required
        updated = prev.filter((s) => s !== sec);
      } else {
        updated = [...prev, sec];
      }

      // Auto-update selected classes to match the new sections
      const defaultClassesForSections: string[] = [];
      updated.forEach((s) => {
        if (SECTION_CLASSES[s]) {
          defaultClassesForSections.push(...SECTION_CLASSES[s]);
        }
      });

      setSelectedClasses((current) => {
        // Keep active classes that belong to the active sections or any custom ones
        const kept = current.filter((cls) =>
          updated.some((s) => SECTION_CLASSES[s]?.includes(cls))
        );
        const combined = Array.from(new Set([...kept, ...defaultClassesForSections]));
        return combined.length > 0 ? combined : defaultClassesForSections;
      });

      return updated;
    });
  };

  // Toggle individual class in class picker
  const toggleClass = (className: string) => {
    setSelectedClasses((prev) =>
      prev.includes(className)
        ? prev.filter((c) => c !== className)
        : [...prev, className]
    );
  };

  // Select all classes for a specific section
  const selectAllForSection = (sec: SchoolSection) => {
    const secClasses = SECTION_CLASSES[sec] || [];
    setSelectedClasses((prev) => Array.from(new Set([...prev, ...secClasses])));
  };

  // Deselect all classes for a specific section
  const clearForSection = (sec: SchoolSection) => {
    const secClasses = SECTION_CLASSES[sec] || [];
    setSelectedClasses((prev) => prev.filter((c) => !secClasses.includes(c)));
  };

  // Add custom class or arm (e.g. Primary 2 Gold or JSS 1A)
  const handleAddCustomClass = () => {
    const trimmed = newCustomClass.trim();
    if (!trimmed) return;
    if (!selectedClasses.includes(trimmed)) {
      setSelectedClasses((prev) => [...prev, trimmed]);
    }
    setNewCustomClass("");
  };

  // Validate step 1 profile fields before proceeding to step 2
  const validateProfileStep = (): boolean => {
    if (registrationType === "individual") {
      if (!teacherName.trim()) {
        setErrorMessage("Please enter your Full Name (Teacher / Educator Name).");
        return false;
      }
      const upperName = schoolName.trim().toUpperCase();
      if (!upperName) {
        setErrorMessage("Please enter the School or Academy name in CAPITAL LETTERS.");
        return false;
      }
      if (!adminEmail.trim()) {
        setErrorMessage("Please enter your Email address.");
        return false;
      }
      if (password.length < 6) {
        setErrorMessage("Password must be at least 6 characters long.");
        return false;
      }
      if (password !== confirmPassword) {
        setErrorMessage("Passwords do not match.");
        return false;
      }
      setErrorMessage(null);
      return true;
    }

    const upperName = schoolName.trim().toUpperCase();
    if (!upperName) {
      setErrorMessage("Please enter the name of the school in CAPITAL LETTERS.");
      return false;
    }
    if (!schoolMotto.trim()) {
      setErrorMessage("Please enter the School Motto (e.g. Excellence, Knowledge & Virtue).");
      return false;
    }
    if (!principalName.trim()) {
      setErrorMessage("Please enter the Principal's Name.");
      return false;
    }
    if (!adminEmail.trim()) {
      setErrorMessage("Please enter the Admin Email address.");
      return false;
    }
    if (!lga.trim()) {
      setErrorMessage("Please enter the Local Government Area (LGA).");
      return false;
    }
    if (!stateName.trim()) {
      setErrorMessage("Please enter the State where the school is located.");
      return false;
    }
    if (!schoolAddress.trim()) {
      setErrorMessage("Please enter the School Address for Google Sheets headers.");
      return false;
    }
    if (password.length < 6) {
      setErrorMessage("Password must be at least 6 characters long.");
      return false;
    }
    if (password !== confirmPassword) {
      setErrorMessage("Passwords do not match.");
      return false;
    }
    if (sections.length === 0) {
      setErrorMessage("Please select at least one Section (Nursery, Primary, or Secondary).");
      return false;
    }
    setErrorMessage(null);
    return true;
  };

  // Handle Logo Upload from Local Device
  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setErrorMessage("Please select a valid image file (PNG, JPG, SVG, WebP).");
      return;
    }

    const reader = new FileReader();
    reader.onload = (loadEvt) => {
      const result = loadEvt.target?.result as string;
      if (result) {
        setSchoolLogo(result);
        setErrorMessage(null);
      }
    };
    reader.readAsDataURL(file);
  };

  // Handle Theme Preset Change
  const handleThemePresetSelect = (presetId: string) => {
    setSelectedThemePreset(presetId);
    const found = PRESET_SCHOOL_THEMES.find((p) => p.id === presetId);
    if (found) {
      setCustomPrimaryColor(found.theme.primaryColor);
      setCustomAccentColor(found.theme.accentColor);
      setSelectedFont(found.theme.fontFamily);
    }
  };

  // Handle Registration Submit
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessNotice(null);

    const isIndiv = registrationType === "individual";
    const upperName = schoolName.trim().toUpperCase();

    if (isIndiv) {
      if (!teacherName.trim()) {
        setErrorMessage("Please enter your Full Name.");
        setRegSubTab("profile");
        return;
      }
      if (!upperName) {
        setErrorMessage("Please enter your School or Academy name in CAPITAL LETTERS.");
        setRegSubTab("profile");
        return;
      }
      if (!adminEmail.trim()) {
        setErrorMessage("Please enter your Email address.");
        setRegSubTab("profile");
        return;
      }
      if (password.length < 6) {
        setErrorMessage("Password must be at least 6 characters long.");
        setRegSubTab("profile");
        return;
      }
      if (password !== confirmPassword) {
        setErrorMessage("Passwords do not match.");
        setRegSubTab("profile");
        return;
      }
      if (selectedClasses.length === 0) {
        setErrorMessage("Please select at least one Class that you teach.");
        setRegSubTab("classes");
        return;
      }
    } else {
      if (!upperName) {
        setErrorMessage("Please enter the name of the school in CAPITAL LETTERS.");
        setRegSubTab("profile");
        return;
      }
      if (!schoolMotto.trim()) {
        setErrorMessage("Please enter the School Motto (e.g. Excellence, Knowledge & Virtue).");
        setRegSubTab("profile");
        return;
      }
      if (!principalName.trim()) {
        setErrorMessage("Please enter the Principal's Name.");
        setRegSubTab("profile");
        return;
      }
      if (!adminEmail.trim()) {
        setErrorMessage("Please enter the Admin Email address.");
        setRegSubTab("profile");
        return;
      }
      if (password.length < 6) {
        setErrorMessage("Password must be at least 6 characters long.");
        setRegSubTab("profile");
        return;
      }
      if (password !== confirmPassword) {
        setErrorMessage("Passwords do not match.");
        setRegSubTab("profile");
        return;
      }
      if (sections.length === 0) {
        setErrorMessage("Please select at least one Section (Nursery, Primary, or Secondary).");
        setRegSubTab("profile");
        return;
      }
      if (selectedClasses.length === 0) {
        setErrorMessage("Please select at least one Class for your school.");
        setRegSubTab("classes");
        return;
      }
    }

    setIsSubmitting(true);

    const chosenTheme: SchoolTheme = {
      primaryColor: customPrimaryColor,
      secondaryColor: customPrimaryColor,
      accentColor: customAccentColor,
      fontFamily: selectedFont,
      mode: "dark",
      presetName:
        PRESET_SCHOOL_THEMES.find((p) => p.id === selectedThemePreset)?.name ||
        (isIndiv ? "Educator Workspace Theme" : "Custom School Theme"),
    };

    // Auto-derive sections from selected classes for individual teachers if needed
    let activeSections = sections;
    if (isIndiv) {
      const derivedSecs: SchoolSection[] = [];
      if (selectedClasses.some((c) => SECTION_CLASSES["Nursery"]?.includes(c))) derivedSecs.push("Nursery");
      if (selectedClasses.some((c) => SECTION_CLASSES["Primary"]?.includes(c))) derivedSecs.push("Primary");
      if (selectedClasses.some((c) => SECTION_CLASSES["Secondary"]?.includes(c))) derivedSecs.push("Secondary");
      activeSections = derivedSecs.length > 0 ? derivedSecs : ["Primary"];
    }

    const effectivePrimaryClass = primaryClass || selectedClasses[0] || "Primary 1";
    const subjectsArray = taughtSubjects.split(",").map((s) => s.trim()).filter(Boolean);

    const result = await registerSchoolAccount({
      schoolName: upperName,
      schoolLogo: schoolLogo || SAMPLE_CREST_SVGS[0].url,
      schoolMotto: (schoolMotto || "Excellence, Knowledge & Virtue").trim(),
      principalName: isIndiv ? teacherName.trim() : principalName.trim(),
      adminEmail: adminEmail.trim(),
      password,
      sections: activeSections,
      registeredClasses: selectedClasses,
      theme: chosenTheme,
      lga: lga.trim(),
      state: stateName.trim(),
      schoolAddress: schoolAddress.trim(),
      accountType: isIndiv ? "individual" : "school",
      teacherName: isIndiv ? teacherName.trim() : undefined,
      primaryClass: effectivePrimaryClass,
      taughtSubjects: subjectsArray.length > 0 ? subjectsArray : undefined,
    });

    setIsSubmitting(false);

    if (!result.success) {
      setErrorMessage(result.error || "Failed to register account.");
      return;
    }

    if (result.schoolAccount && onSchoolRegistered) {
      onSchoolRegistered(result.schoolAccount);
    }

    if (isIndiv && result.schoolAccount) {
      // Individual educator: Instant login and direct navigation to upload sheet!
      onLoginSuccess(result.schoolAccount, true);
      safeDispatchEvent("navigate_to_tab", { tab: "capture" });
      onClose();
      return;
    }

    // User requirement for school institution: "After registration the user must login"
    setHasJustRegistered(true);
    setSuccessNotice(
      `School registered successfully for ${upperName}. Please enter your password to sign in and generate your Staff Direct Link.`
    );
    setLoginEmail(adminEmail.trim());
    setLoginPassword("");
    setAuthMode("login");
  };

  // Handle Login Submit
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessNotice(null);

    if (!loginEmail.trim()) {
      setErrorMessage("Please enter your admin email.");
      return;
    }
    if (!loginPassword) {
      setErrorMessage("Please enter your password.");
      return;
    }

    setIsSubmitting(true);

    const result = await loginSchoolAccount(loginEmail, loginPassword);
    setIsSubmitting(false);

    if (!result.success || !result.schoolAccount) {
      setErrorMessage(result.error || "Login failed. Check your email and password.");
      return;
    }

    onLoginSuccess(result.schoolAccount, hasJustRegistered);
    onClose();
  };

  const registeredSchoolsList = Object.values(getRegisteredSchools());

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md overflow-y-auto"
      onClick={authMode === "register" ? undefined : onClose}
    >
      <div
        className="relative w-full max-w-2xl bg-[#111827] border border-white/10 rounded-2xl shadow-2xl overflow-hidden my-auto text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Accent Strip */}
        <div className="h-1 w-full bg-gradient-to-r from-blue-600 via-blue-500 to-emerald-500" />

        <div className="p-5 sm:p-6">
          {/* Header Row */}
          <div className="flex items-start justify-between gap-3 mb-5">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-10 h-10 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
                <School className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="responsive-title-group">
                  <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white">
                    School Account Portal
                  </h2>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/15 text-blue-300 border border-blue-500/30 select-none">
                    Supabase Secured
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                  Isolated tenant workspace with private records, crest branding, and broadsheet sync.
                </p>
              </div>
            </div>

            {authMode !== "register" && (
              <button
                type="button"
                onClick={onClose}
                className="btn-secondary-outline p-2 rounded-lg shrink-0"
                aria-label="Close"
                title="Close School Account Portal"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Active School Session if already logged in */}
          {activeSchool && (
            <div className="mb-5 p-4 rounded-xl bg-[#0B0F19] border border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 dynamic-card">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-10 h-10 rounded-lg bg-[#111827] border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                  {activeSchool.schoolLogo ? (
                    <img
                      src={activeSchool.schoolLogo}
                      alt={activeSchool.schoolName}
                      className="w-full h-full object-contain p-0.5"
                    />
                  ) : (
                    <School className="w-5 h-5 text-blue-400" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-xs sm:text-sm text-white truncate">
                    {activeSchool.schoolName}
                  </div>
                  <div className="text-xs text-slate-400 truncate">
                    Admin: {activeSchool.adminEmail} • Principal: {activeSchool.principalName}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="responsive-btn px-3 py-2 rounded-lg border border-red-500/40 bg-red-500/10 hover:bg-red-500/20 text-red-200 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Log Out</span>
              </button>
            </div>
          )}

          {/* Tab Selector — Horizontally Scrollable */}
          <div className="flex items-center gap-1 rounded-xl bg-[#0B0F19] p-1 border border-white/10 mb-5 overflow-x-auto no-scrollbar">
            {activeSchool && (
              <button
                type="button"
                onClick={() => {
                  setAuthMode("dashboard");
                  setErrorMessage(null);
                }}
                className={`flex-1 min-w-max whitespace-nowrap py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                  authMode === "dashboard"
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                Admin Dashboard
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setAuthMode("login");
                setErrorMessage(null);
              }}
              className={`flex-1 min-w-max whitespace-nowrap py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                authMode === "login"
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              {activeSchool ? "Switch Account" : "Sign In"}
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode("register");
                setErrorMessage(null);
              }}
              className={`flex-1 min-w-max whitespace-nowrap py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                authMode === "register"
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              Register Account
            </button>
          </div>

          {/* Success Banner */}
          {successNotice && (
            <div className="mb-4 p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-500/35 text-emerald-200 text-xs flex items-start gap-2.5">
              <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{successNotice}</span>
            </div>
          )}

          {/* Error Banner */}
          {errorMessage && (
            <div className="mb-4 p-3.5 rounded-xl bg-red-950/60 border border-red-500/35 text-red-200 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* ========================================================= */}
          {/* TAB 0: SCHOOL ADMIN DASHBOARD                             */}
          {/* ========================================================= */}
          {authMode === "dashboard" && activeSchool && (
            <div className="space-y-5">
              {/* Card 1: One-Time Google Drive Folder Setup */}
              <div className="p-5 rounded-xl bg-[#0B0F19] border border-white/10 space-y-4 dynamic-card">
                <div className="responsive-header-row">
                  <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
                      <HardDrive className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="responsive-title-group">
                        <h3 className="text-sm sm:text-base font-bold text-white">
                          Google Drive School Storage Setup
                        </h3>
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/15 text-blue-300 border border-blue-500/30 select-none">
                          One-Time Setup
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                        Ensures clean data separation and direct master broadsheet syncing for your school.
                      </p>
                    </div>
                  </div>

                  {(activeSchool.googleDriveFolderId || activeSchool.adminSheetUrl || driveVerifySuccess) && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 self-start sm:self-auto shrink-0 select-none">
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{driveVerifySuccess || "Connection Verified"}</span>
                    </span>
                  )}
                </div>

                {/* Folder or Sheet URL Input + Verify & Save Button */}
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-slate-200">
                    Master Google Sheet Link or Drive Folder URL
                  </label>
                  <div className="responsive-form-row">
                    <input
                      type="text"
                      value={driveFolderInput}
                      onChange={(e) => setDriveFolderInput(e.target.value)}
                      placeholder="https://docs.google.com/spreadsheets/d/..."
                      className="responsive-input h-11 px-3.5 bg-[#111827] border border-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25 rounded-lg text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleVerifyAndSaveDrive}
                      disabled={isVerifyingDrive || !driveFolderInput.trim()}
                      className="btn-primary-blue responsive-btn h-11 px-4 rounded-lg text-xs sm:text-sm flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {isVerifyingDrive ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Verifying...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-4 h-4" />
                          <span>Verify Google Sheet Link</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="pt-0.5">
                    <a
                      href="https://sheets.new"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-400 hover:text-blue-300 underline font-medium inline-flex items-center gap-1 text-xs"
                    >
                      <span>Create New Sheet at sheets.new</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>

                  {driveVerifySuccess && (
                    <div className="p-3 rounded-lg bg-emerald-950/60 border border-emerald-500/35 text-emerald-200 text-xs flex items-center gap-2 break-words dynamic-card">
                      <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>{driveVerifySuccess}</span>
                    </div>
                  )}

                  {driveVerifyError && (
                    <div className="p-3 rounded-lg bg-red-950/60 border border-red-500/35 text-red-200 text-xs flex items-center gap-2 break-words dynamic-card">
                      <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                      <span>{driveVerifyError}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Card 2: Teacher Staff Direct Invite Link */}
              <div className="p-5 rounded-xl bg-[#0B0F19] border border-white/10 space-y-4 dynamic-card">
                <div className="responsive-header-row">
                  <div className="flex items-center gap-2 min-w-0">
                    <Mail className="w-4 h-4 text-blue-400 shrink-0" />
                    <span className="text-sm font-semibold text-white">
                      Staff Direct Access Link
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 select-none">
                    <Check className="w-3 h-3" />
                    <span>Auto-Sync Configured</span>
                  </span>
                </div>

                <p className="text-xs text-slate-400 leading-relaxed">
                  Teachers joining with this link never need to enter any admin link or sign into Google.
                  All student grades automatically sync to your school master sheet and Google Drive.
                </p>

                {/* Duration Selection Tiles */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-200">
                    Set Teacher Invite Duration
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(["24hrs", "2days", "1week"] as TeacherInviteDuration[]).map((dur) => {
                      const active = inviteDuration === dur;
                      return (
                        <button
                          key={dur}
                          type="button"
                          onClick={() => setInviteDuration(dur)}
                          className={`py-2.5 px-2 rounded-lg text-xs font-medium border flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                            active
                              ? "bg-blue-600/15 text-blue-200 border-blue-500"
                              : "bg-[#111827] text-slate-300 border-slate-700 hover:border-slate-500 hover:text-white"
                          }`}
                        >
                          {active && <Check className="w-3.5 h-3.5 text-blue-400" />}
                          <span>{dur === "24hrs" ? "24 Hours" : dur === "2days" ? "2 Days" : "1 Week"}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="responsive-form-row bg-[#111827] p-2.5 rounded-lg border border-slate-700">
                  <div className="safe-code-box text-xs font-mono-code text-slate-300 select-all px-1.5 flex-1">
                    {generateTeacherInviteLink(activeSchool, inviteDuration)}
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyInviteLink}
                    className="btn-primary-blue responsive-btn h-10 px-3.5 rounded-lg text-xs flex items-center gap-1.5"
                  >
                    {copiedInviteLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedInviteLink ? "Copied Link" : "Copy Link"}</span>
                  </button>
                </div>

                {onOpenResultsHub && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenResultsHub();
                    }}
                    className="btn-secondary-outline w-full h-11 px-4 rounded-lg text-xs sm:text-sm flex items-center justify-center gap-2"
                  >
                    <Layers className="w-4 h-4 text-blue-400" />
                    <span>Open Live Class Work &amp; Results Hub</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Enter Teacher Portal Button */}
              <button
                type="button"
                onClick={onClose}
                className="btn-primary-emerald w-full h-11 px-4 rounded-lg text-xs sm:text-sm flex items-center justify-center gap-2"
              >
                <span>Continue to Teacher Assessment Broadsheet</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              {onOpenHeadAdmin && (
                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenHeadAdmin();
                    }}
                    className="text-xs text-blue-400 hover:text-blue-300 font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>Head Administrator Portal (/admin)</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ========================================================= */}
          {/* TAB 1: LOGIN                                              */}
          {/* ========================================================= */}
          {authMode === "login" && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-200 mb-1.5">
                  School Admin Email
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="principal@school.edu.ng"
                    className="w-full h-11 bg-[#0B0F19] border border-slate-700 rounded-lg pl-10 pr-3.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-200 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
                  <input
                    type={showLoginPassword ? "text" : "password"}
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter your school portal password"
                    className="w-full h-11 bg-[#0B0F19] border border-slate-700 rounded-lg pl-10 pr-10 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword(!showLoginPassword)}
                    aria-label={showLoginPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-3 text-slate-400 hover:text-white cursor-pointer"
                  >
                    {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-primary-blue w-full h-11 px-4 rounded-lg text-sm flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <span>Authenticating School...</span>
                ) : (
                  <>
                    <span>Sign In</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              {registeredSchoolsList.length > 0 && (
                <div className="pt-4 border-t border-white/10">
                  <div className="text-xs font-medium text-slate-300 mb-2">
                    Registered Schools on this Device
                  </div>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                    {registeredSchoolsList.map((sch, idx) => (
                      <button
                        key={`reg-sch-${sch.id}-${idx}`}
                        type="button"
                        onClick={() => {
                          setLoginEmail(sch.adminEmail);
                          setErrorMessage(null);
                        }}
                        className="w-full p-2.5 rounded-lg bg-[#0B0F19] hover:bg-slate-800/80 border border-slate-700 hover:border-blue-500/50 flex items-center justify-between cursor-pointer transition-colors text-left"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-6 h-6 rounded bg-[#111827] border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                            {sch.schoolLogo ? (
                              <img src={sch.schoolLogo} alt="" className="w-full h-full object-contain" />
                            ) : (
                              <School className="w-3.5 h-3.5 text-blue-400" />
                            )}
                          </div>
                          <span className="text-xs font-semibold text-white truncate">
                            {sch.schoolName}
                          </span>
                        </div>
                        <span className="text-xs text-slate-400 shrink-0 font-mono-code">
                          {sch.adminEmail}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </form>
          )}

          {/* ========================================================= */}
          {/* TAB 2: REGISTER NEW SCHOOL                                */}
          {/* ========================================================= */}
          {authMode === "register" && (
            <form onSubmit={handleRegister} className="space-y-4 max-h-[72vh] overflow-y-auto pr-1">
              {/* Registration Type Selector: Individual Educator vs School Institution */}
              <div className="p-1 rounded-xl bg-[#0B0F19] border border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setRegistrationType("individual");
                    setErrorMessage(null);
                  }}
                  className={`py-2.5 px-3 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    registrationType === "individual"
                      ? "bg-blue-600 text-white shadow-sm"
                      : "text-slate-300 hover:text-white hover:bg-slate-800/60"
                  }`}
                >
                  <User className="w-4 h-4" />
                  <span>Individual Teacher / Educator</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRegistrationType("school");
                    setErrorMessage(null);
                  }}
                  className={`py-2.5 px-3 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    registrationType === "school"
                      ? "bg-blue-600 text-white shadow-sm"
                      : "text-slate-300 hover:text-white hover:bg-slate-800/60"
                  }`}
                >
                  <School className="w-4 h-4" />
                  <span>School / Institution Admin</span>
                </button>
              </div>

              {/* Registration Multi-Step Tabs */}
              <div className="flex items-center gap-2 p-1.5 rounded-xl bg-[#0B0F19] border border-white/10 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => {
                    setRegSubTab("profile");
                    setErrorMessage(null);
                  }}
                  className={`flex-1 min-w-max whitespace-nowrap py-2 px-3 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                    regSubTab === "profile"
                      ? "bg-blue-600 text-white shadow-sm"
                      : "text-slate-300 hover:text-white hover:bg-slate-800/60"
                  }`}
                >
                  <span className={`w-5 h-5 rounded-full flex items-center justify-center font-bold text-[11px] tabular-nums ${
                    regSubTab === "profile" ? "bg-white/20 text-white" : "bg-slate-800 text-slate-300"
                  }`}>
                    1
                  </span>
                  {registrationType === "individual" ? (
                    <>
                      <User className="w-3.5 h-3.5" />
                      <span>Educator Profile</span>
                    </>
                  ) : (
                    <>
                      <School className="w-3.5 h-3.5" />
                      <span>School Profile</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (validateProfileStep()) {
                      setRegSubTab("classes");
                    }
                  }}
                  className={`flex-1 min-w-max whitespace-nowrap py-2 px-3 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                    regSubTab === "classes"
                      ? "bg-blue-600 text-white shadow-sm"
                      : "text-slate-300 hover:text-white hover:bg-slate-800/60"
                  }`}
                >
                  <span className={`w-5 h-5 rounded-full flex items-center justify-center font-bold text-[11px] tabular-nums ${
                    regSubTab === "classes" ? "bg-white/20 text-white" : "bg-slate-800 text-slate-300"
                  }`}>
                    2
                  </span>
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span className="tabular-nums">Choose Classes ({selectedClasses.length})</span>
                </button>
              </div>

              {/* --------------------------------------------------------- */}
              {/* SUB-STEP 1: SCHOOL PROFILE & CREDENTIALS                  */}
              {/* --------------------------------------------------------- */}
              {regSubTab === "profile" && (
                <div className="space-y-4">
                  {registrationType === "individual" ? (
                    <>
                      <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/25 text-blue-200 text-xs flex items-start gap-2.5">
                        <Sparkles className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                        <span>
                          Register as an individual educator, select your classes, upload your school crest, and start grading immediately.
                        </span>
                      </div>

                      {/* 1. Full Name */}
                      <div>
                        <label className="block text-xs font-medium text-slate-200 mb-1.5">
                          Your Full Name (Teacher / Educator Name) *
                        </label>
                        <div className="relative">
                          <User className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
                          <input
                            type="text"
                            required
                            value={teacherName}
                            onChange={(e) => setTeacherName(e.target.value)}
                            placeholder="Mr. David Adeleke"
                            className="w-full h-11 bg-[#0B0F19] border border-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25 rounded-lg pl-10 pr-3.5 text-sm text-white placeholder-slate-500 focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* 2. School or Academy Name */}
                      <div>
                        <label className="block text-xs font-medium text-slate-200 mb-1.5">
                          School or Academy Name (Auto-Capitalized) *
                        </label>
                        <div className="relative">
                          <School className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
                          <input
                            type="text"
                            required
                            value={schoolName}
                            onChange={(e) => setSchoolName(e.target.value.toUpperCase())}
                            placeholder="KING'S COLLEGE / DIVINE ACADEMY"
                            className="w-full h-11 bg-[#0B0F19] border border-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25 rounded-lg pl-10 pr-3.5 text-sm text-white font-semibold uppercase tracking-wide placeholder-slate-500 focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* 3. School Logo Uploader & Pre-set Crests */}
                      <div>
                        <label className="block text-xs font-medium text-slate-200 mb-1.5">
                          School Logo / Crest Badge *
                        </label>
                        <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-xl bg-[#0B0F19] border border-white/10">
                          <div className="relative w-16 h-16 rounded-xl bg-[#111827] border border-slate-700 flex items-center justify-center overflow-hidden shrink-0">
                            {schoolLogo ? (
                              <img src={schoolLogo} alt="School Logo" className="w-full h-full object-contain p-1" />
                            ) : (
                              <School className="w-8 h-8 text-blue-400" />
                            )}
                          </div>

                          <div className="flex-1 w-full text-center sm:text-left">
                            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mb-2">
                              <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="btn-primary-blue px-3.5 py-2 rounded-lg text-xs flex items-center gap-1.5"
                              >
                                <Upload className="w-3.5 h-3.5" />
                                <span>Upload School Logo</span>
                              </button>
                              <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/*"
                                onChange={handleLogoUpload}
                                className="hidden"
                              />
                            </div>
                            <div className="text-xs text-slate-400">
                              Or select a default crest emblem:
                            </div>
                            <div className="flex items-center justify-center sm:justify-start gap-2 mt-2">
                              {SAMPLE_CREST_SVGS.map((crest) => (
                                <button
                                  key={crest.id}
                                  type="button"
                                  onClick={() => setSchoolLogo(crest.url)}
                                  className={`w-8 h-8 rounded-lg overflow-hidden border p-0.5 cursor-pointer transition-all ${
                                    schoolLogo === crest.url
                                      ? "border-blue-500 ring-2 ring-blue-500/30 bg-blue-500/10"
                                      : "border-slate-700 opacity-85 hover:opacity-100"
                                  }`}
                                  title={crest.name}
                                >
                                  <img src={crest.url} alt={crest.name} className="w-full h-full object-contain" />
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* 4. Email Address */}
                      <div>
                        <label className="block text-xs font-medium text-slate-200 mb-1.5">
                          Your Email Address *
                        </label>
                        <div className="relative">
                          <Mail className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
                          <input
                            type="email"
                            required
                            value={adminEmail}
                            onChange={(e) => setAdminEmail(e.target.value)}
                            placeholder="david.adeleke@gmail.com"
                            className="w-full h-11 bg-[#0B0F19] border border-slate-700 rounded-lg pl-10 pr-3.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
                          />
                        </div>
                      </div>

                      {/* 5. Password & Confirm Password */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-200 mb-1.5">
                            Password (min 6 characters) *
                          </label>
                          <div className="relative">
                            <Lock className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
                            <input
                              type={showPassword ? "text" : "password"}
                              required
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="Create a password"
                              className="w-full h-11 bg-[#0B0F19] border border-slate-700 rounded-lg pl-10 pr-10 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword(!showPassword)}
                              aria-label={showPassword ? "Hide password" : "Show password"}
                              className="absolute right-3 top-3 text-slate-400 hover:text-white cursor-pointer"
                            >
                              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-200 mb-1.5">
                            Confirm Password *
                          </label>
                          <div className="relative">
                            <Lock className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
                            <input
                              type={showPassword ? "text" : "password"}
                              required
                              value={confirmPassword}
                              onChange={(e) => setConfirmPassword(e.target.value)}
                              placeholder="Re-enter password"
                              className="w-full h-11 bg-[#0B0F19] border border-slate-700 rounded-lg pl-10 pr-3.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
                            />
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (validateProfileStep()) {
                            setRegSubTab("classes");
                          }
                        }}
                        className="btn-primary-blue w-full h-11 px-4 rounded-lg text-sm flex items-center justify-center gap-2"
                      >
                        <span className="tabular-nums">Next: Choose Your Classes ({selectedClasses.length})</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </>
                  ) : (
                    <>
                      <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/25 text-blue-200 text-xs flex items-start gap-2.5">
                        <Sparkles className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                        <span>
                          Enter your School Name in CAPITAL LETTERS. The portal automatically adapts with your school logo, colors, and typography.
                        </span>
                      </div>

                      {/* 1. School Name */}
                      <div>
                        <label className="block text-xs font-medium text-slate-200 mb-1.5">
                          Name of the School (Auto-Capitalized) *
                        </label>
                        <div className="relative">
                          <School className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
                          <input
                            type="text"
                            required
                            value={schoolName}
                            onChange={(e) => setSchoolName(e.target.value.toUpperCase())}
                            placeholder="ST. AUGUSTINE ACADEMY INTERNATIONAL"
                            className="w-full h-11 bg-[#0B0F19] border border-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25 rounded-lg pl-10 pr-3.5 text-sm text-white font-semibold uppercase tracking-wide placeholder-slate-500 focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* 1b. School Motto */}
                      <div>
                        <label className="block text-xs font-medium text-slate-200 mb-1.5">
                          Motto of the School (Shown on Entrance Screen) *
                        </label>
                        <div className="relative">
                          <Quote className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
                          <input
                            type="text"
                            required
                            value={schoolMotto}
                            onChange={(e) => setSchoolMotto(e.target.value)}
                            placeholder="Excellence, Knowledge & Virtue"
                            className="w-full h-11 bg-[#0B0F19] border border-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25 rounded-lg pl-10 pr-3.5 text-sm text-white placeholder-slate-500 focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* 2. School Logo Uploader & Pre-set Crests */}
                      <div>
                        <label className="block text-xs font-medium text-slate-200 mb-1.5">
                          School Logo / Crest Badge *
                        </label>
                        <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-xl bg-[#0B0F19] border border-white/10">
                          <div className="relative w-16 h-16 rounded-xl bg-[#111827] border border-slate-700 flex items-center justify-center overflow-hidden shrink-0">
                            {schoolLogo ? (
                              <img src={schoolLogo} alt="School Logo" className="w-full h-full object-contain p-1" />
                            ) : (
                              <School className="w-8 h-8 text-blue-400" />
                            )}
                          </div>

                          <div className="flex-1 w-full text-center sm:text-left">
                            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mb-2">
                              <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="btn-primary-blue px-3.5 py-2 rounded-lg text-xs flex items-center gap-1.5"
                              >
                                <Upload className="w-3.5 h-3.5" />
                                <span>Upload School Logo</span>
                              </button>
                              <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/*"
                                onChange={handleLogoUpload}
                                className="hidden"
                              />
                            </div>
                            <div className="text-xs text-slate-400">
                              Or select a default crest emblem:
                            </div>
                            <div className="flex items-center justify-center sm:justify-start gap-2 mt-2">
                              {SAMPLE_CREST_SVGS.map((crest) => (
                                <button
                                  key={crest.id}
                                  type="button"
                                  onClick={() => setSchoolLogo(crest.url)}
                                  className={`w-8 h-8 rounded-lg overflow-hidden border p-0.5 cursor-pointer transition-all ${
                                    schoolLogo === crest.url
                                      ? "border-blue-500 ring-2 ring-blue-500/30 bg-blue-500/10"
                                      : "border-slate-700 opacity-85 hover:opacity-100"
                                  }`}
                                  title={crest.name}
                                >
                                  <img src={crest.url} alt={crest.name} className="w-full h-full object-contain" />
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* 3. Principal's Name & Admin Email */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-200 mb-1.5">
                            Principal's Name *
                          </label>
                          <div className="relative">
                            <User className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
                            <input
                              type="text"
                              required
                              value={principalName}
                              onChange={(e) => setPrincipalName(e.target.value)}
                              placeholder="Dr. Mrs. C. Okonkwo"
                              className="w-full h-11 bg-[#0B0F19] border border-slate-700 rounded-lg pl-10 pr-3.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-200 mb-1.5">
                            Admin Email *
                          </label>
                          <div className="relative">
                            <Mail className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
                            <input
                              type="email"
                              required
                              value={adminEmail}
                              onChange={(e) => setAdminEmail(e.target.value)}
                              placeholder="admin@school.edu.ng"
                              className="w-full h-11 bg-[#0B0F19] border border-slate-700 rounded-lg pl-10 pr-3.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
                            />
                          </div>
                        </div>
                      </div>

                      {/* 3b. Local Govt Area (LGA) & State */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-200 mb-1.5">
                            Local Government Area (LGA) *
                          </label>
                          <div className="relative">
                            <MapPin className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
                            <input
                              type="text"
                              required
                              value={lga}
                              onChange={(e) => setLga(e.target.value)}
                              placeholder="Ikeja, Eti-Osa, AMAC"
                              className="w-full h-11 bg-[#0B0F19] border border-slate-700 rounded-lg pl-10 pr-3.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-200 mb-1.5">
                            State *
                          </label>
                          <input
                            type="text"
                            required
                            value={stateName}
                            onChange={(e) => setStateName(e.target.value)}
                            placeholder="Lagos State, Abuja FCT"
                            className="w-full h-11 bg-[#0B0F19] border border-slate-700 rounded-lg px-3.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
                          />
                        </div>
                      </div>

                      {/* 3c. School Physical Address */}
                      <div>
                        <label className="block text-xs font-medium text-slate-200 mb-1.5">
                          School Address (For Broadsheet Headers) *
                        </label>
                        <input
                          type="text"
                          required
                          value={schoolAddress}
                          onChange={(e) => setSchoolAddress(e.target.value)}
                          placeholder="Plot 15 Commercial Avenue, Victoria Island, Lagos"
                          className="w-full h-11 bg-[#0B0F19] border border-slate-700 rounded-lg px-3.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
                        />
                        <p className="text-xs text-slate-400 mt-1.5">
                          Used automatically in broadsheet headers and individual student report cards.
                        </p>
                      </div>

                      {/* 4. Password & Confirm Password */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-200 mb-1.5">
                            Portal Password *
                          </label>
                          <div className="relative">
                            <Lock className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
                            <input
                              type={showPassword ? "text" : "password"}
                              required
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="Min 6 characters"
                              className="w-full h-11 bg-[#0B0F19] border border-slate-700 rounded-lg pl-10 pr-10 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-200 mb-1.5">
                            Confirm Password *
                          </label>
                          <div className="relative">
                            <Lock className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
                            <input
                              type={showPassword ? "text" : "password"}
                              required
                              value={confirmPassword}
                              onChange={(e) => setConfirmPassword(e.target.value)}
                              placeholder="Re-enter password"
                              className="w-full h-11 bg-[#0B0F19] border border-slate-700 rounded-lg pl-10 pr-10 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword(!showPassword)}
                              aria-label={showPassword ? "Hide password" : "Show password"}
                              className="absolute right-3 top-3 text-slate-400 hover:text-white cursor-pointer"
                            >
                              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* 5. Sections Selection Tiles */}
                      <div>
                        <label className="block text-xs font-medium text-slate-200 mb-1.5">
                          School Sections (Select all that apply) *
                        </label>
                        <div className="grid grid-cols-3 gap-2.5">
                          {(["Nursery", "Primary", "Secondary"] as SchoolSection[]).map((sec) => {
                            const isSelected = sections.includes(sec);
                            return (
                              <button
                                key={sec}
                                type="button"
                                onClick={() => toggleSection(sec)}
                                className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${
                                  isSelected
                                    ? "bg-blue-600/15 border-blue-500 text-blue-200 font-semibold"
                                    : "bg-[#0B0F19] border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white font-medium"
                                }`}
                              >
                                <div className="flex items-center gap-1.5">
                                  <div
                                    className={`w-4 h-4 rounded flex items-center justify-center border ${
                                      isSelected
                                        ? "bg-blue-600 border-blue-500 text-white"
                                        : "border-slate-600 bg-[#111827]"
                                    }`}
                                  >
                                    {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                                  </div>
                                  <span className="text-xs font-semibold">{sec}</span>
                                </div>
                                <span className="text-[11px] text-slate-400">
                                  {sec === "Nursery" && "Nursery 1 - 3"}
                                  {sec === "Primary" && "Primary 1 - 6"}
                                  {sec === "Secondary" && "JSS 1 - SSS 3"}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* 6. Dynamic School Theme & Branding */}
                      <div className="p-4 rounded-xl bg-[#0B0F19] border border-white/10 space-y-3.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2">
                            <Palette className="w-4 h-4 text-blue-400" />
                            <span className="text-xs font-semibold text-white">
                              School Brand Identity
                            </span>
                          </div>
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/15 text-blue-300 border border-blue-500/30 select-none">
                            Portal Theme
                          </span>
                        </div>

                        <div>
                          <div className="text-xs font-medium text-slate-300 mb-2">
                            Official Accent Palette
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            {PRESET_SCHOOL_THEMES.map((preset) => {
                              const active = selectedThemePreset === preset.id;
                              return (
                                <button
                                  key={preset.id}
                                  type="button"
                                  onClick={() => handleThemePresetSelect(preset.id)}
                                  className={`p-2.5 rounded-lg border text-left flex items-center gap-2 cursor-pointer transition-all ${
                                    active
                                      ? "bg-blue-600/15 border-blue-500 text-white font-semibold"
                                      : "bg-[#111827] border-slate-700 text-slate-300 hover:border-slate-500"
                                  }`}
                                >
                                  <div className="flex items-center -space-x-1 shrink-0">
                                    <div
                                      className="w-4 h-4 rounded-full border border-white/20"
                                      style={{ backgroundColor: preset.theme.primaryColor }}
                                    />
                                    <div
                                      className="w-4 h-4 rounded-full border border-white/20"
                                      style={{ backgroundColor: preset.theme.accentColor }}
                                    />
                                  </div>
                                  <span className="text-xs truncate">
                                    {preset.name.split("&")[0]}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Font selection — 100% Modern Sans / Mono (zero serif) */}
                        <div>
                          <div className="text-xs font-medium text-slate-300 mb-2">School Typography</div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {[
                              { id: "sans", label: "Executive Sans", sample: "Inter" },
                              { id: "display", label: "Modern Display", sample: "Plus Jakarta" },
                              { id: "serif", label: "Academic Sans", sample: "Jakarta Sans" },
                              { id: "mono", label: "Numeric Mono", sample: "JetBrains" },
                            ].map((f) => {
                              const active = selectedFont === f.id;
                              return (
                                <button
                                  key={f.id}
                                  type="button"
                                  onClick={() => setSelectedFont(f.id as FontFamilyId)}
                                  className={`p-2 rounded-lg border text-center cursor-pointer transition-all ${
                                    active
                                      ? "bg-blue-600/15 border-blue-500 text-blue-200 font-semibold"
                                      : "bg-[#111827] border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white"
                                  }`}
                                >
                                  <div className="text-xs font-semibold">{f.sample}</div>
                                  <div className="text-[11px] text-slate-400 truncate">{f.label}</div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (validateProfileStep()) {
                            setRegSubTab("classes");
                          }
                        }}
                        className="btn-primary-blue w-full h-11 px-4 rounded-lg text-sm flex items-center justify-center gap-2"
                      >
                        <span className="tabular-nums">Next: Configure School Classes ({selectedClasses.length})</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              )}

              {/* --------------------------------------------------------- */}
              {/* SUB-STEP 2: CONFIGURE & SELECT SCHOOL CLASSES             */}
              {/* --------------------------------------------------------- */}
              {regSubTab === "classes" && (
                <div className="space-y-4">
                  {/* Instructions Banner */}
                  <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/25 text-xs text-slate-200">
                    <div className="font-semibold flex items-center gap-2 text-blue-300 mb-1">
                      <GraduationCap className="w-4 h-4 text-blue-400" />
                      <span>
                        {registrationType === "individual"
                          ? `Choose the Class(es) You Teach (${teacherName || "Educator"})`
                          : `Class Selection for ${schoolName || "Your School"}`}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      {registrationType === "individual"
                        ? "Select all classes you teach below and pick your starting active class."
                        : `Based on your selected sections (${sections.join(", ")}), teachers joining via your direct link will pick from these classes.`}
                    </p>
                  </div>

                  {/* For Individual Educator: Active Class & Optional Subjects */}
                  {registrationType === "individual" && (
                    <div className="p-4 rounded-xl bg-[#0B0F19] border border-white/10 space-y-3.5">
                      <div>
                        <label className="block text-xs font-medium text-slate-200 mb-2">
                          Starting Active Class (Workspace Class)
                        </label>
                        {selectedClasses.length > 0 ? (
                          <div className="flex flex-wrap gap-2">
                            {selectedClasses.map((cls) => {
                              const isPrimary = (primaryClass || selectedClasses[0]) === cls;
                              return (
                                <button
                                  key={`primary-${cls}`}
                                  type="button"
                                  onClick={() => setPrimaryClass(cls)}
                                  className={`px-3 py-2 rounded-lg text-xs font-medium border transition-all cursor-pointer flex items-center gap-1.5 ${
                                    isPrimary
                                      ? "bg-blue-600/20 text-blue-200 border-blue-500"
                                      : "bg-[#111827] text-slate-300 border-slate-700 hover:border-slate-500"
                                  }`}
                                >
                                  {isPrimary && <Check className="w-3.5 h-3.5 text-blue-400" />}
                                  <span>{cls}</span>
                                  {isPrimary && (
                                    <span className="text-[10px] text-blue-300 font-mono-code">
                                      (Active)
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-400">
                            Select one or more classes below to choose your starting active class.
                          </p>
                        )}
                      </div>

                      <div className="pt-2 border-t border-white/10">
                        <label className="block text-xs font-medium text-slate-200 mb-1.5">
                          Subject(s) You Teach (Optional)
                        </label>
                        <input
                          type="text"
                          value={taughtSubjects}
                          onChange={(e) => setTaughtSubjects(e.target.value)}
                          placeholder="Mathematics, English Language, Basic Science"
                          className="w-full h-11 bg-[#111827] border border-slate-700 rounded-lg px-3.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
                        />
                      </div>
                    </div>
                  )}

                  {/* 1. NURSERY CLASSES */}
                  {(sections.includes("Nursery") || registrationType === "individual") && (
                    <div className="p-4 rounded-xl bg-[#0B0F19] border border-white/10 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white uppercase tracking-wider">
                          Nursery Classes (1 to 3)
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => selectAllForSection("Nursery")}
                            className="text-xs font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
                          >
                            Select All
                          </button>
                          <span className="text-slate-600">•</span>
                          <button
                            type="button"
                            onClick={() => clearForSection("Nursery")}
                            className="btn-secondary-outline px-2.5 py-1 rounded-md text-xs"
                          >
                            Clear
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        {SECTION_CLASSES["Nursery"].map((cls) => {
                          const isSelected = selectedClasses.includes(cls);
                          return (
                            <button
                              key={cls}
                              type="button"
                              onClick={() => toggleClass(cls)}
                              className={`p-2.5 rounded-lg border text-center transition-all cursor-pointer flex items-center justify-center gap-2 ${
                                isSelected
                                  ? "bg-blue-600/15 border-blue-500 text-blue-200 font-semibold"
                                  : "bg-[#111827] border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white font-medium"
                              }`}
                            >
                              <div
                                className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                                  isSelected
                                    ? "bg-blue-600 border-blue-500 text-white"
                                    : "border-slate-600 bg-[#0B0F19]"
                                }`}
                              >
                                {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                              </div>
                              <span className="text-xs">{cls}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 2. PRIMARY CLASSES */}
                  {(sections.includes("Primary") || registrationType === "individual") && (
                    <div className="p-4 rounded-xl bg-[#0B0F19] border border-white/10 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white uppercase tracking-wider">
                          Primary Classes (1 to 6)
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => selectAllForSection("Primary")}
                            className="text-xs font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
                          >
                            Select All
                          </button>
                          <span className="text-slate-600">•</span>
                          <button
                            type="button"
                            onClick={() => clearForSection("Primary")}
                            className="btn-secondary-outline px-2.5 py-1 rounded-md text-xs"
                          >
                            Clear
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {SECTION_CLASSES["Primary"].map((cls) => {
                          const isSelected = selectedClasses.includes(cls);
                          return (
                            <button
                              key={cls}
                              type="button"
                              onClick={() => toggleClass(cls)}
                              className={`p-2.5 rounded-lg border text-center transition-all cursor-pointer flex items-center justify-center gap-2 ${
                                isSelected
                                  ? "bg-blue-600/15 border-blue-500 text-blue-200 font-semibold"
                                  : "bg-[#111827] border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white font-medium"
                              }`}
                            >
                              <div
                                className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                                  isSelected
                                    ? "bg-blue-600 border-blue-500 text-white"
                                    : "border-slate-600 bg-[#0B0F19]"
                                }`}
                              >
                                {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                              </div>
                              <span className="text-xs">{cls}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 3. SECONDARY CLASSES */}
                  {(sections.includes("Secondary") || registrationType === "individual") && (
                    <div className="p-4 rounded-xl bg-[#0B0F19] border border-white/10 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white uppercase tracking-wider">
                          Secondary Classes (JSS 1 to SSS 3)
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => selectAllForSection("Secondary")}
                            className="text-xs font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
                          >
                            Select All
                          </button>
                          <span className="text-slate-600">•</span>
                          <button
                            type="button"
                            onClick={() => clearForSection("Secondary")}
                            className="btn-secondary-outline px-2.5 py-1 rounded-md text-xs"
                          >
                            Clear
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {SECTION_CLASSES["Secondary"].map((cls) => {
                          const isSelected = selectedClasses.includes(cls);
                          return (
                            <button
                              key={cls}
                              type="button"
                              onClick={() => toggleClass(cls)}
                              className={`p-2.5 rounded-lg border text-center transition-all cursor-pointer flex items-center justify-center gap-2 ${
                                isSelected
                                  ? "bg-blue-600/15 border-blue-500 text-blue-200 font-semibold"
                                  : "bg-[#111827] border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white font-medium"
                              }`}
                            >
                              <div
                                className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                                  isSelected
                                    ? "bg-blue-600 border-blue-500 text-white"
                                    : "border-slate-600 bg-[#0B0F19]"
                                }`}
                              >
                                {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                              </div>
                              <span className="text-xs">{cls}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Add Custom Class / Arm (Optional) */}
                  <div className="p-4 rounded-xl bg-[#0B0F19] border border-white/10">
                    <label className="block text-xs font-medium text-slate-200 mb-1.5">
                      Add Custom Class Arm / Stream (e.g. Primary 1A, JSS 2 Gold)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newCustomClass}
                        onChange={(e) => setNewCustomClass(e.target.value)}
                        placeholder="Primary 2B or JSS 1 Alpha"
                        className="flex-1 h-11 bg-[#111827] border border-slate-700 rounded-lg px-3.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomClass}
                        className="btn-secondary-outline h-11 px-4 rounded-lg text-xs flex items-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </button>
                    </div>

                    {selectedClasses.filter(
                      (c) =>
                        !SECTION_CLASSES["Nursery"].includes(c) &&
                        !SECTION_CLASSES["Primary"].includes(c) &&
                        !SECTION_CLASSES["Secondary"].includes(c)
                    ).length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-3 pt-2.5 border-t border-white/10">
                        {selectedClasses
                          .filter(
                            (c) =>
                              !SECTION_CLASSES["Nursery"].includes(c) &&
                              !SECTION_CLASSES["Primary"].includes(c) &&
                              !SECTION_CLASSES["Secondary"].includes(c)
                          )
                          .map((customCls) => (
                            <span
                              key={customCls}
                              className="px-2.5 py-0.5 rounded-full bg-blue-500/15 border border-blue-500/30 text-xs font-medium text-blue-300 inline-flex items-center gap-1.5"
                            >
                              <span>{customCls}</span>
                              <button
                                type="button"
                                onClick={() => toggleClass(customCls)}
                                className="text-blue-300 hover:text-white cursor-pointer"
                                aria-label={`Remove ${customCls}`}
                              >
                                ×
                              </button>
                            </span>
                          ))}
                      </div>
                    )}
                  </div>

                  {/* Summary of Selected Classes */}
                  <div className="text-xs font-medium text-slate-300 flex items-center justify-between">
                    <span>
                      Total selected classes:{" "}
                      <strong className="text-blue-300 font-semibold tabular-nums">{selectedClasses.length}</strong>
                    </span>
                    {selectedClasses.length === 0 && (
                      <span className="text-rose-400 font-medium">
                        Select at least one class to continue
                      </span>
                    )}
                  </div>

                  {/* Back and Submit Actions */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => setRegSubTab("profile")}
                      className="btn-secondary-outline h-11 px-4 rounded-lg text-xs sm:text-sm flex items-center justify-center gap-2"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Back to Profile</span>
                    </button>

                    <button
                      type="submit"
                      disabled={isSubmitting || selectedClasses.length === 0}
                      className="btn-primary-emerald h-11 px-4 rounded-lg text-xs sm:text-sm flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {isSubmitting ? (
                        <span>Registering Account...</span>
                      ) : (
                        <>
                          <ShieldCheck className="w-4 h-4" />
                          <span>
                            {registrationType === "individual"
                              ? "Register & Start Uploading"
                              : "Complete Registration"}
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
