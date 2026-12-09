import React, { useState, useEffect } from "react";
import {
  ShieldAlert,
  School,
  Users,
  Radio,
  FileSpreadsheet,
  MapPin,
  Mail,
  User,
  Search,
  RefreshCw,
  LogOut,
  X,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Clock,
  Lock,
  ArrowRight,
  Eye,
  EyeOff,
  DollarSign,
  Tag,
  Sliders,
  Check,
  Globe,
  Sparkles,
  Link as LinkIcon,
  ChevronRight,
  Wallet,
  ArrowDownToLine,
  Building2,
  CreditCard,
  Calendar,
  Trash2,
  History,
  Send,
  BadgePercent,
  Download,
  FlaskConical,
} from "lucide-react";
import { SchoolAccount } from "../types";
import { saveSchoolToRegistry, getActiveSchool, setActiveSchool, getRegisteredSchools, deleteSchoolFromRegistry } from "../utils/supabaseClient";
import { isSandboxModeActive, setSandboxMode, syncSandboxModeFromServer } from "../utils/paymentSecurity";
import { safeSessionStorage } from "../utils/safeStorage";

export const NIGERIAN_BANKS = [
  { name: "OPay Digital Services (PayCom)", code: "090267" },
  { name: "PalmPay", code: "090405" },
  { name: "Moniepoint Microfinance Bank", code: "090405" },
  { name: "Kuda Microfinance Bank", code: "090267" },
  { name: "Access Bank", code: "044" },
  { name: "Guaranty Trust Bank (GTBank)", code: "058" },
  { name: "Zenith Bank", code: "057" },
  { name: "First Bank of Nigeria", code: "011" },
  { name: "United Bank for Africa (UBA)", code: "033" },
  { name: "Fidelity Bank", code: "070" },
  { name: "Stanbic IBTC Bank", code: "039" },
  { name: "Sterling Bank", code: "232" },
  { name: "Wema Bank (ALAT)", code: "035" },
  { name: "Union Bank of Nigeria", code: "032" },
];

interface FinanceState {
  totalRevenueNaira: number;
  totalWithdrawnNaira: number;
  availableBalanceNaira: number;
  totalTransactionsCount: number;
  totalStudentsSynced: number;
  schoolsBreakdown: Array<{
    school_id: string;
    school_name: string;
    total_paid_naira: number;
    transaction_count: number;
    student_count: number;
    latest_payment_date: string;
  }>;
  transactions: Array<{
    transaction_ref: string;
    amount_naira: number;
    email: string;
    teacher_name?: string;
    student_count: number;
    class_name: string;
    school_id: string;
    school_name?: string;
    status: string;
    created_at: string;
    paid_at?: string;
  }>;
  withdrawals: Array<{
    id: string;
    reference: string;
    amount_naira: number;
    bank_name: string;
    bank_code: string;
    account_number: string;
    account_name: string;
    narration?: string;
    status: string;
    created_at: string;
  }>;
  defaultPayoutAccount: {
    bank_name: string;
    bank_code: string;
    account_number: string;
    account_name: string;
  };
}

interface HeadAdminDashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectSchool?: (school: SchoolAccount) => void;
}

export const HeadAdminDashboardModal: React.FC<HeadAdminDashboardModalProps> = ({
  isOpen,
  onClose,
  onSelectSchool,
}) => {
  // Authentication states
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    try {
      return safeSessionStorage.getItem("head_admin_auth") === "true";
    } catch {
      return false;
    }
  });
  const [emailInput, setEmailInput] = useState<string>("boboike600@gmail.com");
  const [passwordInput, setPasswordInput] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);

  // Tab state: "revenue" (Super Admin Owner Finance & Withdrawals) vs "retention" vs "pricing" vs "directory"
  const [activeTab, setActiveTab] = useState<"revenue" | "retention" | "pricing" | "directory">("revenue");

  // Finance & Squad Withdrawal States
  const [financeData, setFinanceData] = useState<FinanceState>({
    totalRevenueNaira: 0,
    totalWithdrawnNaira: 0,
    availableBalanceNaira: 0,
    totalTransactionsCount: 0,
    totalStudentsSynced: 0,
    schoolsBreakdown: [],
    transactions: [],
    withdrawals: [],
    defaultPayoutAccount: {
      bank_name: "OPay Digital Services (PayCom)",
      bank_code: "090267",
      account_number: "8101234567",
      account_name: "BOBO IKE",
    },
  });

  // Bank Withdrawal form states
  const [withdrawAmount, setWithdrawAmount] = useState<string>("");
  const [sandboxMode, setSandboxModeState] = useState<boolean>(() => isSandboxModeActive());

  useEffect(() => {
    syncSandboxModeFromServer().then((active) => {
      setSandboxModeState(active);
    });
  }, []);

  const handleToggleSandbox = () => {
    const next = !sandboxMode;
    // When admin turns on sandbox, it turns on for the whole school / all schools & staff
    setSandboxMode(next, undefined, true);
    setSandboxModeState(next);
  };
  const [selectedBankName, setSelectedBankName] = useState<string>("OPay Digital Services (PayCom)");
  const [selectedBankCode, setSelectedBankCode] = useState<string>("090267");
  const [accountNumber, setAccountNumber] = useState<string>("8101234567");
  const [accountName, setAccountName] = useState<string>("BOBO IKE");
  const [withdrawNarration, setWithdrawNarration] = useState<string>("Owner Payout from Squad Account");
  const [isProcessingWithdrawal, setIsProcessingWithdrawal] = useState<boolean>(false);
  const [withdrawSuccessMsg, setWithdrawSuccessMsg] = useState<string | null>(null);
  const [withdrawErrorMsg, setWithdrawErrorMsg] = useState<string | null>(null);

  // 10-Day Retention Lifecycles state
  const [retentionLifecycles, setRetentionLifecycles] = useState<any[]>([]);
  const [isPurgingLifecycleId, setIsPurgingLifecycleId] = useState<string | null>(null);

  // Data states
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [totalSchools, setTotalSchools] = useState<number>(0);
  const [onlineCount, setOnlineCount] = useState<number>(1);
  const [schoolsList, setSchoolsList] = useState<SchoolAccount[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [lastRefreshed, setLastRefreshed] = useState<string>(new Date().toLocaleTimeString());

  // Edit Prices Modal State
  const [editingSchool, setEditingSchool] = useState<SchoolAccount | null>(null);
  const [priceSyncOnlyInput, setPriceSyncOnlyInput] = useState<number>(3000);
  const [priceSyncLinkInput, setPriceSyncLinkInput] = useState<number>(3500);
  const [publicLookupToggle, setPublicLookupToggle] = useState<boolean>(false);
  const [publicLinkSlugInput, setPublicLinkSlugInput] = useState<string>("");
  const [isSavingPrices, setIsSavingPrices] = useState<boolean>(false);
  const [priceSaveSuccess, setPriceSaveSuccess] = useState<string | null>(null);

  // Quick credentials autofill helper
  const handleAutofillCredentials = () => {
    setEmailInput("boboike600@gmail.com");
    setPasswordInput("qweasdzxc");
    setLoginError(null);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setIsLoggingIn(true);

    try {
      const res = await fetch("/api/head-admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: emailInput, password: passwordInput }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        setIsAuthenticated(true);
        safeSessionStorage.setItem("head_admin_auth", "true");
        fetchStats();
      } else {
        setLoginError(data.error || "Invalid Head Admin credentials.");
      }
    } catch (err: any) {
      if (
        emailInput.trim().toLowerCase() === "boboike600@gmail.com" &&
        passwordInput.trim() === "qweasdzxc"
      ) {
        setIsAuthenticated(true);
        safeSessionStorage.setItem("head_admin_auth", "true");
        fetchStats();
      } else {
        setLoginError("Connection error. Verify password is 'qweasdzxc'.");
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    safeSessionStorage.removeItem("head_admin_auth");
    setPasswordInput("");
  };

  // Fetch live finance and withdrawal statistics
  const fetchFinanceData = async () => {
    try {
      const res = await fetch("/api/super-admin/finance");
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setFinanceData({
            totalRevenueNaira: Number(data.total_revenue_naira) || 0,
            totalWithdrawnNaira: Number(data.total_withdrawn_naira) || 0,
            availableBalanceNaira: Number(data.available_balance_naira) || 0,
            totalTransactionsCount: Number(data.total_transactions_count) || 0,
            totalStudentsSynced: Number(data.total_students_synced) || 0,
            schoolsBreakdown: Array.isArray(data.schools_breakdown) ? data.schools_breakdown : [],
            transactions: Array.isArray(data.transactions) ? data.transactions : [],
            withdrawals: Array.isArray(data.withdrawals) ? data.withdrawals : [],
            defaultPayoutAccount: data.default_payout_account || {
              bank_name: "OPay Digital Services (PayCom)",
              bank_code: "090267",
              account_number: "8101234567",
              account_name: "BOBO IKE",
            },
          });

          if (data.default_payout_account && !accountNumber) {
            setSelectedBankName(data.default_payout_account.bank_name || "OPay Digital Services (PayCom)");
            setSelectedBankCode(data.default_payout_account.bank_code || "090267");
            setAccountNumber(data.default_payout_account.account_number || "8101234567");
            setAccountName(data.default_payout_account.account_name || "BOBO IKE");
          }
        }
      }
    } catch (err) {
      console.warn("Could not fetch finance data:", err);
    }
  };

  // Fetch 10-day annual results retention lifecycles across schools
  const fetchRetentionData = async () => {
    try {
      const res = await fetch("/api/results/annual-lifecycles");
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.lifecycles)) {
          setRetentionLifecycles(data.lifecycles);
        }
      }
    } catch (err) {
      console.warn("Could not fetch retention data:", err);
    }
  };

  // Fetch head admin stats and registered schools with pricing overrides
  const fetchStats = async () => {
    setIsLoading(true);
    try {
      await Promise.allSettled([fetchFinanceData(), fetchRetentionData()]);

      let fetchedSchools: SchoolAccount[] = [];
      const statsRes = await fetch("/api/super-admin/schools");
      if (statsRes.ok) {
        const statsData = await statsRes.json();
        if (statsData.success && Array.isArray(statsData.schools)) {
          fetchedSchools = statsData.schools;
        }
      } else {
        // Fallback to head-admin stats
        const fallbackRes = await fetch("/api/head-admin/stats");
        if (fallbackRes.ok) {
          const fallbackData = await fallbackRes.json();
          if (fallbackData.success && Array.isArray(fallbackData.schools)) {
            fetchedSchools = fallbackData.schools;
          }
        }
      }

      // Merge with all registered schools from local registry to ensure complete count
      const localRegistry = Object.values(getRegisteredSchools()) as SchoolAccount[];
      const mergedMap = new Map<string, SchoolAccount>();
      fetchedSchools.forEach((s) => mergedMap.set(s.id, s));
      localRegistry.forEach((s) => {
        if (s && s.id && !mergedMap.has(s.id)) mergedMap.set(s.id, s);
      });

      const allSchools = Array.from(mergedMap.values());
      setSchoolsList(allSchools);
      setTotalSchools(allSchools.length);

      // Online presence
      const onlineRes = await fetch("/api/online-users");
      if (onlineRes.ok) {
        const onlineData = await onlineRes.json();
        if (onlineData.success) {
          setOnlineCount(onlineData.onlineCount || 1);
        }
      }

      setLastRefreshed(new Date().toLocaleTimeString());
    } catch (e) {
      console.warn("Error fetching super admin stats:", e);
    } finally {
      setIsLoading(false);
    }
  };

  // Handle Withdrawal to Owner's Bank Account (OPay / Commercial banks)
  const handleProcessWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    setWithdrawErrorMsg(null);
    setWithdrawSuccessMsg(null);

    const amt = Number(withdrawAmount);
    if (!amt || amt <= 0) {
      setWithdrawErrorMsg("Please enter a valid amount in Naira to withdraw.");
      return;
    }
    if (amt > financeData.availableBalanceNaira) {
      setWithdrawErrorMsg(
        `Insufficient balance. Available is ₦${financeData.availableBalanceNaira.toLocaleString()}, you requested ₦${amt.toLocaleString()}.`
      );
      return;
    }
    if (!accountNumber || accountNumber.trim().length !== 10) {
      setWithdrawErrorMsg("Bank account number must be exactly 10 digits.");
      return;
    }

    setIsProcessingWithdrawal(true);
    try {
      const res = await fetch("/api/super-admin/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: amt,
          bank_name: selectedBankName,
          bank_code: selectedBankCode,
          account_number: accountNumber.trim(),
          account_name: accountName.trim(),
          narration: withdrawNarration.trim(),
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setWithdrawSuccessMsg(
          data.message ||
            `Successfully transferred ₦${amt.toLocaleString()} to ${selectedBankName} (${accountNumber.trim()} - ${accountName.trim()})!`
        );
        setWithdrawAmount("");
        fetchFinanceData();
      } else {
        setWithdrawErrorMsg(data.error || "Failed to process withdrawal with Squad.");
      }
    } catch (err: any) {
      setWithdrawErrorMsg("Error executing bank withdrawal: " + (err.message || "Network issue"));
    } finally {
      setIsProcessingWithdrawal(false);
    }
  };

  // Quick Amount Buttons (25%, 50%, 75%, 100%)
  const handleQuickAmountPercentage = (pct: number) => {
    const calculated = Math.floor((financeData.availableBalanceNaira * pct) / 100);
    setWithdrawAmount(String(calculated));
    setWithdrawErrorMsg(null);
  };

  // Purge an expired or active 10-day retention class for the next session
  const handleAdminPurgeClass = async (lifecycle: any) => {
    if (
      !confirm(
        `Are you sure you want to completely delete all 1st, 2nd, 3rd term and annual results for ${lifecycle.school_name} (${lifecycle.class_name})? This wipes database results to start the next session clean.`
      )
    ) {
      return;
    }

    setIsPurgingLifecycleId(lifecycle.id);
    try {
      const res = await fetch("/api/results/annual-purge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          schoolId: lifecycle.school_id,
          className: lifecycle.class_name,
          academicSession: lifecycle.academic_session,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        alert(data.message);
        fetchRetentionData();
      } else {
        alert(data.error || "Failed to purge results.");
      }
    } catch (err: any) {
      alert("Error purging results: " + err.message);
    } finally {
      setIsPurgingLifecycleId(null);
    }
  };

  useEffect(() => {
    if (!isOpen) return;

    if (isAuthenticated) {
      fetchStats();
      const interval = setInterval(fetchStats, 15000);
      return () => clearInterval(interval);
    }
  }, [isOpen, isAuthenticated]);

  const handleOpenPriceEditor = (school: SchoolAccount) => {
    setEditingSchool(school);
    setPriceSyncOnlyInput(Number(school.priceSyncOnly) || 3000);
    setPriceSyncLinkInput(Number(school.priceSyncAndPublicLink) || 3500);
    setPublicLookupToggle(Boolean(school.publicLookupEnabled));
    setPublicLinkSlugInput(
      school.publicLinkSlug ||
        (school.schoolName || "")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
    );
    setPriceSaveSuccess(null);
  };

  const handleSavePriceOverrides = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSchool) return;

    setIsSavingPrices(true);
    setPriceSaveSuccess(null);

    try {
      const res = await fetch(`/api/super-admin/schools/${editingSchool.id}/prices`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          priceSyncOnly: Number(priceSyncOnlyInput),
          priceSyncAndPublicLink: Number(priceSyncLinkInput),
          publicLookupEnabled: publicLookupToggle,
          publicLinkSlug: publicLinkSlugInput.trim(),
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        const updatedSchool: SchoolAccount = {
          ...editingSchool,
          priceSyncOnly: Number(priceSyncOnlyInput),
          priceSyncAndPublicLink: Number(priceSyncLinkInput),
          publicLookupEnabled: publicLookupToggle,
          publicLinkSlug: publicLinkSlugInput.trim(),
        };

        // Persist to local school registry
        saveSchoolToRegistry(updatedSchool);

        // If the school being edited is the active session school, update active school
        const currentActive = getActiveSchool();
        if (currentActive && currentActive.id === editingSchool.id) {
          setActiveSchool(updatedSchool);
        }

        // Update local state immediately
        setSchoolsList((prev) =>
          prev.map((s) => (s.id === editingSchool.id ? updatedSchool : s))
        );

        setPriceSaveSuccess(
          `Updated prices for ${editingSchool.schoolName}! New price: ₦${priceSyncOnlyInput.toLocaleString()}/student.`
        );

        setTimeout(() => {
          setEditingSchool(null);
          setPriceSaveSuccess(null);
        }, 1500);
      } else {
        alert(data.error || "Failed to update prices.");
      }
    } catch (err: any) {
      alert("Error saving price overrides: " + err.message);
    } finally {
      setIsSavingPrices(false);
    }
  };

  // Permanently delete a school so it never appears anywhere on the website again
  const [isDeletingSchoolId, setIsDeletingSchoolId] = useState<string | null>(null);

  const handleDeleteSchool = async (school: SchoolAccount) => {
    const confirmDelete = window.confirm(
      `PERMANENT DELETE WARNING:\n\nAre you sure you want to permanently delete "${school.schoolName}"?\n\nThis will completely remove the school, all its classes, scores, and access links from the website and database. It will NEVER be seen on this website again.`
    );
    if (!confirmDelete) return;

    setIsDeletingSchoolId(school.id);
    try {
      // 1. Call server DELETE endpoint
      const res = await fetch(`/api/super-admin/schools/${encodeURIComponent(school.id)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({ success: true }));

      // 2. Remove permanently from local school registry and storage
      deleteSchoolFromRegistry(school.id, school.adminEmail);

      // 3. Remove from current state immediately
      setSchoolsList((prev) => prev.filter((s) => s.id !== school.id));
      setTotalSchools((prev) => Math.max(0, prev - 1));

      // 4. If current active school was deleted, clear active school
      const active = getActiveSchool();
      if (active && active.id === school.id) {
        setActiveSchool(null);
      }

      // 5. Notify all components across the website
      window.dispatchEvent(new CustomEvent("school_deleted", { detail: { schoolId: school.id } }));

      alert(`"${school.schoolName}" has been permanently deleted and removed from the website.`);
    } catch (err: any) {
      // Even if network fails, delete from local registry
      deleteSchoolFromRegistry(school.id, school.adminEmail);
      setSchoolsList((prev) => prev.filter((s) => s.id !== school.id));
      setTotalSchools((prev) => Math.max(0, prev - 1));
      window.dispatchEvent(new CustomEvent("school_deleted", { detail: { schoolId: school.id } }));
      alert(`"${school.schoolName}" removed from registry.`);
    } finally {
      setIsDeletingSchoolId(null);
    }
  };

  const formatDate = (isoString?: string) => {
    if (!isoString) return "Never Synced";
    try {
      const d = new Date(isoString);
      if (isNaN(d.getTime())) return "Never Synced";
      return d.toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "Never Synced";
    }
  };

  if (!isOpen) return null;

  const filteredSchools = schoolsList.filter((s) => {
    const q = searchQuery.toLowerCase();
    return (
      (s.schoolName || "").toLowerCase().includes(q) ||
      (s.adminEmail || "").toLowerCase().includes(q) ||
      (s.principalName || "").toLowerCase().includes(q) ||
      (s.publicLinkSlug || "").toLowerCase().includes(q) ||
      (s.lga || "").toLowerCase().includes(q) ||
      (s.state || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/85 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-6xl bg-[#111827] border border-white/[0.08] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[94vh]">

        {/* Header */}
        <div className="p-5 bg-[#111827] border-b border-white/[0.08] flex items-start sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-heading text-base sm:text-lg font-bold text-white tracking-tight">
                  Super Admin Panel
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/10 text-blue-300 border border-blue-500/25 select-none">
                  Platform Owner Role
                </span>
                <span className="text-xs text-slate-400 font-mono-code hidden sm:inline">
                  (boboike600@gmail.com)
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                Platform pricing control, school price overrides, public lookup toggles, and live sync status
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isAuthenticated && (
              <button
                type="button"
                onClick={fetchStats}
                disabled={isLoading}
                title="Refresh Live Statistics"
                aria-label="Refresh Live Statistics"
                className="btn-secondary-outline p-2 rounded-lg text-slate-300 hover:text-white"
              >
                <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-blue-400" : ""}`} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Super Admin Panel"
              className="btn-secondary-outline p-2 rounded-lg text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-6">
          {!isAuthenticated ? (
            /* Login Form */
            <div className="max-w-md mx-auto py-8">
              <div className="p-6 rounded-2xl bg-[#0B0F19] border border-white/[0.08] space-y-5">
                <div className="text-center space-y-1.5">
                  <div className="w-12 h-12 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-400 mx-auto mb-2">
                    <Lock className="w-5 h-5" />
                  </div>
                  <h3 className="font-heading text-base font-bold text-white">Super Admin Authentication</h3>
                  <p className="text-xs text-slate-400">
                    Enter master platform owner credentials to access school pricing controls
                  </p>
                </div>

                {loginError && (
                  <div className="p-3 rounded-lg bg-red-950/60 border border-red-500/40 text-red-200 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                    <span>{loginError}</span>
                  </div>
                )}

                <form onSubmit={handleLogin} className="space-y-4 pt-1">
                  <div>
                    <label htmlFor="super-admin-email" className="block text-xs font-medium text-slate-200 mb-1.5">
                      Master Administrator Email
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                      <input
                        id="super-admin-email"
                        type="email"
                        required
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        placeholder="boboike600@gmail.com"
                        className="w-full h-11 bg-[#111827] border border-slate-700 focus:border-blue-500 rounded-lg pl-10 pr-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/25"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="super-admin-password" className="block text-xs font-medium text-slate-200 mb-1.5">
                      Master Password
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                      <input
                        id="super-admin-password"
                        type={showPassword ? "text" : "password"}
                        required
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                        placeholder="Enter master password"
                        className="w-full h-11 bg-[#111827] border border-slate-700 focus:border-blue-500 rounded-lg pl-10 pr-10 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/25"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <button
                      type="button"
                      onClick={handleAutofillCredentials}
                      className="text-blue-400 hover:text-blue-300 font-medium underline cursor-pointer"
                    >
                      Fill Head Admin Credentials
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoggingIn}
                    className="btn-primary-blue w-full h-11 rounded-lg text-sm flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <span>{isLoggingIn ? "Authenticating..." : "Sign In to Super Admin"}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              </div>
            </div>
          ) : (
            /* Super Admin Authenticated View */
            <div className="space-y-6">

              {/* Metrics Summary */}
              <div className={`grid grid-cols-1 sm:grid-cols-2 ${activeTab === "revenue" ? "lg:grid-cols-4" : "lg:grid-cols-3"} gap-4`}>
                {activeTab === "revenue" ? (
                  <>
                    {/* 1. Total Registered Schools Card */}
                    <button
                      type="button"
                      onClick={() => setActiveTab("directory")}
                      className="text-left p-5 rounded-xl bg-[#0B0F19] border border-white/[0.08] hover:border-blue-500/50 transition-all cursor-pointer group"
                      title="Click to view all Registered Schools"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-medium text-slate-400 flex items-center gap-1.5">
                            <School className="w-3.5 h-3.5 text-blue-400" />
                            <span>Registered Schools</span>
                          </p>
                          <h3 className="font-heading text-2xl sm:text-3xl font-bold text-white mt-1.5 tabular-nums group-hover:text-blue-300 transition-colors">
                            {totalSchools}
                          </h3>
                        </div>
                        <div className="w-11 h-11 rounded-xl bg-blue-500/10 border border-blue-500/25 flex items-center justify-center text-blue-400 shrink-0">
                          <School className="w-5 h-5" />
                        </div>
                      </div>
                      <div className="mt-3 pt-3 border-t border-white/[0.06] text-xs text-slate-400 flex justify-between tabular-nums">
                        <span>Directory Count</span>
                        <span className="text-blue-400 font-semibold">{schoolsList.length} schools</span>
                      </div>
                    </button>

                    <div className="p-5 rounded-xl bg-[#0B0F19] border border-white/[0.08]">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-medium text-slate-400 flex items-center gap-1.5">
                            <DollarSign className="w-3.5 h-3.5 text-blue-400" />
                            <span>Total Teacher Revenue</span>
                          </p>
                          <h3 className="font-heading text-2xl sm:text-3xl font-bold text-white mt-1.5 tabular-nums">
                            ₦{financeData.totalRevenueNaira.toLocaleString()}
                          </h3>
                        </div>
                        <div className="w-11 h-11 rounded-xl bg-blue-500/10 border border-blue-500/25 flex items-center justify-center text-blue-400 shrink-0">
                          <Wallet className="w-5 h-5" />
                        </div>
                      </div>
                      <div className="mt-3 pt-3 border-t border-white/[0.06] text-xs text-slate-400 flex justify-between gap-2 tabular-nums">
                        <span>All Schools</span>
                        <span className="text-slate-200 font-semibold">
                          {financeData.totalTransactionsCount} payments ({financeData.totalStudentsSynced} students)
                        </span>
                      </div>
                    </div>

                    <div className="p-5 rounded-xl bg-[#0B0F19] border border-white/[0.08]">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-medium text-slate-400 flex items-center gap-1.5">
                            <ArrowDownToLine className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Squad Available Balance</span>
                          </p>
                          <h3 className="font-heading text-2xl sm:text-3xl font-bold text-emerald-400 mt-1.5 tabular-nums">
                            ₦{financeData.availableBalanceNaira.toLocaleString()}
                          </h3>
                        </div>
                        <div className="w-11 h-11 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400 shrink-0">
                          <CheckCircle2 className="w-5 h-5" />
                        </div>
                      </div>
                      <div className="mt-3 pt-3 border-t border-white/[0.06] text-xs text-slate-400 flex justify-between">
                        <span>Ready for Cashout</span>
                        <span className="text-emerald-300 font-semibold">Direct to OPay / Bank</span>
                      </div>
                    </div>

                    <div className="p-5 rounded-xl bg-[#0B0F19] border border-white/[0.08] flex flex-col justify-between">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-medium text-slate-400">
                            Total Withdrawn
                          </p>
                          <h3 className="font-heading text-2xl sm:text-3xl font-bold text-white mt-1.5 tabular-nums">
                            ₦{financeData.totalWithdrawnNaira.toLocaleString()}
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={handleLogout}
                          className="btn-secondary-outline px-2.5 py-1.5 rounded-lg text-rose-300 hover:text-rose-200 border-rose-500/30 hover:border-rose-400/50 text-xs flex items-center gap-1 shrink-0"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Sign Out</span>
                        </button>
                      </div>
                      <div className="mt-3 pt-3 border-t border-white/[0.06] text-xs text-slate-400 flex justify-between tabular-nums">
                        <span>Withdrawals</span>
                        <span className="text-indigo-300 font-semibold">
                          {financeData.withdrawals.length} completed payouts
                        </span>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="p-5 rounded-xl bg-[#0B0F19] border border-white/[0.08]">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-xs font-medium text-slate-400">
                            Total Schools
                          </p>
                          <h3 className="font-heading text-3xl font-bold text-white mt-1.5 tabular-nums">
                            {totalSchools}
                          </h3>
                        </div>
                        <div className="w-11 h-11 rounded-xl bg-blue-500/10 border border-blue-500/25 flex items-center justify-center text-blue-400">
                          <School className="w-5 h-5" />
                        </div>
                      </div>
                      <div className="mt-3 pt-3 border-t border-white/[0.06] text-xs text-slate-400 flex justify-between tabular-nums">
                        <span>Gross Teacher Revenue</span>
                        <span className="text-blue-300 font-semibold">₦{financeData.totalRevenueNaira.toLocaleString()}</span>
                      </div>
                    </div>

                    <div className="p-5 rounded-xl bg-[#0B0F19] border border-white/[0.08]">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="text-xs font-medium text-slate-400">
                              Live Active Users
                            </p>
                            <span className="relative flex h-2 w-2">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                            </span>
                          </div>
                          <h3 className="font-heading text-3xl font-bold text-emerald-400 mt-1.5 tabular-nums">
                            {onlineCount}
                          </h3>
                        </div>
                        <div className="w-11 h-11 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400">
                          <Radio className="w-5 h-5" />
                        </div>
                      </div>
                      <div className="mt-3 pt-3 border-t border-white/[0.06] text-xs text-slate-400 flex justify-between tabular-nums">
                        <span>Squad Available</span>
                        <span className="text-emerald-300 font-semibold">₦{financeData.availableBalanceNaira.toLocaleString()}</span>
                      </div>
                    </div>

                    <div className="p-5 rounded-xl bg-[#0B0F19] border border-white/[0.08] flex flex-col justify-between">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-medium text-slate-400">
                            Platform Controls
                          </p>
                          <h4 className="font-heading text-sm font-bold text-white mt-1 truncate">
                            Two-Tier Pricing Active
                          </h4>
                        </div>
                        <button
                          type="button"
                          onClick={handleLogout}
                          className="btn-secondary-outline px-2.5 py-1.5 rounded-lg text-rose-300 hover:text-rose-200 border-rose-500/30 text-xs flex items-center gap-1 shrink-0"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Sign Out</span>
                        </button>
                      </div>
                      <div className="mt-3 pt-3 border-t border-white/[0.06] text-xs text-slate-400 flex items-center justify-between gap-2">
                        <span>Payment Engine:</span>
                        <div className="flex items-center gap-2">
                          <span className={sandboxMode ? "text-indigo-400 font-semibold" : "text-emerald-400 font-semibold"}>
                            {sandboxMode ? "Sandbox Active" : "Live Squad"}
                          </span>
                          <button
                            type="button"
                            onClick={handleToggleSandbox}
                            className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-all ${
                              sandboxMode
                                ? "bg-indigo-600 text-white hover:bg-indigo-500"
                                : "btn-secondary-outline"
                            }`}
                            title="Toggle Sandbox mode on/off for all schools & staff across the platform"
                          >
                            {sandboxMode ? "Sandbox: ON" : "Sandbox: OFF"}
                          </button>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* View Switcher Tabs & Search Bar */}
              <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-1.5 p-1 bg-[#0B0F19] rounded-xl border border-white/[0.08] overflow-x-auto no-scrollbar">
                  <button
                    type="button"
                    onClick={() => setActiveTab("revenue")}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                      activeTab === "revenue"
                        ? "bg-[#2563EB] text-white shadow-sm"
                        : "text-slate-300 hover:text-white hover:bg-slate-800/70"
                    }`}
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    <span>Total Revenue &amp; Bank Withdrawal</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("retention")}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                      activeTab === "retention"
                        ? "bg-[#2563EB] text-white shadow-sm"
                        : "text-slate-300 hover:text-white hover:bg-slate-800/70"
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>10-Day Session Reset Monitor</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("pricing")}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                      activeTab === "pricing"
                        ? "bg-[#2563EB] text-white shadow-sm"
                        : "text-slate-300 hover:text-white hover:bg-slate-800/70"
                    }`}
                  >
                    <Tag className="w-3.5 h-3.5" />
                    <span>Pricing &amp; Public Lookup</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("directory")}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer tabular-nums ${
                      activeTab === "directory"
                        ? "bg-[#2563EB] text-white shadow-sm"
                        : "text-slate-300 hover:text-white hover:bg-slate-800/70"
                    }`}
                  >
                    <School className="w-3.5 h-3.5" />
                    <span>School Directory Cards ({totalSchools})</span>
                  </button>
                </div>

                <div className="relative w-full lg:w-72 shrink-0">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search schools, teachers, ref..."
                    className="w-full h-11 bg-[#0B0F19] border border-slate-700 focus:border-blue-500 rounded-lg pl-10 pr-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/25"
                  />
                </div>
              </div>

              {/* VIEW 0: SUPER ADMIN TOTAL REVENUE & SQUAD WITHDRAWALS (BANK / OPAY) */}
              {activeTab === "revenue" && (
                <div className="space-y-6">

                  {/* DIRECT BANK WITHDRAWAL CONSOLE (CASH OUT FROM SQUAD) */}
                  <div className="p-5 sm:p-6 rounded-xl bg-[#0B0F19] border border-white/[0.08] space-y-5">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-heading text-base font-bold text-white flex items-center gap-2">
                            <ArrowDownToLine className="w-5 h-5 text-emerald-400" />
                            <span>Withdraw Money to Your Bank Account (Squad Payout)</span>
                          </h3>
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 select-none">
                            Instant Transfer Active
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-1">
                          Transfer accumulated revenue sent by teachers from your Squad account directly to your account (OPay, PalmPay, Commercial Banks).
                        </p>
                      </div>

                      <div className="sm:text-right shrink-0">
                        <span className="text-xs text-slate-400 block">Available for Cashout</span>
                        <span className="font-heading text-xl sm:text-2xl font-bold text-emerald-400 tabular-nums">
                          ₦{financeData.availableBalanceNaira.toLocaleString()}
                        </span>
                      </div>
                    </div>

                    {withdrawSuccessMsg && (
                      <div className="p-4 rounded-lg bg-emerald-950/50 border border-emerald-500/40 text-emerald-200 text-xs flex items-start gap-2.5">
                        <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                        <div className="space-y-0.5">
                          <p className="font-semibold text-white">Withdrawal Successful</p>
                          <p>{withdrawSuccessMsg}</p>
                        </div>
                      </div>
                    )}

                    {withdrawErrorMsg && (
                      <div className="p-4 rounded-lg bg-red-950/50 border border-red-500/40 text-red-200 text-xs flex items-start gap-2.5">
                        <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                        <div className="space-y-0.5">
                          <p className="font-semibold text-white">Withdrawal Notice</p>
                          <p>{withdrawErrorMsg}</p>
                        </div>
                      </div>
                    )}

                    <form onSubmit={handleProcessWithdrawal} className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">

                        {/* Bank Selection */}
                        <div>
                          <label htmlFor="withdraw-bank" className="block text-xs font-medium text-slate-200 mb-1.5">
                            Destination Bank (e.g. OPay)
                          </label>
                          <select
                            id="withdraw-bank"
                            value={selectedBankName}
                            onChange={(e) => {
                              const found = NIGERIAN_BANKS.find((b) => b.name === e.target.value);
                              setSelectedBankName(e.target.value);
                              if (found) setSelectedBankCode(found.code);
                            }}
                            className="w-full h-11 bg-[#111827] border border-slate-700 focus:border-blue-500 rounded-lg px-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500/25 cursor-pointer"
                          >
                            {NIGERIAN_BANKS.map((b) => (
                              <option key={b.name} value={b.name}>
                                {b.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Account Number */}
                        <div>
                          <label htmlFor="withdraw-acct-num" className="block text-xs font-medium text-slate-200 mb-1.5">
                            Account Number (10 Digits)
                          </label>
                          <input
                            id="withdraw-acct-num"
                            type="text"
                            required
                            maxLength={10}
                            value={accountNumber}
                            onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ""))}
                            placeholder="e.g. 8101234567"
                            className="w-full h-11 bg-[#111827] border border-slate-700 focus:border-blue-500 rounded-lg px-3.5 text-sm text-white font-mono-code tabular-nums placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/25"
                          />
                        </div>

                        {/* Account Name */}
                        <div>
                          <label htmlFor="withdraw-acct-name" className="block text-xs font-medium text-slate-200 mb-1.5">
                            Account Holder Name
                          </label>
                          <input
                            id="withdraw-acct-name"
                            type="text"
                            required
                            value={accountName}
                            onChange={(e) => setAccountName(e.target.value)}
                            placeholder="e.g. BOBO IKE"
                            className="w-full h-11 bg-[#111827] border border-slate-700 focus:border-blue-500 rounded-lg px-3.5 text-sm text-white uppercase placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/25"
                          />
                        </div>

                        {/* Amount to Withdraw */}
                        <div>
                          <label htmlFor="withdraw-amount" className="block text-xs font-medium text-slate-200 mb-1.5">
                            Amount to Withdraw (₦)
                          </label>
                          <div className="relative">
                            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400 pointer-events-none">₦</span>
                            <input
                              id="withdraw-amount"
                              type="number"
                              required
                              min={100}
                              max={financeData.availableBalanceNaira}
                              value={withdrawAmount}
                              onChange={(e) => setWithdrawAmount(e.target.value)}
                              placeholder={`Max: ${financeData.availableBalanceNaira.toLocaleString()}`}
                              className="w-full h-11 bg-[#111827] border border-slate-700 focus:border-blue-500 rounded-lg pl-8 pr-3 text-sm text-white font-semibold tabular-nums placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/25"
                            />
                          </div>
                        </div>

                      </div>

                      {/* Quick Percentage Buttons */}
                      <div className="flex items-center justify-between flex-wrap gap-3 pt-1 text-xs">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-slate-400 text-xs">Quick Amount:</span>
                          <button
                            type="button"
                            onClick={() => handleQuickAmountPercentage(25)}
                            className="btn-secondary-outline px-2.5 py-1.5 rounded-lg text-xs tabular-nums"
                          >
                            25% (₦{Math.floor(financeData.availableBalanceNaira * 0.25).toLocaleString()})
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQuickAmountPercentage(50)}
                            className="btn-secondary-outline px-2.5 py-1.5 rounded-lg text-xs tabular-nums"
                          >
                            50% (₦{Math.floor(financeData.availableBalanceNaira * 0.5).toLocaleString()})
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQuickAmountPercentage(75)}
                            className="btn-secondary-outline px-2.5 py-1.5 rounded-lg text-xs tabular-nums"
                          >
                            75% (₦{Math.floor(financeData.availableBalanceNaira * 0.75).toLocaleString()})
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQuickAmountPercentage(100)}
                            className="btn-secondary-outline px-2.5 py-1.5 rounded-lg text-xs text-emerald-300 border-emerald-500/35 hover:border-emerald-400 tabular-nums"
                          >
                            100% All (₦{financeData.availableBalanceNaira.toLocaleString()})
                          </button>
                        </div>

                        <button
                          type="submit"
                          disabled={isProcessingWithdrawal || financeData.availableBalanceNaira <= 0}
                          className="btn-primary-emerald px-5 py-2.5 rounded-lg text-xs sm:text-sm flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                          {isProcessingWithdrawal ? (
                            <>
                              <RefreshCw className="w-4 h-4 animate-spin text-white" />
                              <span>Processing Squad Payout...</span>
                            </>
                          ) : (
                            <>
                              <Send className="w-4 h-4 text-white" />
                              <span>Withdraw to Bank Account</span>
                            </>
                          )}
                        </button>
                      </div>
                    </form>
                  </div>

                  {/* SCHOOLS REVENUE BREAKDOWN MATRIX */}
                  <div className="border border-white/[0.08] rounded-xl overflow-hidden bg-[#0B0F19]">
                    <div className="p-4 bg-[#0F172A] border-b border-white/[0.08] flex items-center justify-between gap-2 text-xs flex-wrap">
                      <span className="font-heading font-bold text-white flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-blue-400" />
                        <span>Money Sent by Class Teachers (By School Breakdown)</span>
                      </span>
                      <span className="text-slate-400 text-xs tabular-nums">
                        Total Contributed: <strong className="text-white">₦{financeData.totalRevenueNaira.toLocaleString()}</strong>
                      </span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead>
                          <tr className="bg-[#111827] text-slate-300 border-b border-white/[0.08] text-[11px] uppercase tracking-wider">
                            <th className="p-3.5 font-semibold">School Name</th>
                            <th className="p-3.5 font-semibold text-center">Classes Synced</th>
                            <th className="p-3.5 font-semibold text-center">Students Processed</th>
                            <th className="p-3.5 font-semibold text-center">Total Paid by Teachers</th>
                            <th className="p-3.5 font-semibold text-right">Latest Payment</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.06] text-slate-300 tabular-nums">
                          {financeData.schoolsBreakdown.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="p-6 text-center text-slate-500">
                                No teacher payments recorded yet.
                              </td>
                            </tr>
                          ) : (
                            financeData.schoolsBreakdown.map((sb) => (
                              <tr key={sb.school_id} className="hover:bg-slate-800/40 transition-colors">
                                <td className="p-3.5 font-semibold text-white flex items-center gap-2.5">
                                  <div className="w-7 h-7 rounded-lg bg-blue-500/10 border border-blue-500/25 flex items-center justify-center text-blue-400 shrink-0">
                                    <School className="w-3.5 h-3.5" />
                                  </div>
                                  <span>{sb.school_name}</span>
                                </td>
                                <td className="p-3.5 text-center font-mono-code font-medium text-slate-300">
                                  {sb.transaction_count} batches
                                </td>
                                <td className="p-3.5 text-center font-mono-code text-slate-400">
                                  {sb.student_count} students
                                </td>
                                <td className="p-3.5 text-center font-bold text-blue-300 font-mono-code text-sm">
                                  ₦{sb.total_paid_naira.toLocaleString()}
                                </td>
                                <td className="p-3.5 text-right text-slate-400 text-xs">
                                  {formatDate(sb.latest_payment_date)}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* ALL TEACHER PAYMENTS AUDIT FEED */}
                  <div className="border border-white/[0.08] rounded-xl overflow-hidden bg-[#0B0F19]">
                    <div className="p-4 bg-[#0F172A] border-b border-white/[0.08] flex items-center justify-between gap-2 text-xs flex-wrap">
                      <span className="font-heading font-bold text-white flex items-center gap-2 tabular-nums">
                        <History className="w-4 h-4 text-emerald-400" />
                        <span>All Teacher Payment Transactions ({financeData.transactions.length})</span>
                      </span>
                      <span className="text-slate-400 text-xs">
                        Payment Gateway: Squad Co (Live &amp; Sandbox)
                      </span>
                    </div>

                    <div className="overflow-x-auto max-h-80 overflow-y-auto">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead className="sticky top-0 bg-[#111827] z-10">
                          <tr className="text-slate-300 border-b border-white/[0.08] text-[11px] uppercase tracking-wider">
                            <th className="p-3 font-semibold">Date &amp; Time</th>
                            <th className="p-3 font-semibold">School Name</th>
                            <th className="p-3 font-semibold">Class / Teacher</th>
                            <th className="p-3 font-semibold text-center">Students</th>
                            <th className="p-3 font-semibold text-center">Amount (₦)</th>
                            <th className="p-3 font-semibold font-mono-code">Reference</th>
                            <th className="p-3 font-semibold text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.06] text-slate-300 tabular-nums">
                          {financeData.transactions.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="p-6 text-center text-slate-500">
                                No teacher payments found.
                              </td>
                            </tr>
                          ) : (
                            financeData.transactions.map((tx) => (
                              <tr key={tx.transaction_ref} className="hover:bg-slate-800/40 transition-colors">
                                <td className="p-3 text-slate-400 text-xs">
                                  {formatDate(tx.paid_at || tx.created_at)}
                                </td>
                                <td className="p-3 font-semibold text-white truncate max-w-[180px]">
                                  {tx.school_name || "School"}
                                </td>
                                <td className="p-3">
                                  <div className="text-blue-300 font-semibold">{tx.class_name}</div>
                                  <div className="text-slate-400 text-[11px] truncate max-w-[150px]">
                                    {tx.teacher_name || tx.email}
                                  </div>
                                </td>
                                <td className="p-3 text-center font-mono-code text-slate-300">
                                  {tx.student_count}
                                </td>
                                <td className="p-3 text-center font-bold font-mono-code text-emerald-400">
                                  ₦{(Number(tx.amount_naira) || 0).toLocaleString()}
                                </td>
                                <td className="p-3 font-mono-code text-[11px] text-slate-400 truncate max-w-[130px]">
                                  {tx.transaction_ref}
                                </td>
                                <td className="p-3 text-right">
                                  <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 select-none">
                                    PAID
                                  </span>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* WITHDRAWAL HISTORY LOG */}
                  <div className="border border-white/[0.08] rounded-xl overflow-hidden bg-[#0B0F19]">
                    <div className="p-4 bg-[#0F172A] border-b border-white/[0.08] flex items-center justify-between gap-2 text-xs flex-wrap">
                      <span className="font-heading font-bold text-white flex items-center gap-2 tabular-nums">
                        <ArrowDownToLine className="w-4 h-4 text-indigo-400" />
                        <span>Bank Withdrawal History to Owner Accounts ({financeData.withdrawals.length})</span>
                      </span>
                      <span className="text-slate-400 text-xs tabular-nums">
                        Total Cashout: <strong className="text-white">₦{financeData.totalWithdrawnNaira.toLocaleString()}</strong>
                      </span>
                    </div>

                    <div className="overflow-x-auto max-h-72 overflow-y-auto">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead className="sticky top-0 bg-[#111827] z-10">
                          <tr className="text-slate-300 border-b border-white/[0.08] text-[11px] uppercase tracking-wider">
                            <th className="p-3 font-semibold">Date</th>
                            <th className="p-3 font-semibold">Destination Bank</th>
                            <th className="p-3 font-semibold">Account</th>
                            <th className="p-3 font-semibold text-center">Amount (₦)</th>
                            <th className="p-3 font-semibold font-mono-code">Reference</th>
                            <th className="p-3 font-semibold text-right">Payout Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.06] text-slate-300 tabular-nums">
                          {financeData.withdrawals.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="p-6 text-center text-slate-500">
                                No bank withdrawals executed yet. Use the console above to withdraw.
                              </td>
                            </tr>
                          ) : (
                            financeData.withdrawals.map((w) => (
                              <tr key={w.id} className="hover:bg-slate-800/40 transition-colors">
                                <td className="p-3 text-slate-400 text-xs">
                                  {formatDate(w.created_at)}
                                </td>
                                <td className="p-3 font-semibold text-white flex items-center gap-1.5">
                                  <Building2 className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                                  <span>{w.bank_name}</span>
                                </td>
                                <td className="p-3 text-slate-300">
                                  <span className="font-mono-code">{w.account_number}</span> -{" "}
                                  <span className="uppercase text-xs font-semibold text-slate-200">
                                    {w.account_name}
                                  </span>
                                </td>
                                <td className="p-3 text-center font-bold font-mono-code text-blue-300">
                                  ₦{(Number(w.amount_naira) || 0).toLocaleString()}
                                </td>
                                <td className="p-3 font-mono-code text-[11px] text-slate-400">
                                  {w.reference}
                                </td>
                                <td className="p-3 text-right">
                                  <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 select-none">
                                    COMPLETED
                                  </span>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                </div>
              )}

              {/* VIEW 0.5: 10-DAY ANNUAL RESULTS RETENTION MONITOR */}
              {activeTab === "retention" && (
                <div className="space-y-4">
                  <div className="p-5 rounded-xl bg-[#0B0F19] border border-blue-500/25 text-slate-200 text-xs space-y-1.5">
                    <div className="flex items-center gap-2 font-heading font-bold text-white text-sm">
                      <Clock className="w-4 h-4 text-blue-400" />
                      <span>10-Day Annual Result Retention &amp; Automatic Wipe System</span>
                    </div>
                    <p className="text-slate-400 leading-relaxed">
                      After an annual result is generated, all student results (1st term, 2nd term, 3rd term, and cumulative annual sheets) are retained for exactly <strong className="text-slate-200">10 days</strong>. Once the 10-day retention countdown expires, all results are automatically deleted from the database and storage everywhere to prepare the classroom for the next academic session.
                    </p>
                  </div>

                  <div className="border border-white/[0.08] rounded-xl overflow-hidden bg-[#0B0F19]">
                    <div className="p-4 bg-[#0F172A] border-b border-white/[0.08] flex items-center justify-between gap-2 text-xs flex-wrap">
                      <span className="font-heading font-bold text-white flex items-center gap-2 tabular-nums">
                        <Calendar className="w-4 h-4 text-blue-400" />
                        <span>Active Annual Results Lifecycles Across All Schools ({retentionLifecycles.length})</span>
                      </span>
                      <button
                        type="button"
                        onClick={fetchRetentionData}
                        className="btn-secondary-outline px-3 py-1.5 rounded-lg flex items-center gap-1.5 text-xs"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Refresh Lifecycle List</span>
                      </button>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead>
                          <tr className="bg-[#111827] text-slate-300 border-b border-white/[0.08] text-[11px] uppercase tracking-wider">
                            <th className="p-3.5 font-semibold">School Name</th>
                            <th className="p-3.5 font-semibold">Class Name</th>
                            <th className="p-3.5 font-semibold">Session</th>
                            <th className="p-3.5 font-semibold">Generated On</th>
                            <th className="p-3.5 font-semibold">10-Day Expiry Date</th>
                            <th className="p-3.5 font-semibold text-center">Status / Countdown</th>
                            <th className="p-3.5 font-semibold text-right">Session Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.06] text-slate-300 tabular-nums">
                          {retentionLifecycles.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="p-8 text-center text-slate-500">
                                No classrooms currently in 10-day retention.
                              </td>
                            </tr>
                          ) : (
                            retentionLifecycles.map((l) => {
                              const isPurged = l.status === "purged";
                              const expiresMs = new Date(l.expires_at).getTime();
                              const nowMs = Date.now();
                              const isPastDue = nowMs >= expiresMs;
                              const diffDays = Math.max(0, Math.ceil((expiresMs - nowMs) / (1000 * 3600 * 24)));

                              return (
                                <tr key={l.id} className="hover:bg-slate-800/40 transition-colors">
                                  <td className="p-3.5 font-semibold text-white">{l.school_name}</td>
                                  <td className="p-3.5 font-semibold text-blue-300">{l.class_name}</td>
                                  <td className="p-3.5 text-slate-400">{l.academic_session}</td>
                                  <td className="p-3.5 text-slate-400 text-xs">
                                    {formatDate(l.annual_generated_at)}
                                  </td>
                                  <td className="p-3.5 text-slate-400 text-xs">
                                    {formatDate(l.expires_at)}
                                  </td>
                                  <td className="p-3.5 text-center">
                                    {isPurged ? (
                                      <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-800 text-slate-400 border border-slate-700 select-none">
                                        PURGED (NEW SESSION READY)
                                      </span>
                                    ) : isPastDue ? (
                                      <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-950 text-red-300 border border-red-500/40 select-none">
                                        EXPIRED (AWAITING PURGE)
                                      </span>
                                    ) : (
                                      <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/15 text-blue-300 border border-blue-500/30 select-none tabular-nums">
                                        {diffDays} DAYS REMAINING
                                      </span>
                                    )}
                                  </td>
                                  <td className="p-3.5 text-right">
                                    <button
                                      type="button"
                                      disabled={isPurged || isPurgingLifecycleId === l.id}
                                      onClick={() => handleAdminPurgeClass(l)}
                                      className="px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 text-rose-200 border border-rose-500/35 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40"
                                    >
                                      {isPurgingLifecycleId === l.id
                                        ? "Purging..."
                                        : isPurged
                                        ? "Cleaned"
                                        : "Purge for Next Session"}
                                    </button>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* VIEW 1: SUPER ADMIN PRICING & PUBLIC LOOKUP TABLE */}
              {activeTab === "pricing" && (
                <div className="border border-white/[0.08] rounded-xl overflow-hidden bg-[#0B0F19]">
                  <div className="p-4 bg-[#0F172A] border-b border-white/[0.08] flex items-center justify-between gap-2 text-xs flex-wrap">
                    <span className="font-heading font-bold text-white flex items-center gap-2 tabular-nums">
                      <Sliders className="w-4 h-4 text-blue-400" />
                      <span>Schools Pricing &amp; Public Result Lookup Registry ({filteredSchools.length})</span>
                    </span>
                    <span className="text-slate-400 text-xs">
                      Changes apply on the NEXT sync/payment per school
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead>
                        <tr className="bg-[#111827] text-slate-300 border-b border-white/[0.08] text-[11px] uppercase tracking-wider">
                          <th className="p-3.5 font-semibold">School Name</th>
                          <th className="p-3.5 font-semibold text-center">Public Lookup</th>
                          <th className="p-3.5 font-semibold text-center">Sync-Only Price</th>
                          <th className="p-3.5 font-semibold text-center">Sync+Link Price</th>
                          <th className="p-3.5 font-semibold">Last Synced Date</th>
                          <th className="p-3.5 font-semibold text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06] text-slate-300 tabular-nums">
                        {filteredSchools.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="p-8 text-center text-slate-500">
                              No schools found matching search criteria.
                            </td>
                          </tr>
                        ) : (
                          filteredSchools.map((sch) => {
                            const isLookupOn = Boolean(sch.publicLookupEnabled);
                            const syncPrice = Number(sch.priceSyncOnly) || 3000;
                            const linkPrice = Number(sch.priceSyncAndPublicLink) || 3500;
                            const isSyncDiscounted = syncPrice !== 3000;
                            const isLinkDiscounted = linkPrice !== 3500;

                            return (
                              <tr
                                key={sch.id}
                                className="hover:bg-slate-800/40 transition-colors"
                              >
                                {/* School Name & Admin Email */}
                                <td className="p-3.5">
                                  <div className="flex items-center gap-3">
                                    <div className="w-9 h-9 rounded-lg bg-[#111827] border border-white/[0.08] flex items-center justify-center font-bold text-blue-400 text-sm overflow-hidden shrink-0">
                                      {sch.schoolLogo ? (
                                        <img
                                          src={sch.schoolLogo}
                                          alt="Logo"
                                          className="w-full h-full object-cover"
                                        />
                                      ) : (
                                        <span>{(sch.schoolName || "S").slice(0, 1)}</span>
                                      )}
                                    </div>
                                    <div className="min-w-0">
                                      <div className="font-semibold text-white text-xs sm:text-sm truncate">
                                        {sch.schoolName}
                                      </div>
                                      <div className="text-[11px] text-slate-400 font-mono-code truncate">
                                        {sch.adminEmail}
                                      </div>
                                      {sch.publicLinkSlug && isLookupOn && (
                                        <div className="text-[11px] text-blue-400 flex items-center gap-1 mt-0.5 font-mono-code">
                                          <LinkIcon className="w-2.5 h-2.5" />
                                          <span>/results/{sch.publicLinkSlug}</span>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </td>

                                {/* Public Lookup Enabled */}
                                <td className="p-3.5 text-center">
                                  {isLookupOn ? (
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 select-none">
                                      <Check className="w-3 h-3" />
                                      Enabled
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-800 text-slate-400 border border-slate-700 select-none">
                                      Disabled
                                    </span>
                                  )}
                                </td>

                                {/* Current Sync-Only Price */}
                                <td className="p-3.5 text-center">
                                  <div className="font-bold text-sm text-slate-100 tabular-nums">
                                    ₦{syncPrice.toLocaleString()}
                                  </div>
                                  {isSyncDiscounted ? (
                                    <span className="inline-block mt-0.5 text-[11px] text-blue-300 font-medium px-2 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/25 select-none">
                                      Custom Rate
                                    </span>
                                  ) : (
                                    <span className="text-[11px] text-slate-500">Default</span>
                                  )}
                                </td>

                                {/* Current Sync+Link Price */}
                                <td className="p-3.5 text-center">
                                  <div className="font-bold text-sm text-emerald-300 tabular-nums">
                                    ₦{linkPrice.toLocaleString()}
                                  </div>
                                  {isLinkDiscounted ? (
                                    <span className="inline-block mt-0.5 text-[11px] text-blue-300 font-medium px-2 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/25 select-none">
                                      Custom Rate
                                    </span>
                                  ) : (
                                    <span className="text-[11px] text-slate-500">Default</span>
                                  )}
                                </td>

                                {/* Last Synced Date */}
                                <td className="p-3.5">
                                  <div className="flex items-center gap-1.5 text-xs text-slate-300">
                                    <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                    <span>{formatDate(sch.lastSyncedDate)}</span>
                                  </div>
                                </td>

                                {/* Action: Edit Prices & Delete School */}
                                <td className="p-3.5 text-right">
                                  <div className="flex items-center justify-end gap-2">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenPriceEditor(sch)}
                                      className="btn-primary-blue px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5"
                                    >
                                      <Tag className="w-3.5 h-3.5 text-white" />
                                      <span>Edit Prices</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => handleDeleteSchool(sch)}
                                      disabled={isDeletingSchoolId === sch.id}
                                      className="px-3 py-1.5 rounded-lg bg-rose-600/90 hover:bg-rose-500 text-white font-semibold text-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                      title={`Permanently delete ${sch.schoolName} from website`}
                                    >
                                      <Trash2 className="w-3.5 h-3.5 text-white" />
                                      <span>{isDeletingSchoolId === sch.id ? "Deleting..." : "Delete"}</span>
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* VIEW 2: SCHOOL DIRECTORY CARDS */}
              {activeTab === "directory" && (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-[#0B0F19] border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-blue-500/10 border border-blue-500/25 flex items-center justify-center text-blue-400 shrink-0">
                        <School className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="font-heading text-xs font-bold text-white uppercase tracking-wider">
                          Registered Schools Registry
                        </span>
                        <p className="text-xs text-slate-400 tabular-nums">
                          Total registered institutions: <strong className="text-blue-300 font-bold">{totalSchools}</strong>
                        </p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-slate-800/80 border border-white/[0.08] text-xs font-mono-code text-slate-300 self-start sm:self-auto select-none tabular-nums">
                      Showing {filteredSchools.length} of {totalSchools} schools
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredSchools.map((sch, idx) => (
                    <div
                      key={`dir-${sch.id}-${idx}`}
                      className="p-5 rounded-xl bg-[#0B0F19] border border-white/[0.08] space-y-3"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-lg bg-[#111827] border border-white/[0.08] flex items-center justify-center font-bold text-blue-400 overflow-hidden shrink-0">
                            {sch.schoolLogo ? (
                              <img src={sch.schoolLogo} alt="Logo" className="w-full h-full object-cover" />
                            ) : (
                              <School className="w-5 h-5 text-blue-400" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <h4 className="font-heading text-sm font-bold text-white truncate">{sch.schoolName}</h4>
                            <p className="text-xs text-slate-400 truncate">
                              Principal: {sch.principalName || "Administrator"}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleOpenPriceEditor(sch)}
                            className="btn-primary-blue px-3 py-1.5 rounded-lg text-xs"
                          >
                            Edit Prices
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSchool(sch)}
                            disabled={isDeletingSchoolId === sch.id}
                            className="px-3 py-1.5 rounded-lg bg-rose-600/90 hover:bg-rose-500 text-white font-semibold text-xs cursor-pointer disabled:opacity-50 flex items-center gap-1"
                            title="Delete school permanently"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-white" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>

                      <div className="p-3 rounded-lg bg-[#111827] border border-white/[0.06] text-xs text-slate-300 space-y-1">
                        <div className="flex items-center gap-1.5 text-slate-400">
                          <MapPin className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                          <span>
                            {sch.lga ? `LGA: ${sch.lga}` : "LGA: N/A"} |{" "}
                            {sch.state ? `State: ${sch.state}` : "State: N/A"}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-slate-400">
                          <Mail className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span className="font-mono-code truncate">{sch.adminEmail}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-xs pt-2 border-t border-white/[0.06] tabular-nums">
                        <span className="text-slate-300">
                          Sync: <strong className="text-white">₦{sch.priceSyncOnly || 3000}</strong> | Link:{" "}
                          <strong className="text-emerald-400">₦{sch.priceSyncAndPublicLink || 3500}</strong>
                        </span>
                        <span className="text-slate-400">{formatDate(sch.lastSyncedDate)}</span>
                      </div>
                    </div>
                  ))}
                  </div>
                </div>
              )}

            </div>
          )}
        </div>

      </div>

      {/* POPUP MODAL: EDIT PRICES FOR SPECIFIC SCHOOL */}
      {editingSchool && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-lg bg-[#111827] border border-white/[0.08] rounded-2xl shadow-2xl p-6 space-y-5">

            <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] pb-4">
              <div>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/15 text-blue-300 border border-blue-500/25 select-none">
                  Super Admin Override
                </span>
                <h3 className="font-heading text-base sm:text-lg font-bold text-white mt-2">
                  Edit Prices: {editingSchool.schoolName}
                </h3>
                <p className="text-xs text-slate-400 font-mono-code mt-0.5">
                  {editingSchool.adminEmail}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingSchool(null)}
                aria-label="Close price editor"
                className="btn-secondary-outline p-1.5 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {priceSaveSuccess && (
              <div className="p-3.5 bg-emerald-950/50 border border-emerald-500/40 rounded-lg text-emerald-300 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{priceSaveSuccess}</span>
              </div>
            )}

            <form onSubmit={handleSavePriceOverrides} className="space-y-4 text-xs">

              {/* Toggle 1: Public Result Lookup */}
              <div className="p-4 rounded-xl bg-[#0B0F19] border border-white/[0.08] flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-white text-xs">
                    Enable Public Result Lookup for Students
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Allows students to look up their reports via access code
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPublicLookupToggle(!publicLookupToggle)}
                  aria-label="Toggle public result lookup"
                  className={`w-12 h-6 rounded-full transition-colors relative flex items-center p-0.5 cursor-pointer shrink-0 ${
                    publicLookupToggle ? "bg-emerald-500" : "bg-slate-700"
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white transition-transform ${
                      publicLookupToggle ? "translate-x-6" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              {/* Public Link Slug Input (Active when lookup enabled) */}
              {publicLookupToggle && (
                <div className="space-y-1.5">
                  <label htmlFor="public-link-slug" className="block text-xs font-medium text-slate-200">
                    Public Link Slug (Short URL)
                  </label>
                  <div className="flex items-center">
                    <span className="h-11 px-3 flex items-center rounded-l-lg bg-[#1E293B] border border-r-0 border-slate-700 text-slate-400 font-mono-code text-xs">
                      yoursite.com/results/
                    </span>
                    <input
                      id="public-link-slug"
                      type="text"
                      required
                      value={publicLinkSlugInput}
                      onChange={(e) => setPublicLinkSlugInput(e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, ""))}
                      placeholder="st-peters-nkpor"
                      className="flex-1 h-11 bg-[#0B0F19] border border-slate-700 focus:border-blue-500 rounded-r-lg px-3 text-sm text-blue-300 font-mono-code focus:outline-none focus:ring-2 focus:ring-blue-500/25"
                    />
                  </div>
                </div>
              )}

              {/* Two-Tier Prices */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                {/* Price Tier A: Sync-only */}
                <div className="space-y-1.5">
                  <label htmlFor="price-sync-only" className="block text-xs font-medium text-slate-200">
                    Price: Sync Only (₦)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-semibold text-slate-400 pointer-events-none">₦</span>
                    <input
                      id="price-sync-only"
                      type="number"
                      required
                      min={0}
                      step={50}
                      value={priceSyncOnlyInput}
                      onChange={(e) => setPriceSyncOnlyInput(Number(e.target.value))}
                      className="w-full h-11 bg-[#0B0F19] border border-slate-700 focus:border-blue-500 rounded-lg pl-8 pr-3 text-sm text-white font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500/25"
                    />
                  </div>
                  <p className="text-xs text-slate-400 tabular-nums">Default: ₦3,000 / student</p>
                </div>

                {/* Price Tier B: Sync + Public Link */}
                <div className="space-y-1.5">
                  <label htmlFor="price-sync-link" className="block text-xs font-medium text-slate-200">
                    Price: Sync + Public Link (₦)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-semibold text-emerald-400 pointer-events-none">₦</span>
                    <input
                      id="price-sync-link"
                      type="number"
                      required
                      min={0}
                      step={50}
                      value={priceSyncLinkInput}
                      onChange={(e) => setPriceSyncLinkInput(Number(e.target.value))}
                      className="w-full h-11 bg-[#0B0F19] border border-slate-700 focus:border-emerald-500 rounded-lg pl-8 pr-3 text-sm text-emerald-300 font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500/25"
                    />
                  </div>
                  <p className="text-xs text-slate-400 tabular-nums">Default: ₦3,500 / student</p>
                </div>
              </div>

              {/* Notice */}
              <div className="p-3.5 rounded-lg bg-[#0B0F19] border border-blue-500/25 text-xs text-slate-300 leading-relaxed">
                <strong className="text-blue-300">Negotiated rates:</strong> Changes take effect on the <strong className="text-white">NEXT</strong> sync or payment for {editingSchool.schoolName}. Existing paid batches remain unaffected.
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingSchool(null)}
                  className="btn-secondary-outline px-4 py-2.5 rounded-lg text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingPrices}
                  className="btn-primary-blue px-5 py-2.5 rounded-lg text-xs flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isSavingPrices ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Save Price Overrides</span>
                    </>
                  )}
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

    </div>
  );
};
