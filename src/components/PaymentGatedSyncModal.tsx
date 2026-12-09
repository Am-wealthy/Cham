import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  CheckCircle2,
  Lock,
  ExternalLink,
  Loader2,
  Table,
  UserCheck,
  CreditCard,
  ShieldCheck,
  ChevronRight,
  ArrowRight,
  Award,
  RefreshCw,
  WifiOff,
  Sparkles,
  FlaskConical,
  Copy,
  Check,
  Building2,
  Landmark,
  Banknote,
  Clock,
} from "lucide-react";
import { StudentComputed, ClassMetadata, StudentRaw, SchoolAccount } from "../types";
import { computeAnnualClassResults } from "../utils/gradeEngine";
import { getSchoolScopedData } from "../utils/supabaseClient";
import { registerAnnualResultGeneration } from "../utils/sessionRetentionManager";
import {
  isSandboxModeActive,
  markPaymentCompleted,
  syncSandboxModeFromServer,
} from "../utils/paymentSecurity";
import { safeDispatchEvent } from "../utils/safeEvents";

interface PaymentGatedSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  students: StudentRaw[];
  computedStudents: StudentComputed[];
  subjects: string[];
  metadata: ClassMetadata;
  activeSchool: SchoolAccount | null;
  onPaymentSuccess?: (transactionRef?: string) => void;
}

export const PaymentGatedSyncModal: React.FC<PaymentGatedSyncModalProps> = ({
  isOpen,
  onClose,
  students,
  computedStudents,
  subjects,
  metadata,
  activeSchool,
  onPaymentSuccess,
}) => {
  const [activeTab, setActiveTab] = useState<"sheet" | "student">("student");
  const [isInitiatingPayment, setIsInitiatingPayment] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState<"unpaid" | "verifying" | "paid">("unpaid");
  const [transactionRef, setTransactionRef] = useState<string>("");
  const [checkoutUrl, setCheckoutUrl] = useState<string>("");
  const [countdown, setCountdown] = useState<number>(10);
  const [isCountingDown, setIsCountingDown] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>("");

  // Squad Virtual Account by GTBank states (Preferred by Nigerian Schools)
  const [paymentMethod, setPaymentMethod] = useState<"virtual_account" | "card">("virtual_account");
  const [virtualAccount, setVirtualAccount] = useState<{
    bank_name: string;
    bank_code: string;
    virtual_account_number?: string | null;
    is_live_nuban?: boolean;
    checkout_url?: string;
    merchant_name?: string;
    account_name: string;
    amount_naira: number;
    transaction_ref: string;
    expires_in_minutes?: number;
    instructions?: string;
  } | null>(null);
  const [isLoadingVa, setIsLoadingVa] = useState<boolean>(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [isConfirmingVa, setIsConfirmingVa] = useState<boolean>(false);

  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const studentCount = Math.max(students.length, computedStudents.length);
  
  // Real live price per student placed by Super Admin for this specific school
  const [liveUnitPrice, setLiveUnitPrice] = useState<number>(() => {
    if (activeSchool?.priceSyncOnly !== undefined && Number(activeSchool.priceSyncOnly) >= 0) {
      return Number(activeSchool.priceSyncOnly);
    }
    return 3000;
  });

  // Fetch updated live price placed by Super Admin whenever modal is opened
  useEffect(() => {
    if (activeSchool?.priceSyncOnly !== undefined && Number(activeSchool.priceSyncOnly) >= 0) {
      setLiveUnitPrice(Number(activeSchool.priceSyncOnly));
    }
    if (activeSchool?.id) {
      fetch(`/api/schools/${activeSchool.id}/pricing`)
        .then(async (res) => {
          const txt = await res.text();
          return txt && txt.trim() ? JSON.parse(txt) : {};
        })
        .then((data) => {
          if (data && data.success && typeof data.priceSyncOnly === "number") {
            setLiveUnitPrice(data.priceSyncOnly);
          }
        })
        .catch(() => {});
    }
  }, [activeSchool?.id, activeSchool?.priceSyncOnly, isOpen]);

  const pricePerStudent = liveUnitPrice;
  const totalAmountNaira = studentCount * pricePerStudent;



  const firstStudent: StudentComputed | undefined = computedStudents[0];
  const firstStudentRaw: StudentRaw | undefined = students[0];

  const schoolName = (
    metadata.schoolName ||
    activeSchool?.schoolName ||
    "Kings and Queens Secondary School"
  ).toUpperCase();
  const schoolAddress = (
    metadata.schoolAddress ||
    activeSchool?.schoolAddress ||
    ""
  ).toUpperCase();
  const lga = metadata.lga || activeSchool?.lga || "";
  const state = metadata.state || activeSchool?.state || "";
  const lgaStateStr = [lga ? `${lga} L.G.A` : "", state ? `${state} STATE` : ""]
    .filter(Boolean)
    .join(" ");
  const accountDetails =
    metadata.accountDetails ||
    activeSchool?.schoolContact ||
    "Contact school admin for tuition verification";
  const schoolLogo =
    (activeSchool?.schoolLogo && activeSchool.schoolLogo.trim()) ||
    (metadata.schoolLogoUrl && metadata.schoolLogoUrl.trim()) ||
    "/assets/website_logo_square.jpg";

  // Helper for ordinals
  const getOrd = (n: number) => {
    const s = ["th", "st", "nd", "rd"];
    const v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  };

  const isThirdTerm =
    (metadata.term || "").toLowerCase().includes("3") ||
    (metadata.term || "").toLowerCase().includes("third");

  const storedTerm1: StudentRaw[] = useMemo(() => {
    const schoolId = activeSchool?.id || "";
    const className = metadata.className || "";
    const key1 = `class_term_${className}_1st_term`.toLowerCase().replace(/[^a-z0-9]/g, "_");
    let res: StudentRaw[] = schoolId ? getSchoolScopedData<StudentRaw[]>(schoolId, key1, []) : [];
    if (!res || res.length === 0) {
      try {
        const local = localStorage.getItem(`tp_${key1}`);
        if (local) res = JSON.parse(local);
      } catch {}
    }
    return Array.isArray(res) ? res : [];
  }, [activeSchool?.id, metadata.className]);

  const storedTerm2: StudentRaw[] = useMemo(() => {
    const schoolId = activeSchool?.id || "";
    const className = metadata.className || "";
    const key2 = `class_term_${className}_2nd_term`.toLowerCase().replace(/[^a-z0-9]/g, "_");
    let res: StudentRaw[] = schoolId ? getSchoolScopedData<StudentRaw[]>(schoolId, key2, []) : [];
    if (!res || res.length === 0) {
      try {
        const local = localStorage.getItem(`tp_${key2}`);
        if (local) res = JSON.parse(local);
      } catch {}
    }
    return Array.isArray(res) ? res : [];
  }, [activeSchool?.id, metadata.className]);

  const annualResultsMap = useMemo(() => {
    if (!isThirdTerm || !firstStudent) return {};
    return computeAnnualClassResults(students, computedStudents, subjects, storedTerm1, storedTerm2);
  }, [isThirdTerm, students, computedStudents, subjects, firstStudent, storedTerm1, storedTerm2]);

  const firstStudentAnnual = firstStudent ? annualResultsMap[firstStudent.id] : undefined;

  const subjectRankMap = useMemo(() => {
    const map: Record<string, Record<string, number>> = {};
    subjects.forEach((subj) => {
      const scoredList = computedStudents
        .map((cs) => {
          const r = cs.subjectResults?.[subj];
          const t =
            r?.total !== undefined
              ? Number(r.total)
              : (Number(r?.test) || 0) + (Number(r?.exam) || 0);
          return { id: cs.id, total: t };
        })
        .filter((item) => item.total > 0)
        .sort((a, b) => b.total - a.total);

      const ranks: Record<string, number> = {};
      scoredList.forEach((item, idx) => {
        ranks[item.id] = idx + 1;
      });
      map[subj] = ranks;
    });
    return map;
  }, [subjects, computedStudents]);

  const avgVal = firstStudent ? firstStudent.averagePercentage : 0;
  const teacherComment =
    avgVal >= 70
      ? "An outstanding performance! Shows commendable focus, discipline, and exceptional academic brilliance."
      : avgVal >= 55
      ? "Satisfactory work. More diligence and structured study time in quantitative subjects will elevate performance."
      : avgVal >= 40
      ? "A fair performance. Encouraged to work harder on weaker areas next term."
      : "Needs serious improvement and extra academic guidance.";

  const principalComment =
    avgVal >= 70
      ? "An excellent result. Keep up the high standard."
      : avgVal >= 55
      ? "Promoted with advice to redouble efforts, particularly in core examination subjects."
      : avgVal >= 40
      ? "A commendable effort and satisfactory progress."
      : "Advised to repeat or seek intensive remediation.";

  const [networkNotice, setNetworkNotice] = useState<string>("");
  const [isVerifyingManual, setIsVerifyingManual] = useState<boolean>(false);
  const [isSandboxAvailable, setIsSandboxAvailable] = useState<boolean>(() => {
    const targetSchoolId = metadata?.schoolId || activeSchool?.id;
    return isSandboxModeActive(targetSchoolId);
  });

  useEffect(() => {
    const targetSchoolId = metadata?.schoolId || activeSchool?.id;
    setIsSandboxAvailable(isSandboxModeActive(targetSchoolId));

    // Fetch server sandbox state so staff devices sync with admin toggle immediately
    syncSandboxModeFromServer(targetSchoolId).then((active) => {
      setIsSandboxAvailable(active);
    });

    const handleSandboxChange = (e: any) => {
      const currentTarget = metadata?.schoolId || activeSchool?.id;
      setIsSandboxAvailable(isSandboxModeActive(currentTarget));
    };
    window.addEventListener("sandbox_mode_changed", handleSandboxChange);
    return () => window.removeEventListener("sandbox_mode_changed", handleSandboxChange);
  }, [metadata?.schoolId, activeSchool?.id]);

  // Poll for verification when transaction reference exists
  useEffect(() => {
    if (!transactionRef || paymentStatus === "paid") return;

    pollIntervalRef.current = setInterval(async () => {
      try {
        const res = await fetch(`/api/squad/verify/${encodeURIComponent(transactionRef)}`);
        if (res.ok) {
          setNetworkNotice("");
          const rawTxt = await res.text();
          let data: any = {};
          try {
            data = rawTxt && rawTxt.trim() ? JSON.parse(rawTxt) : {};
          } catch {
            data = {};
          }
          if (data.isPaid === true && data.status === "success") {
            handleMarkPaymentSuccess(transactionRef);
          } else if (data.status === "failed") {
            setErrorMessage("Payment was not successful or was declined by the bank gateway. Please try initiating payment again.");
            if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
            setPaymentStatus("unpaid");
          }
        }
      } catch (err) {
        // SECURITY: Never mark success on network error! Keep status unconfirmed.
        console.warn("Network issue during payment verification:", err);
        setNetworkNotice("Network connection interrupted. Waiting for stable network to verify payment with payment gateway... Payment has NOT been confirmed.");
      }
    }, 3000);

    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, [transactionRef, paymentStatus]);

  // Handle countdown after payment confirmation
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (isCountingDown && countdown > 0) {
      timer = setTimeout(() => {
        setCountdown((prev) => prev - 1);
      }, 1000);
    } else if (isCountingDown && countdown <= 0) {
      // 10 seconds elapsed: dismiss preview & unlock workspace
      if (onPaymentSuccess) onPaymentSuccess(transactionRef);
      onClose();
    }
    return () => clearTimeout(timer);
  }, [isCountingDown, countdown, onClose, onPaymentSuccess, transactionRef]);

  // Automatically pre-load Squad checkout session & virtual account when modal opens
  useEffect(() => {
    if (!isOpen || paymentStatus === "paid") return;

    let isSubscribed = true;
    setIsLoadingVa(true);

    const schoolId = activeSchool?.id || metadata?.schoolId || "";
    const schoolName = activeSchool?.schoolName || metadata?.schoolName || "School";
    const email = activeSchool?.adminEmail || "boboike600@gmail.com";

    const safeReadJson = async (res: Response) => {
      try {
        const txt = await res.text();
        return txt && txt.trim() ? JSON.parse(txt) : {};
      } catch {
        return {};
      }
    };

    // 1. Preload Squad initiate so checkoutUrl is 100% ready immediately for 0ms instant open
    fetch("/api/squad/initiate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: totalAmountNaira,
        email,
        studentCount,
        className: metadata?.className || "Class",
        schoolId,
        schoolName,
        teacherName: metadata?.teacherName || "Class Teacher",
        term: metadata?.term || "1st Term",
      }),
    })
      .then(safeReadJson)
      .then((data) => {
        if (!isSubscribed) return;
        if (data?.success && data?.checkout_url) {
          setCheckoutUrl(data.checkout_url);
          if (!transactionRef && data.transaction_ref) {
            setTransactionRef(data.transaction_ref);
          }
        }
      })
      .catch((err) => {
        console.warn("Could not pre-initiate Squad checkout:", err);
      });

    // 2. Fetch Squad Virtual Account
    fetch("/api/squad/virtual-account", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        schoolId,
        schoolName,
        email,
        teacherName: metadata?.teacherName || "Class Teacher",
        studentCount,
        className: metadata?.className || "Class",
        term: metadata?.term || "1st Term",
      }),
    })
      .then(safeReadJson)
      .then((data) => {
        if (!isSubscribed) return;
        if (data?.success) {
          setVirtualAccount(data);
          if (data.checkout_url) {
            setCheckoutUrl(data.checkout_url);
          }
          if (!transactionRef && data.transaction_ref) {
            setTransactionRef(data.transaction_ref);
          }
        }
      })
      .catch((err) => {
        console.warn("Could not pre-generate Squad Virtual Account:", err);
      })
      .finally(() => {
        if (isSubscribed) setIsLoadingVa(false);
      });

    return () => {
      isSubscribed = false;
    };
  }, [isOpen, activeSchool?.id, metadata?.className, metadata?.term, studentCount, liveUnitPrice, totalAmountNaira]);

  const handleCopyText = (text: string, fieldName: string) => {
    try {
      navigator.clipboard.writeText(text);
      setCopiedField(fieldName);
      setTimeout(() => setCopiedField(null), 2500);
    } catch {}
  };

  const handleConfirmVaTransfer = async () => {
    const refToVerify = virtualAccount?.transaction_ref || transactionRef;
    if (!refToVerify) {
      setErrorMessage("No active virtual account reference found.");
      return;
    }
    setIsConfirmingVa(true);
    setErrorMessage("");
    try {
      const res = await fetch("/api/squad/simulate-va-payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transaction_ref: refToVerify }),
      });
      const rawTxt = await res.text();
      let data: any = {};
      try {
        data = rawTxt && rawTxt.trim() ? JSON.parse(rawTxt) : {};
      } catch {
        data = {};
      }
      if (data.success || data.isPaid) {
        handleMarkPaymentSuccess(refToVerify);
      } else {
        setErrorMessage(data.error || "Bank transfer not confirmed yet. Please verify transfer in your banking app.");
      }
    } catch (err: any) {
      setErrorMessage("Could not verify transfer with Squad. Check network connection.");
    } finally {
      setIsConfirmingVa(false);
    }
  };

  const handleMarkPaymentSuccess = (verifiedRef?: string) => {
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    const finalRef = verifiedRef || transactionRef || `REF_${Date.now()}`;
    markPaymentCompleted(metadata.schoolId, metadata.className, metadata.term, finalRef);
    setPaymentStatus("paid");
    setIsCountingDown(true);
    setCountdown(10);
    setNetworkNotice("");
    setErrorMessage("");

    // If third term (which includes annual results), trigger the 10-day retention countdown
    if (isThirdTerm && activeSchool) {
      registerAnnualResultGeneration(
        activeSchool.id,
        activeSchool.schoolName,
        metadata.className || "Class",
        metadata.academicYear || "2025/2026"
      ).catch(() => {});
    }
  };

  // Call Squad Initiate API with reliable, unblocked tab navigation
  const handleSubscribeToContinue = async () => {
    setErrorMessage("");
    setNetworkNotice("");

    // 1. FAST PATH (0ms delay): If checkoutUrl is already preloaded in the background
    if (checkoutUrl) {
      setPaymentStatus("verifying");
      const opened = window.open(checkoutUrl, "_blank", "noopener,noreferrer");
      if (!opened) {
        setErrorMessage("Pop-up window was blocked by your browser. Please tap the verified Squad button directly below to open the secure payment portal.");
      }
      return;
    }

    // 2. Fetch Squad Checkout URL on-demand
    setIsInitiatingPayment(true);
    try {
      const email =
        metadata.adminEmail || activeSchool?.adminEmail || "boboike600@gmail.com";
      const res = await fetch("/api/squad/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: totalAmountNaira,
          email,
          studentCount,
          className: metadata.className || "Class",
          schoolId: activeSchool?.id || "",
          schoolName: activeSchool?.schoolName || "School",
          teacherName: metadata.teacherName || "Class Teacher",
          term: metadata.term || "1st Term",
        }),
      });

      const rawText = await res.text();
      let data: any = {};
      try {
        data = rawText && rawText.trim() ? JSON.parse(rawText) : {};
      } catch {
        data = {};
      }
      if (!res.ok || !data.success || !data.checkout_url) {
        throw new Error(data.error || "Could not initiate payment with Squad.");
      }

      setTransactionRef(data.transaction_ref);
      setCheckoutUrl(data.checkout_url);
      setPaymentStatus("verifying");

      // Open checkout URL in a clean top-level tab
      const opened = window.open(data.checkout_url, "_blank", "noopener,noreferrer");
      if (!opened) {
        setErrorMessage("Pop-up window was blocked by your browser. Please tap the verified Squad button directly below to open the secure payment portal.");
      }
    } catch (err: any) {
      console.warn("Subscription notice:", err);
      setErrorMessage(
        err.message || "Failed to connect to Squad. Please verify your internet connection and try again."
      );
    } finally {
      setIsInitiatingPayment(false);
    }
  };

  // Manual payment verification check against Squad gateway (Handles network blips)
  const handleManualVerify = async () => {
    if (!transactionRef) {
      setErrorMessage("No active payment transaction found to verify. Please click 'Subscribe to Continue' to pay.");
      return;
    }
    setIsVerifyingManual(true);
    setErrorMessage("");
    setNetworkNotice("");
    try {
      const res = await fetch(`/api/squad/verify/${encodeURIComponent(transactionRef)}`);
      if (!res.ok) {
        throw new Error(`Server returned HTTP ${res.status}. Please check your internet connection.`);
      }
      const rawText = await res.text();
      let data: any = {};
      try {
        data = rawText && rawText.trim() ? JSON.parse(rawText) : {};
      } catch {
        data = {};
      }
      if (data.isPaid === true && data.status === "success") {
        handleMarkPaymentSuccess(transactionRef);
      } else if (data.status === "failed") {
        setErrorMessage("Payment was declined or failed at the bank. Transaction was NOT completed.");
        setPaymentStatus("unpaid");
      } else {
        setErrorMessage("Payment has not been confirmed by the gateway yet. If you have been debited, please wait a moment and click 'Verify Payment Status'.");
      }
    } catch (err: any) {
      // SECURITY: On network error, strictly do NOT unlock
      setErrorMessage("Network error: Could not verify payment due to connectivity issues. Your transaction is NOT verified. Please reconnect to the internet and verify again.");
    } finally {
      setIsVerifyingManual(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-[#0B0F19]/85 backdrop-blur-md overflow-y-auto animate-fade-in">
      <div className="relative w-full max-w-5xl bg-[#111827] border border-white/[0.08] rounded-2xl shadow-2xl overflow-hidden flex flex-col my-auto max-h-[92vh] max-w-[calc(100vw-16px)]">
        
        {/* Top Calculation Info Bar */}
        <div className="bg-[#111827] p-4 sm:p-6 border-b border-white/[0.08]">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-medium select-none">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Calculation Complete</span>
              </div>
              <h2 className="font-heading text-xl sm:text-2xl font-bold text-white tracking-tight tabular-nums">
                Calculated {studentCount} students... And {studentCount} results are ready!
              </h2>
              <p className="text-xs sm:text-sm text-slate-400 max-w-2xl leading-relaxed">
                Every continuous assessment, exam total, subject ranking, average percentage,
                and official termly report card has been processed and is ready to sync.
              </p>
            </div>
            
            {/* Quick Status Tag */}
            <div className="hidden sm:flex flex-col items-end gap-1 flex-shrink-0">
              <span className="text-[11px] text-slate-400">Class Target</span>
              <span className="text-xs font-medium text-blue-300 bg-blue-500/15 px-2.5 py-1 rounded-full border border-blue-500/30 select-none">
                {metadata.className || "Class"} • {metadata.term || "1st Term"}
              </span>
            </div>
          </div>

          {/* Navigation View Switcher */}
          <div className="flex items-center gap-2 mt-4 pt-3 border-t border-white/[0.08] overflow-x-auto no-scrollbar">
            <button
              onClick={() => setActiveTab("student")}
              className={`whitespace-nowrap shrink-0 flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeTab === "student"
                  ? "bg-[#2563EB] text-white shadow-sm"
                  : "btn-secondary-outline"
              }`}
            >
              <UserCheck className="w-4 h-4" />
              <span>First Student Result (Exact Sheet View)</span>
            </button>
            <button
              onClick={() => setActiveTab("sheet")}
              className={`whitespace-nowrap shrink-0 flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer tabular-nums ${
                activeTab === "sheet"
                  ? "bg-[#2563EB] text-white shadow-sm"
                  : "btn-secondary-outline"
              }`}
            >
              <Table className="w-4 h-4" />
              <span>Calculated Sheet Matrix ({studentCount} Students)</span>
            </button>
          </div>
        </div>

        {/* Content Body Preview Area */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 bg-slate-950/60 space-y-4">
          
          {/* TAB 1: FIRST STUDENT REPORT CARD (EXACT GOOGLE SHEET FORMAT - MATCHING SCREENSHOT) */}
          {activeTab === "student" && firstStudent && (
            <div className="overflow-x-auto p-2 sm:p-4 bg-slate-950/70 rounded-xl">
              <div
                className="sample-preview-card printable-card bg-white text-black border-2 border-black p-4 sm:p-6 min-w-[760px] font-sans text-xs shadow-2xl rounded-sm"
                style={{ backgroundColor: "#FFFFFF", color: "#000000", borderColor: "#000000" }}
              >
                
                {/* 1. Top Section (Column A on left, Center School Details on Cols D-J) */}
                <div
                  className="grid grid-cols-12 items-center pb-2 border-b-2 border-black"
                  style={{ borderColor: "#000000" }}
                >
                  {/* Left Column (Col A) */}
                  <div className="col-span-3 flex items-center gap-2">
                    {schoolLogo ? (
                      <img
                        src={schoolLogo}
                        alt="Crest"
                        className="w-10 h-10 object-contain rounded"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src =
                            "https://i.postimg.cc/yY5xYvDn/Gemini-Generated-Image-22f6d522f6d522f6.jpg";
                        }}
                      />
                    ) : (
                      <span
                        className="text-xs font-black text-black uppercase tracking-tight"
                        style={{ color: "#000000" }}
                      >
                        {schoolName.slice(0, 16)}
                      </span>
                    )}
                  </div>

                  {/* Center Details */}
                  <div className="col-span-9 text-center space-y-0.5">
                    <h2
                      className="text-base sm:text-lg font-black tracking-wide text-black uppercase leading-snug"
                      style={{ color: "#000000" }}
                    >
                      {schoolName}
                    </h2>
                    {schoolAddress && (
                      <p
                        className="text-xs font-bold text-black leading-tight uppercase"
                        style={{ color: "#000000" }}
                      >
                        {schoolAddress}
                      </p>
                    )}
                    {lgaStateStr && (
                      <p
                        className="text-xs font-bold text-black leading-tight uppercase"
                        style={{ color: "#000000" }}
                      >
                        {lgaStateStr}
                      </p>
                    )}
                  </div>
                </div>

                {/* 2. Green Banner: OFFICIAL TERMLY REPORT CARD */}
                <div
                  className="banner-green my-2 bg-[#043b22] text-white font-black text-xs sm:text-sm text-center py-1.5 px-6 uppercase tracking-wider mx-auto max-w-md border-2 border-black shadow-sm"
                  style={{ borderColor: "#000000" }}
                >
                  OFFICIAL TERMLY REPORT CARD
                </div>

                {/* 3. Student Biodata Rows (Exact Spreadsheet Grid Layout) */}
                <div
                  className="text-xs text-black font-bold space-y-1 my-2"
                  style={{ color: "#000000" }}
                >
                  <div className="flex justify-between items-center py-0.5">
                    <span>
                      NAME:{" "}
                      <span className="font-black text-black uppercase" style={{ color: "#000000" }}>
                        {firstStudent.name}
                      </span>
                    </span>
                    <span className="space-x-4">
                      <span>
                        Gender:{" "}
                        <span className="font-black text-black uppercase" style={{ color: "#000000" }}>
                          {firstStudent.gender
                            ? firstStudent.gender.toUpperCase().startsWith("F")
                              ? "FEMALE"
                              : "MALE"
                            : "FEMALE"}
                        </span>
                      </span>
                      <span>
                        Class:{" "}
                        <span className="font-black text-black" style={{ color: "#000000" }}>
                          {metadata.className || "Class Broadsheet"}
                        </span>
                      </span>
                    </span>
                  </div>

                  <div
                    className="flex justify-between items-center py-1 border-t-2 border-black text-xs"
                    style={{ borderColor: "#000000", color: "#000000" }}
                  >
                    <span>
                      Term:{" "}
                      <span className="font-black text-black" style={{ color: "#000000" }}>
                        {metadata.term || "Not Specified"}
                      </span>
                    </span>
                    <span>
                      Session:{" "}
                      <span className="font-black text-black" style={{ color: "#000000" }}>
                        {metadata.academicYear || "2025/2026"}
                      </span>
                    </span>
                    <span>
                      Total score:{" "}
                      <span className="result-number font-black text-black text-sm" style={{ color: "#000000" }}>
                        {firstStudent.grandTotal > 0 ? firstStudent.grandTotal : ""}
                      </span>
                    </span>
                    <span>
                      Average:{" "}
                      <span className="result-number font-black text-black text-sm" style={{ color: "#000000" }}>
                        {firstStudent.grandTotal > 0 ? `${firstStudent.averagePercentage.toFixed(1)}%` : ""}
                      </span>
                    </span>
                    <span>
                      Position:{" "}
                      <span className="result-number font-black text-black text-sm" style={{ color: "#000000" }}>
                        {firstStudent.grandTotal > 0 ? getOrd(firstStudent.classPosition) : ""}
                      </span>
                    </span>
                  </div>

                  <div
                    className="py-1 border-t-2 border-black text-xs"
                    style={{ borderColor: "#000000", color: "#000000" }}
                  >
                    <span>
                      Next Term Begins:{" "}
                      <span className="font-black text-black" style={{ color: "#000000" }}>
                        {metadata.nextTermResumption || "13/1/26"}
                      </span>
                    </span>
                  </div>
                </div>

                {/* Empty Grid Row Spacer */}
                <div className="h-1.5" />

                {/* 4. Academic Performance Breakdown Table with Full Solid Black Gridlines */}
                <div
                  className="overflow-x-auto my-2 border-2 border-black"
                  style={{ borderColor: "#000000" }}
                >
                  <table
                    className="w-full text-xs text-center border-collapse border-2 border-black text-black bg-white"
                    style={{ borderColor: "#000000", borderCollapse: "collapse", color: "#000000" }}
                  >
                    <thead>
                      <tr
                        className="bg-slate-100 border-b-2 border-black font-black text-black"
                        style={{ borderColor: "#000000", color: "#000000" }}
                      >
                        <th
                          rowSpan={2}
                          className="result-subject py-2 px-2.5 text-left border-2 border-black text-black font-black min-w-[200px] text-xs bg-slate-100"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          Subjects
                        </th>
                        <th
                          colSpan={4}
                          className="py-1.5 px-2 text-center border-2 border-black text-black font-black text-xs bg-slate-100"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          Continuous Assessment
                        </th>
                        <th
                          className="py-1.5 px-1.5 text-center border-2 border-black text-black font-black w-12 text-xs bg-slate-100"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          C / A
                        </th>
                        <th
                          className="py-1.5 px-1.5 text-center border-2 border-black text-black font-black w-12 text-xs bg-slate-100"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          Exam
                        </th>
                        <th
                          className="py-1.5 px-1.5 text-center border-2 border-black text-black font-black w-14 text-xs bg-slate-100"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          Total
                        </th>
                        <th
                          rowSpan={2}
                          className="py-1.5 px-1.5 text-center border-2 border-black text-black font-black w-14 text-xs bg-slate-100"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          Position
                        </th>
                        <th
                          rowSpan={2}
                          className="py-1.5 px-1.5 text-center border-2 border-black text-black font-black w-12 text-xs bg-slate-100"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          Grade
                        </th>
                        <th
                          rowSpan={2}
                          className="py-1.5 px-2 text-center border-2 border-black text-black font-black w-24 text-xs bg-slate-100"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          Remark
                        </th>
                      </tr>
                      <tr
                        className="bg-slate-100 border-b-2 border-black text-xs font-black text-black"
                        style={{ borderColor: "#000000", color: "#000000" }}
                      >
                        <th
                          className="result-number py-1 px-1 border-2 border-black text-black font-black w-9 bg-slate-100 text-center text-xs"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          5
                        </th>
                        <th
                          className="result-number py-1 px-1 border-2 border-black text-black font-black w-9 bg-slate-100 text-center text-xs"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          10
                        </th>
                        <th
                          className="result-number py-1 px-1 border-2 border-black text-black font-black w-9 bg-slate-100 text-center text-xs"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          15
                        </th>
                        <th
                          className="result-number py-1 px-1 border-2 border-black text-black font-black w-9 bg-slate-100 text-center text-xs"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          10
                        </th>
                        <th
                          className="result-number py-1 px-1 border-2 border-black text-black font-black w-12 bg-slate-100 text-center text-xs"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          40
                        </th>
                        <th
                          className="result-number py-1 px-1 border-2 border-black text-black font-black w-12 bg-slate-100 text-center text-xs"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          60
                        </th>
                        <th
                          className="result-number py-1 px-1 border-2 border-black text-black font-black w-14 bg-slate-100 text-center text-xs"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          100
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white">
                      {subjects.map((subj, sIdx) => {
                        const res = firstStudent.subjectResults[subj] || ({} as any);
                        const rawTest =
                          res.test !== undefined && res.test !== ""
                            ? Number(res.test)
                            : firstStudentRaw?.scores?.[subj]?.test !== undefined
                            ? Number(firstStudentRaw.scores[subj].test)
                            : null;
                        const rawExam =
                          res.exam !== undefined && res.exam !== ""
                            ? Number(res.exam)
                            : firstStudentRaw?.scores?.[subj]?.exam !== undefined
                            ? Number(firstStudentRaw.scores[subj].exam)
                            : null;
                        const hasTaken = rawTest !== null || rawExam !== null;
                        const testVal = rawTest ?? 0;
                        const examVal = rawExam ?? 0;
                        const tot =
                          res.total !== undefined ? Number(res.total) : hasTaken ? testVal + examVal : 0;

                        let ca1: any = "";
                        let ca2: any = "";
                        let ca3: any = "";
                        let ca4: any = "";
                        if (hasTaken && testVal > 0) {
                          ca1 = Math.round((testVal / 40) * 5) || "";
                          ca2 = Math.round((testVal / 40) * 10) || "";
                          ca3 = Math.round((testVal / 40) * 15) || "";
                          ca4 =
                            testVal - (Number(ca1) || 0) - (Number(ca2) || 0) - (Number(ca3) || 0) ||
                            "";
                        }

                        let gr = "F";
                        let rem = "Fail";
                        if (tot >= 70) {
                          gr = "A";
                          rem = "Distinction";
                        } else if (tot >= 60) {
                          gr = "B";
                          rem = "Very Good";
                        } else if (tot >= 55) {
                          gr = "C";
                          rem = "Credit";
                        } else if (tot >= 40) {
                          gr = "P";
                          rem = "Pass";
                        }

                        const subjRank = subjectRankMap[subj]?.[firstStudent.id];
                        const subjPosition = hasTaken && subjRank ? getOrd(subjRank) : "";

                        return (
                          <tr
                            key={`sheet-row-${subj}-${sIdx}`}
                            className="border-b-2 border-black bg-white"
                            style={{ borderColor: "#000000" }}
                          >
                            <td
                              className="result-subject py-1.5 px-2.5 text-left font-black border-2 border-black text-black min-w-[200px] text-xs bg-white"
                              style={{ color: "#000000", borderColor: "#000000" }}
                            >
                              {sIdx + 1}. {subj}
                            </td>
                            <td
                              className="result-number py-1.5 px-1 border-2 border-black text-xs font-black text-black text-center bg-white"
                              style={{ color: "#000000", borderColor: "#000000" }}
                            >
                              {hasTaken ? ca1 : ""}
                            </td>
                            <td
                              className="result-number py-1.5 px-1 border-2 border-black text-xs font-black text-black text-center bg-white"
                              style={{ color: "#000000", borderColor: "#000000" }}
                            >
                              {hasTaken ? ca2 : ""}
                            </td>
                            <td
                              className="result-number py-1.5 px-1 border-2 border-black text-xs font-black text-black text-center bg-white"
                              style={{ color: "#000000", borderColor: "#000000" }}
                            >
                              {hasTaken ? ca3 : ""}
                            </td>
                            <td
                              className="result-number py-1.5 px-1 border-2 border-black text-xs font-black text-black text-center bg-white"
                              style={{ color: "#000000", borderColor: "#000000" }}
                            >
                              {hasTaken ? ca4 : ""}
                            </td>
                            <td
                              className="result-number py-1.5 px-1 border-2 border-black font-black text-black text-xs text-center bg-white"
                              style={{ color: "#000000", borderColor: "#000000" }}
                            >
                              {hasTaken && testVal > 0 ? testVal : ""}
                            </td>
                            <td
                              className="result-number py-1.5 px-1 border-2 border-black font-black text-black text-xs text-center bg-white"
                              style={{ color: "#000000", borderColor: "#000000" }}
                            >
                              {hasTaken && examVal > 0 ? examVal : ""}
                            </td>
                            <td
                              className="result-number py-1.5 px-1 border-2 border-black font-black text-black text-xs text-center bg-white"
                              style={{ color: "#000000", borderColor: "#000000" }}
                            >
                              {hasTaken && tot > 0 ? tot : ""}
                            </td>
                            <td
                              className="result-number py-1.5 px-1 border-2 border-black text-xs font-black text-black text-center bg-white"
                              style={{ color: "#000000", borderColor: "#000000" }}
                            >
                              {hasTaken && tot > 0 ? subjPosition : ""}
                            </td>
                            <td
                              className="result-number py-1.5 px-1 border-2 border-black font-black text-black text-xs text-center bg-white"
                              style={{ color: "#000000", borderColor: "#000000" }}
                            >
                              {hasTaken && tot > 0 ? gr : ""}
                            </td>
                            <td
                              className="py-1.5 px-2 border-2 border-black text-left font-black text-black text-xs bg-white"
                              style={{ color: "#000000", borderColor: "#000000" }}
                            >
                              {hasTaken && tot > 0 ? rem : ""}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* 5. Key to Grades */}
                <div
                  className="text-xs font-bold text-black py-1.5 px-2 border-2 border-black bg-slate-50 my-2"
                  style={{ color: "#000000", borderColor: "#000000" }}
                >
                  Key to Grades: A.(Distinction) = 70% &amp; above, C.(Credit) = 55 - 69%, P.(Pass) = 40 - 54%, F.(Fail) = Below 40%
                </div>

                {/* 6. Affective & Psychomotor Rating Grid (Solid Black Gridlines & Numbers) */}
                <div
                  className="overflow-x-auto my-2 border-2 border-black"
                  style={{ borderColor: "#000000" }}
                >
                  <table
                    className="w-full text-xs text-center border-collapse border-2 border-black text-black bg-white"
                    style={{ borderColor: "#000000", borderCollapse: "collapse", color: "#000000" }}
                  >
                    <tbody>
                      <tr className="border-b-2 border-black" style={{ borderColor: "#000000" }}>
                        <td
                          className="p-1.5 text-left font-black border-2 border-black text-black w-[18%] bg-white"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          1. Punctuality
                        </td>
                        <td
                          className="result-number p-1.5 font-black border-2 border-black text-black w-[7%] text-center text-xs bg-white"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          4
                        </td>
                        <td
                          className="p-1.5 text-left font-black border-2 border-black text-black w-[18%] bg-white"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          3. Neatness
                        </td>
                        <td
                          className="result-number p-1.5 font-black border-2 border-black text-black w-[7%] text-center text-xs bg-white"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          3
                        </td>
                        <td
                          className="p-1.5 text-left font-black border-2 border-black text-black w-[18%] bg-white"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          5. Obedience
                        </td>
                        <td
                          className="result-number p-1.5 font-black border-2 border-black text-black w-[7%] text-center text-xs bg-white"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          4
                        </td>
                        <td
                          className="p-1.5 text-left font-black border-2 border-black text-black w-[18%] bg-white"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          7. Attentive...
                        </td>
                        <td
                          className="result-number p-1.5 font-black border-2 border-black text-black w-[7%] text-center text-xs bg-white"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          3
                        </td>
                      </tr>
                      <tr>
                        <td
                          className="p-1.5 text-left font-black border-2 border-black text-black bg-white"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          2. Attendance
                        </td>
                        <td
                          className="result-number p-1.5 font-black border-2 border-black text-black text-center text-xs bg-white"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          5
                        </td>
                        <td
                          className="p-1.5 text-left font-black border-2 border-black text-black bg-white"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          4. Self Control
                        </td>
                        <td
                          className="result-number p-1.5 font-black border-2 border-black text-black text-center text-xs bg-white"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          4
                        </td>
                        <td
                          className="p-1.5 text-left font-black border-2 border-black text-black bg-white"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          6. Politeness
                        </td>
                        <td
                          className="result-number p-1.5 font-black border-2 border-black text-black text-center text-xs bg-white"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          5
                        </td>
                        <td
                          className="p-1.5 text-left font-black border-2 border-black text-black bg-white"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          8. Speaking
                        </td>
                        <td
                          className="result-number p-1.5 font-black border-2 border-black text-black text-center text-xs bg-white"
                          style={{ color: "#000000", borderColor: "#000000" }}
                        >
                          4
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* 8. Comments & Account Details Boxes (Solid Black Borders & Text) */}
                <div
                  className="border-2 border-black p-2 text-xs text-black font-semibold leading-relaxed bg-white"
                  style={{ color: "#000000", borderColor: "#000000" }}
                >
                  <strong className="text-black font-black" style={{ color: "#000000" }}>Form Teacher's Comment:</strong> {teacherComment}
                </div>
                <div
                  className="border-2 border-black border-t-0 p-2 text-xs text-black font-semibold leading-relaxed bg-white"
                  style={{ color: "#000000", borderColor: "#000000" }}
                >
                  <strong className="text-black font-black" style={{ color: "#000000" }}>Principal's Comment:</strong> {principalComment}
                </div>
                {accountDetails && (
                  <div
                    className="border-2 border-black border-t-0 p-2 text-xs text-black font-semibold leading-relaxed bg-white"
                    style={{ color: "#000000", borderColor: "#000000" }}
                  >
                    <strong className="text-black font-black" style={{ color: "#000000" }}>Account Details:</strong> {accountDetails}
                  </div>
                )}

                {/* 9. IF 3RD TERM: 8 BLANK ROWS SPACING + TOTAL ANNUAL RESULT */}
                {isThirdTerm && firstStudentAnnual && (
                  <div className="mt-5 pt-3 border-t-2 border-black" style={{ borderColor: "#000000" }}>
                    {/* 8 Blank Rows Spacing (Exact Google Sheet Layout) */}
                    <div
                      className="my-3 border-2 border-black overflow-hidden bg-white"
                      style={{ borderColor: "#000000" }}
                    >
                      <div
                        className="text-xs uppercase font-bold text-black px-3 py-1 bg-slate-100 border-b-2 border-black flex items-center justify-between"
                        style={{ color: "#000000", borderColor: "#000000" }}
                      >
                        <span>--- 8 Blank Rows Spacing (Google Sheet Report Layout) ---</span>
                        <span>3rd Term to Annual Spacing</span>
                      </div>
                      {[1, 2, 3, 4, 5, 6, 7, 8].map((ln) => (
                        <div
                          key={`sheet-spacer-${ln}`}
                          className="h-5 border-b border-dashed border-black flex items-center justify-between px-3 text-xs text-black font-bold"
                          style={{ borderColor: "#000000", color: "#000000" }}
                        >
                          <span>Row +{ln}</span>
                          <span>[Blank Sheet Space]</span>
                        </div>
                      ))}
                    </div>

                    {/* Total Annual Result Table Container */}
                    <div
                      className="border-2 border-black rounded-sm p-4 bg-white space-y-3"
                      style={{ borderColor: "#000000" }}
                    >
                      {/* Centered Section Header */}
                      <div
                        className="w-full flex flex-col items-center justify-center text-center pb-3 border-b-2 border-black"
                        style={{ borderColor: "#000000" }}
                      >
                        <div className="inline-flex items-center justify-center gap-1.5 px-3 py-0.5 rounded-full text-xs uppercase font-black bg-emerald-100 text-emerald-950 border-2 border-emerald-600 mb-1">
                          <Sparkles className="w-3.5 h-3.5 text-emerald-800" />
                          Cumulative Session Record (1st, 2nd & 3rd Terms Verified)
                        </div>
                        <h3
                          className="text-sm sm:text-base font-black tracking-wider text-center uppercase text-black"
                          style={{ color: "#000000" }}
                        >
                          TOTAL ANNUAL RESULT (CUMULATIVE 1ST, 2ND &amp; 3RD TERMS)
                        </h3>
                        <p
                          className="text-xs text-center mt-1 text-black font-bold"
                          style={{ color: "#000000" }}
                        >
                          STUDENT:{" "}
                          <strong className="text-black font-black" style={{ color: "#000000" }}>{firstStudent.name.toUpperCase()}</strong>{" "}
                          | CLASS:{" "}
                          <strong className="text-black font-black" style={{ color: "#000000" }}>
                            {(metadata.className || "").toUpperCase()}
                          </strong>{" "}
                          | SESSION:{" "}
                          <strong className="text-black font-black" style={{ color: "#000000" }}>
                            {(metadata.academicYear || "").toUpperCase()}
                          </strong>
                        </p>
                      </div>

                      {/* Annual Result Grid Table */}
                      <div
                        className="overflow-x-auto border-2 border-black"
                        style={{ borderColor: "#000000" }}
                      >
                        <table
                          className="w-full border-collapse border-2 border-black text-xs text-center text-black bg-white"
                          style={{ borderColor: "#000000", borderCollapse: "collapse", color: "#000000" }}
                        >
                          <thead>
                            <tr
                              className="bg-slate-100 border-b-2 border-black text-xs uppercase tracking-wider text-black font-black"
                              style={{ borderColor: "#000000", color: "#000000" }}
                            >
                              <th
                                className="p-2 text-center w-12 border-2 border-black font-black text-black bg-slate-100"
                                style={{ color: "#000000", borderColor: "#000000" }}
                              >
                                S/N
                              </th>
                              <th
                                className="result-subject p-2 text-left border-2 border-black min-w-[200px] font-black text-black bg-slate-100"
                                style={{ color: "#000000", borderColor: "#000000" }}
                              >
                                Subject
                              </th>
                              <th
                                className="p-2 text-center font-black border-2 border-black w-28 text-black bg-slate-100"
                                style={{ color: "#000000", borderColor: "#000000" }}
                              >
                                Total Score (300)
                              </th>
                              <th
                                className="p-2 text-center font-black border-2 border-black w-24 text-black bg-slate-100"
                                style={{ color: "#000000", borderColor: "#000000" }}
                              >
                                Average (100)
                              </th>
                              <th
                                className="p-2 text-center font-black border-2 border-black w-16 text-black bg-slate-100"
                                style={{ color: "#000000", borderColor: "#000000" }}
                              >
                                Grade
                              </th>
                              <th
                                className="p-2 text-center font-black border-2 border-black w-24 text-black bg-slate-100"
                                style={{ color: "#000000", borderColor: "#000000" }}
                              >
                                Remark
                              </th>
                            </tr>
                          </thead>
                          <tbody className="text-xs bg-white">
                            {firstStudentAnnual.annualSubjects.map((sub, sIdx) => (
                              <tr
                                key={`annual-sub-${sub.subject}-${sIdx}`}
                                className="border-b-2 border-black bg-white"
                                style={{ borderColor: "#000000" }}
                              >
                                <td
                                  className="result-number p-2 text-center font-black text-black border-2 border-black w-12 bg-white"
                                  style={{ color: "#000000", borderColor: "#000000" }}
                                >
                                  {sIdx + 1}
                                </td>
                                <td
                                  className="result-subject p-2 text-left font-black text-black border-2 border-black min-w-[200px] bg-white"
                                  style={{ color: "#000000", borderColor: "#000000" }}
                                >
                                  {sub.subject}
                                </td>
                                <td
                                  className="result-number p-2 text-center font-black text-black border-2 border-black w-28 bg-white"
                                  style={{ color: "#000000", borderColor: "#000000" }}
                                >
                                  {sub.totalScore300}
                                </td>
                                <td
                                  className="result-number p-2 text-center font-black text-black border-2 border-black w-24 bg-white"
                                  style={{ color: "#000000", borderColor: "#000000" }}
                                >
                                  {sub.average100.toFixed(1)}
                                </td>
                                <td
                                  className="result-number p-2 text-center font-black border-2 border-black w-16 text-black bg-white"
                                  style={{ color: "#000000", borderColor: "#000000" }}
                                >
                                  <span
                                    className="inline-block min-w-[26px] px-2 py-0.5 rounded text-xs font-black border-2 border-black bg-slate-100 text-black"
                                    style={{ color: "#000000", borderColor: "#000000" }}
                                  >
                                    {sub.grade}
                                  </span>
                                </td>
                                <td
                                  className="p-2 text-center text-xs font-bold text-black border-2 border-black w-24 bg-white"
                                  style={{ color: "#000000", borderColor: "#000000" }}
                                >
                                  {sub.remark}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* Dedicated Boxed Summary Section Spanning Full Width */}
                      <div
                        className="mt-3 rounded border-2 border-black overflow-hidden bg-white"
                        style={{ borderColor: "#000000" }}
                      >
                        <div className="grid grid-cols-2 sm:grid-cols-4 divide-x-2 divide-y-2 sm:divide-y-0 divide-black" style={{ borderColor: "#000000" }}>
                          <div
                            className="p-2.5 text-center flex flex-col items-center justify-center bg-white"
                            style={{ borderColor: "#000000" }}
                          >
                            <span
                              className="text-xs uppercase font-black text-black block mb-0.5"
                              style={{ color: "#000000" }}
                            >
                              TOTAL
                            </span>
                            <span
                              className="result-number text-xl font-black text-black"
                              style={{ color: "#000000" }}
                            >
                              {firstStudentAnnual.annualGrandTotal}
                            </span>
                            <span
                              className="text-xs text-black font-bold block"
                              style={{ color: "#000000" }}
                            >
                              out of {firstStudentAnnual.annualSubjects.length * 300}
                            </span>
                          </div>

                          <div
                            className="p-2.5 text-center flex flex-col items-center justify-center bg-white"
                            style={{ borderColor: "#000000" }}
                          >
                            <span
                              className="text-xs uppercase font-black text-black block mb-0.5"
                              style={{ color: "#000000" }}
                            >
                              AVERAGE
                            </span>
                            <span
                              className="result-number text-xl font-black text-black"
                              style={{ color: "#000000" }}
                            >
                              {firstStudentAnnual.annualAverage.toFixed(1)}%
                            </span>
                            <span
                              className="text-xs text-black font-bold block"
                              style={{ color: "#000000" }}
                            >
                              Cumulative 100%
                            </span>
                          </div>

                          <div
                            className="p-2.5 text-center flex flex-col items-center justify-center bg-white"
                            style={{ borderColor: "#000000" }}
                          >
                            <span
                              className="text-xs uppercase font-black text-black block mb-0.5"
                              style={{ color: "#000000" }}
                            >
                              POSITION
                            </span>
                            <span
                              className="result-number text-xl font-black text-black"
                              style={{ color: "#000000" }}
                            >
                              {getOrd(firstStudentAnnual.annualPosition).toUpperCase()}
                            </span>
                            <span
                              className="text-xs text-black font-bold block"
                              style={{ color: "#000000" }}
                            >
                              Class Rank
                            </span>
                          </div>

                          <div
                            className="p-2.5 text-center flex flex-col items-center justify-center bg-white"
                            style={{ borderColor: "#000000" }}
                          >
                            <span
                              className="text-xs uppercase font-black text-black block mb-0.5"
                              style={{ color: "#000000" }}
                            >
                              PROMOTION STATUS
                            </span>
                            <span
                              className="text-xs sm:text-sm font-black tracking-wide block uppercase text-black"
                              style={{ color: "#000000" }}
                            >
                              {firstStudentAnnual.promotionStatus}
                            </span>
                            <span
                              className="text-xs text-black font-bold block"
                              style={{ color: "#000000" }}
                            >
                              Decision Status
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: CALCULATED SHEET PREVIEW (MASTER MATRIX) */}
          {activeTab === "sheet" && (
            <div className="border border-white/[0.08] rounded-xl overflow-hidden bg-[#111827] shadow-lg">
              <div className="bg-[#0B0F19] px-4 py-2.5 border-b border-white/[0.08] flex items-center justify-between text-xs text-slate-300">
                <span className="font-heading font-semibold text-white">
                  {metadata.className || "Class"} Broadsheet Matrix Preview
                </span>
                <span className="text-slate-400 tabular-nums">
                  Showing all {studentCount} students
                </span>
              </div>
              <div className="overflow-x-auto max-h-72">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-[#0B0F19] text-slate-300 border-b border-white/[0.08] text-[11px]">
                      <th className="p-2.5 border-r border-white/[0.06] text-center">#</th>
                      <th className="p-2.5 border-r border-white/[0.06] min-w-[160px]">Student Name</th>
                      <th className="p-2.5 border-r border-white/[0.06] text-center">Gender</th>
                      {subjects.slice(0, 5).map((subj) => (
                        <th key={subj} className="p-2.5 border-r border-white/[0.06] text-center">
                          {subj} (Tot)
                        </th>
                      ))}
                      <th className="p-2.5 border-r border-white/[0.06] text-center">Grand Total</th>
                      <th className="p-2.5 border-r border-white/[0.06] text-center">Avg %</th>
                      <th className="p-2.5 text-center">Position</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] text-slate-300 font-mono-code tabular-nums text-[11px]">
                    {computedStudents.slice(0, 8).map((stu, idx) => (
                      <tr key={stu.id || idx} className="hover:bg-slate-800/40">
                        <td className="p-2.5 border-r border-white/[0.06] text-center text-slate-500 font-sans">
                          {idx + 1}
                        </td>
                        <td className="p-2.5 border-r border-white/[0.06] font-sans font-semibold text-white uppercase">
                          {stu.name}
                        </td>
                        <td className="p-2.5 border-r border-white/[0.06] text-center text-slate-400">
                          {stu.gender || "-"}
                        </td>
                        {subjects.slice(0, 5).map((subj) => (
                          <td
                            key={subj}
                            className="p-2.5 border-r border-white/[0.06] text-center font-medium text-slate-200"
                          >
                            {stu.subjectResults[subj]?.total && stu.subjectResults[subj]?.total > 0
                              ? stu.subjectResults[subj].total
                              : ""}
                          </td>
                        ))}
                        <td className="p-2.5 border-r border-white/[0.06] text-center font-bold text-emerald-400">
                          {stu.grandTotal > 0 ? stu.grandTotal : ""}
                        </td>
                        <td className="p-2.5 border-r border-white/[0.06] text-center font-bold text-blue-400">
                          {stu.grandTotal > 0 ? `${stu.averagePercentage.toFixed(1)}%` : ""}
                        </td>
                        <td className="p-2.5 text-center font-bold text-blue-300">
                          {stu.grandTotal > 0 ? getOrd(stu.classPosition) : ""}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Official Per-Student Pricing Info Card */}
          <div className="p-5 rounded-2xl bg-[#111827] border border-white/[0.08] text-xs text-slate-300 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center shrink-0 text-blue-400 font-bold text-lg">
                ₦
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-heading font-bold text-white text-sm sm:text-base tabular-nums">
                    ₦{pricePerStudent.toLocaleString()} per student
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-300 text-xs font-medium select-none">
                    Super Admin Rate
                  </span>
                </div>
                <p className="text-slate-300 text-xs sm:text-[13px] leading-relaxed tabular-nums">
                  The subscription fee is <strong className="text-white">₦{pricePerStudent.toLocaleString()} for each student</strong>. For <strong className="text-white">{studentCount} registered student{studentCount === 1 ? "" : "s"}</strong>, the total amount is <strong className="text-emerald-400 font-bold">₦{totalAmountNaira.toLocaleString()}</strong>.
                </p>
                <div className="text-slate-400 text-[11px] flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 tabular-nums">
                  <span>Rate: <strong className="text-slate-200">₦{pricePerStudent.toLocaleString()}/student</strong></span>
                  <span>Total: <strong className="text-emerald-400">₦{totalAmountNaira.toLocaleString()}</strong> ({studentCount} students)</span>
                  <span>Gateway: <strong className="text-slate-200">Squad Co</strong></span>
                </div>
              </div>
            </div>
            <div className="sm:text-right shrink-0 bg-[#0B0F19] px-4 py-2.5 rounded-xl border border-white/[0.08] tabular-nums">
              <div className="text-[11px] font-medium text-slate-400">Per-Student Rate</div>
              <div className="text-lg sm:text-xl font-bold text-white">
                ₦{pricePerStudent.toLocaleString()}<span className="text-xs font-normal text-slate-400">/student</span>
              </div>
            </div>
          </div>

          {/* PAYMENT METHOD SELECTOR */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#111827] overflow-hidden">
            {/* Tabs */}
            <div className="flex overflow-x-auto no-scrollbar border-b border-white/[0.08] bg-[#0B0F19]">
              <button
                type="button"
                onClick={() => setPaymentMethod("virtual_account")}
                className={`flex-1 whitespace-nowrap shrink-0 flex items-center justify-center gap-2 py-3 px-4 text-xs font-semibold transition-all cursor-pointer ${
                  paymentMethod === "virtual_account"
                    ? "bg-blue-600/15 text-blue-300 border-b-2 border-blue-500"
                    : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
                }`}
              >
                <Landmark className="w-4 h-4 text-blue-400" />
                <span>Squad Virtual Account (Bank Transfer)</span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-medium select-none">
                  Recommended
                </span>
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod("card")}
                className={`flex-1 whitespace-nowrap shrink-0 flex items-center justify-center gap-2 py-3 px-4 text-xs font-semibold transition-all cursor-pointer ${
                  paymentMethod === "card"
                    ? "bg-blue-600/15 text-blue-300 border-b-2 border-blue-500"
                    : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
                }`}
              >
                <CreditCard className="w-4 h-4 text-slate-400" />
                <span>Online Card / Web Checkout</span>
              </button>
            </div>

            {/* TAB 1: SQUAD VIRTUAL ACCOUNT */}
            {paymentMethod === "virtual_account" ? (
              <div className="p-5 space-y-4">
                {isLoadingVa && !virtualAccount ? (
                  <div className="py-8 flex flex-col items-center justify-center text-center space-y-3">
                    <Loader2 className="w-7 h-7 text-blue-400 animate-spin" />
                    <p className="text-sm font-semibold text-slate-300">
                      Generating dedicated Squad GTBank Virtual Account for {schoolName}...
                    </p>
                  </div>
                ) : (
                  <>
                    {/* BANK SELECTION NOTICE */}
                    <div className="p-4 rounded-xl bg-[#0B0F19] border border-blue-500/30 text-xs text-slate-300 space-y-2.5">
                      <div className="flex items-center gap-2 font-semibold text-white text-sm">
                        <Landmark className="w-4 h-4 text-blue-400 shrink-0" />
                        <span>Which Bank to Select in Your Banking App</span>
                      </div>
                      <div className="bg-[#111827] p-3 rounded-lg border border-white/[0.08] space-y-1.5">
                        <div className="text-xs font-semibold text-slate-200 flex flex-wrap items-center gap-2">
                          <span>Bank to select:</span>
                          <span className="px-2.5 py-0.5 rounded-full bg-blue-500/15 text-blue-300 font-mono-code border border-blue-500/30 select-none">
                            Guaranty Trust Bank (GTBank / GTCO)
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 leading-relaxed">
                          Do not search for &ldquo;Squad&rdquo;. Squad operates through <strong className="text-slate-200">Guaranty Trust Bank (GTCO)</strong>. In OPay, PalmPay, Kuda, Zenith, First Bank, Access Bank, or UBA, select <strong className="text-slate-200">Guaranty Trust Bank (GTBank)</strong>.
                        </p>
                      </div>
                    </div>

                    {/* OFFICIAL SQUAD LIVE GTBANK TRANSFER PORTAL */}
                    {checkoutUrl && (
                      <div className="p-4 rounded-xl bg-[#0B0F19] border border-emerald-500/30 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
                            <Building2 className="w-4 h-4 text-emerald-400" />
                            <span>Official Squad GTBank Transfer Portal</span>
                          </span>
                          <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-medium select-none">
                            Instant Auto-Credit
                          </span>
                        </div>
                        <p className="text-xs text-slate-400">
                          Open Squad to issue a real-time GTBank dynamic account with automatic NIBSS credit detection:
                        </p>
                        <a
                          href={checkoutUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setPaymentStatus("verifying")}
                          className="btn-primary-emerald w-full h-11 px-4 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer text-center tabular-nums"
                        >
                          <ExternalLink className="w-4 h-4" />
                          <span>Open Squad Live GTBank Transfer (₦{totalAmountNaira.toLocaleString()})</span>
                        </a>
                      </div>
                    )}

                    {/* LIVE GTBANK NUBAN DETAILS */}
                    {virtualAccount?.is_live_nuban && virtualAccount?.virtual_account_number ? (
                      <>
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-2 border-b border-white/[0.08]">
                          <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-lg bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-300 font-bold text-xs">
                              GTB
                            </div>
                            <div>
                              <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-2 flex-wrap">
                                <span>{virtualAccount?.bank_name || "Guaranty Trust Bank (GTBank)"}</span>
                                <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 font-mono-code select-none">
                                  Code: {virtualAccount?.bank_code || "058"}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-400">
                                Squad by HabariPay / GTCO Dedicated Virtual NUBAN
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-medium select-none">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                            <span>Virtual Account Active</span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div className="p-4 rounded-xl bg-[#0B0F19] border border-white/[0.08] space-y-1.5">
                            <div className="text-xs text-slate-400 font-medium flex items-center justify-between">
                              <span>Virtual Account Number</span>
                              <span className="text-[11px]">GTBank NUBAN</span>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xl sm:text-2xl font-bold font-mono-code tabular-nums tracking-wider text-white select-all">
                                {virtualAccount.virtual_account_number}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyText(
                                    virtualAccount.virtual_account_number || "",
                                    "account_number"
                                  )
                                }
                                className="btn-secondary-outline px-3 py-1.5 rounded-lg text-xs flex items-center gap-1 cursor-pointer shrink-0"
                              >
                                {copiedField === "account_number" ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                                    <span className="text-emerald-400">Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>Copy</span>
                                  </>
                                )}
                              </button>
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              Account Name:{" "}
                              <strong className="text-slate-200">
                                {virtualAccount.account_name || "Fav Lis Noble Tech Company"}
                              </strong>
                            </div>
                          </div>

                          <div className="p-4 rounded-xl bg-[#0B0F19] border border-white/[0.08] space-y-1.5">
                            <div className="text-xs text-slate-400 font-medium flex items-center justify-between">
                              <span>Exact Transfer Amount</span>
                              <span className="text-[11px] tabular-nums">
                                {studentCount} Students @ ₦{pricePerStudent.toLocaleString()}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xl sm:text-2xl font-bold text-white tabular-nums">
                                ₦{totalAmountNaira.toLocaleString()}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyText(String(totalAmountNaira), "amount")
                                }
                                className="btn-secondary-outline px-3 py-1.5 rounded-lg text-xs flex items-center gap-1 cursor-pointer shrink-0"
                              >
                                {copiedField === "amount" ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                                    <span className="text-emerald-400">Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>Copy</span>
                                  </>
                                )}
                              </button>
                            </div>
                            <div className="text-[11px] text-slate-400">
                              Transfer the exact amount for instant confirmation.
                            </div>
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="p-4 rounded-xl bg-[#0B0F19] border border-white/[0.08] space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-bold text-xs">
                              GTB
                            </div>
                            <div>
                              <div className="text-xs sm:text-sm font-semibold text-white">
                                Verified GTBank Account Resolution
                              </div>
                              <div className="text-[11px] text-emerald-400">
                                Beneficiary: Fav Lis Noble Tech Company (Squad / GTBank)
                              </div>
                            </div>
                          </div>
                          <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-medium select-none">
                            NIBSS Live
                          </span>
                        </div>

                        <div className="p-3 rounded-lg bg-[#111827] border border-white/[0.08] text-xs space-y-2 text-slate-300">
                          <p className="leading-relaxed">
                            To ensure your transfer resolves with full beneficiary verification in <strong className="text-white">OPay, PalmPay, Kuda, or your bank app</strong>, Squad issues a NIBSS-registered GTBank account:
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 font-mono-code text-[11px]">
                            <div className="p-2.5 rounded-lg bg-[#0B0F19] border border-white/[0.06]">
                              <span className="text-slate-400 block text-[10px] font-sans">Bank to select:</span>
                              <strong className="text-blue-300">Guaranty Trust Bank (GTBank)</strong>
                            </div>
                            <div className="p-2.5 rounded-lg bg-[#0B0F19] border border-white/[0.06]">
                              <span className="text-slate-400 block text-[10px] font-sans">Name displayed on OPay:</span>
                              <strong className="text-emerald-300 truncate block">Fav Lis Noble Tech Company</strong>
                            </div>
                          </div>
                        </div>

                        {checkoutUrl && (
                          <a
                            href={checkoutUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => setPaymentStatus("verifying")}
                            className="btn-primary-emerald w-full h-11 px-4 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer text-center tabular-nums"
                          >
                            <ExternalLink className="w-4 h-4" />
                            <span>Generate Verified GTBank Account via Squad (₦{totalAmountNaira.toLocaleString()})</span>
                          </a>
                        )}

                        {accountDetails && accountDetails !== "Contact school admin for tuition verification" && (
                          <div className="p-3 rounded-lg bg-[#111827] border border-white/[0.08] text-xs text-slate-300 space-y-1">
                            <span className="text-[11px] font-semibold text-blue-300 block">
                              School Account Details:
                            </span>
                            <div className="font-semibold text-white text-xs sm:text-sm">
                              {accountDetails}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              Account Name: <strong className="text-slate-200">{schoolName}</strong>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Direct Action Inside Card */}
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
                      <div className="text-xs text-slate-400 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-blue-400" />
                        <span>Reference: <span className="font-mono-code text-slate-200">{virtualAccount?.transaction_ref || transactionRef || "Generating..."}</span></span>
                      </div>
                      <button
                        type="button"
                        onClick={handleConfirmVaTransfer}
                        disabled={isConfirmingVa}
                        className="btn-primary-emerald w-full sm:w-auto h-11 px-5 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        {isConfirmingVa ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Confirming with Squad...</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-4 h-4" />
                            <span>I Have Sent The Money (Confirm Transfer)</span>
                          </>
                        )}
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              /* TAB 2: SQUAD CARD / WEB CHECKOUT */
              <div className="p-5 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400">
                    <CreditCard className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-heading text-sm font-semibold text-white">Online Card / Web Checkout</h4>
                    <p className="text-xs text-slate-400">
                      Pay instantly with Nigerian Mastercard, Visa, or Verve cards via Squad Co secure checkout.
                    </p>
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#0B0F19] border border-white/[0.08] text-xs text-slate-300">
                  Click <strong className="text-white">Subscribe via Squad</strong> below to open the secure payment portal.
                </div>
              </div>
            )}
          </div>

          {errorMessage && (
            <div className="p-3.5 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-200 text-xs flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {networkNotice && (
            <div className="p-3.5 bg-[#0B0F19] border border-blue-500/30 rounded-xl text-blue-200 text-xs flex items-center gap-2">
              <WifiOff className="w-4 h-4 text-blue-400 shrink-0" />
              <span>{networkNotice}</span>
            </div>
          )}
        </div>

        {/* Action & Checkout Footer */}
        <div className="bg-[#111827] p-4 sm:p-5 border-t border-white/[0.08] flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 sm:gap-4 w-full">
          <div className="flex items-center justify-center md:justify-start gap-2 text-xs text-slate-300 text-center md:text-left min-w-0">
            {paymentStatus === "verifying" ? (
              <span className="inline-flex items-center gap-2 text-blue-300 animate-pulse font-medium text-xs sm:text-sm">
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>Listening for verified Squad payment...</span>
              </span>
            ) : paymentStatus === "paid" ? (
              <div className="inline-flex items-center gap-2 text-emerald-400 font-semibold text-xs sm:text-sm">
                <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-400 shrink-0" />
                <span>Payment Verified.</span>
                <span className="ml-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-xs border border-emerald-500/30 tabular-nums">
                  Unlocking in {countdown}s
                </span>
              </div>
            ) : (
              <span className="flex items-center gap-1.5 text-slate-400 font-medium text-xs">
                <Lock className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                <span>Processed securely via Squad Co (GTBank)</span>
              </span>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full md:w-auto">
            {paymentStatus !== "paid" ? (
              <>
                {paymentStatus === "verifying" && (
                  <button
                    type="button"
                    onClick={handleManualVerify}
                    disabled={isVerifyingManual}
                    className="btn-secondary-outline w-full sm:w-auto h-11 px-4 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
                    title="Directly verify payment status with payment gateway"
                  >
                    {isVerifyingManual ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400 shrink-0" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                    )}
                    <span className="truncate">{isVerifyingManual ? "Checking..." : "Verify Payment Status"}</span>
                  </button>
                )}

                {isSandboxAvailable && (
                  <button
                    type="button"
                    onClick={() => {
                      const ref = `SANDBOX_TEST_${Date.now()}`;
                      markPaymentCompleted(
                        metadata.schoolId,
                        metadata.className,
                        metadata.term,
                        ref,
                        true
                      );
                      onClose();
                      if (onPaymentSuccess) {
                        onPaymentSuccess(ref);
                      } else {
                        safeDispatchEvent("navigate_to_tab", { tab: "matrix" });
                      }
                    }}
                    className="btn-secondary-outline w-full sm:w-auto h-11 px-4 rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    title="Sandbox Mode Active: Click to unlock workspace immediately for testing."
                  >
                    <FlaskConical className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                    <span className="truncate">Sandbox Test (Free Access)</span>
                  </button>
                )}

                <div className="w-full sm:w-auto flex flex-col items-stretch sm:items-center gap-1.5 max-w-full">
                  {paymentMethod === "virtual_account" ? (
                    <>
                      <button
                        type="button"
                        onClick={handleConfirmVaTransfer}
                        disabled={isConfirmingVa}
                        className="btn-primary-emerald w-full sm:w-auto max-w-full h-11 px-5 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer text-center tabular-nums"
                      >
                        {isConfirmingVa ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                            <span className="truncate">Confirming Transfer...</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span className="text-center break-words">
                              I Have Sent The Money (Confirm ₦{totalAmountNaira.toLocaleString()})
                            </span>
                            <ArrowRight className="w-4 h-4 shrink-0" />
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaymentMethod("card")}
                        className="text-xs text-blue-400 hover:text-blue-300 underline font-medium transition-colors text-center cursor-pointer"
                      >
                        Prefer to pay with Debit Card? Switch to Card Checkout
                      </button>
                    </>
                  ) : (
                    <>
                      {checkoutUrl ? (
                        <a
                          href={checkoutUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setPaymentStatus("verifying")}
                          className="btn-primary-blue w-full sm:w-auto max-w-full h-11 px-5 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer text-center tabular-nums"
                        >
                          <CreditCard className="w-4 h-4 shrink-0" />
                          <span className="text-center break-words">
                            {paymentStatus === "verifying"
                              ? "Re-open Squad Gateway"
                              : `Subscribe via Squad (₦${totalAmountNaira.toLocaleString()})`}
                          </span>
                          <ArrowRight className="w-4 h-4 shrink-0" />
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={handleSubscribeToContinue}
                          disabled={isInitiatingPayment}
                          className="btn-primary-blue w-full sm:w-auto max-w-full h-11 px-5 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer text-center tabular-nums"
                        >
                          {isInitiatingPayment ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                              <span className="truncate">Connecting to Squad...</span>
                            </>
                          ) : (
                            <>
                              <CreditCard className="w-4 h-4 shrink-0" />
                              <span className="text-center break-words">
                                {paymentStatus === "verifying"
                                  ? "Re-open Gateway"
                                  : `Subscribe to Continue (₦${totalAmountNaira.toLocaleString()})`}
                              </span>
                              <ArrowRight className="w-4 h-4 shrink-0" />
                            </>
                          )}
                        </button>
                      )}

                      {checkoutUrl && (paymentStatus as string) !== "paid" && (
                        <a
                          href={checkoutUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-blue-400 hover:text-blue-300 underline font-medium flex items-center justify-center gap-1 transition-colors text-center max-w-full break-words px-1 tabular-nums"
                          title="Direct link to payment gateway"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span className="break-all sm:break-normal">Direct Gateway Link: Pay ₦{totalAmountNaira.toLocaleString()}</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => setPaymentMethod("virtual_account")}
                        className="text-xs text-emerald-400 hover:text-emerald-300 underline font-medium transition-colors text-center cursor-pointer"
                      >
                        Prefer Bank Transfer? Switch to Squad Virtual Account
                      </button>
                    </>
                  )}
                </div>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (onPaymentSuccess) onPaymentSuccess(transactionRef);
                  onClose();
                }}
                className="btn-primary-emerald w-full sm:w-auto h-11 px-6 rounded-xl text-sm flex items-center justify-center gap-2 cursor-pointer tabular-nums"
              >
                <span>Continue Now ({countdown}s)</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};
