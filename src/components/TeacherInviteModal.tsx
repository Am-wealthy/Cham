import React, { useState, useEffect } from "react";
import {
  Link2,
  Copy,
  Check,
  Share2,
  School,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  X,
  ExternalLink,
  MousePointerClick,
  Globe,
} from "lucide-react";
import { SchoolAccount } from "../types";
import { generateTeacherInviteLink, generateTeacherShortLink } from "../utils/supabaseClient";

interface TeacherInviteModalProps {
  isOpen: boolean;
  onClose: () => void;
  school: SchoolAccount;
}

export const TeacherInviteModal: React.FC<TeacherInviteModalProps> = ({
  isOpen,
  onClose,
  school,
}) => {
  const [copied, setCopied] = useState<boolean>(false);
  const [shortUrl, setShortUrl] = useState<string>(() => generateTeacherInviteLink(school));
  const [shortId, setShortId] = useState<string>("");
  const [clickCount, setClickCount] = useState<number>(0);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  // Sync with backend & load live click tracking on open
  useEffect(() => {
    if (!isOpen || !school) return;

    let isMounted = true;
    setIsSyncing(true);

    generateTeacherShortLink(school)
      .then((res) => {
        if (isMounted && res) {
          if (res.shortUrl) setShortUrl(res.shortUrl);
          if (res.shortId) setShortId(res.shortId);
          if (typeof res.clickCount === "number") setClickCount(res.clickCount);
        }
      })
      .catch((e) => console.warn("Short link fetch notice:", e))
      .finally(() => {
        if (isMounted) setIsSyncing(false);
      });

    // Also check live school link analytics endpoint
    fetch(`/api/links/school/${encodeURIComponent(school.id)}`)
      .then((r) => r.json())
      .then((data) => {
        if (isMounted && data?.success && typeof data.clickCount === "number") {
          setClickCount(data.clickCount);
        }
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, [isOpen, school]);

  if (!isOpen || !school) return null;

  const handleCopyLink = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shortUrl);
      } else {
        const input = document.createElement("textarea");
        input.value = shortUrl;
        document.body.appendChild(input);
        input.select();
        document.execCommand("copy");
        document.body.removeChild(input);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch (err) {
      console.error("Failed to copy link:", err);
    }
  };

  const handleShareWhatsApp = () => {
    const text = encodeURIComponent(
      `🏛️ *Teachers Pride*\n` +
        `Click to start working on the student results without stress .\n\n` +
        `Teachers Pride: ${shortUrl}`
    );
    window.open(`https://api.whatsapp.com/send?text=${text}`, "_blank");
  };

  const classesCount = school.registeredClasses?.length || 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg rounded-2xl bg-[#111827] border border-white/10 shadow-2xl p-5 sm:p-6 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="btn-secondary-outline absolute top-4 right-4 p-2 rounded-lg"
          title="Close"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        {/* School Header Badge */}
        <div className="flex items-start sm:items-center gap-3 mb-5 pr-10 min-w-0">
          <div className="w-12 h-12 rounded-xl bg-[#0B0F19] border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
            {school.schoolLogo ? (
              <img
                src={school.schoolLogo}
                alt=""
                className="w-full h-full object-contain p-1"
              />
            ) : (
              <School className="w-6 h-6 text-blue-400" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="mb-1">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/15 text-blue-300 border border-blue-500/30 select-none">
                <Sparkles className="w-3 h-3 text-blue-400 shrink-0" />
                <span>Staff Direct Access Link</span>
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-bold uppercase text-white tracking-tight leading-tight break-words">
              {school.schoolName}
            </h2>
          </div>
        </div>

        {/* Feature Explanation Banner */}
        <div className="p-4 rounded-xl bg-[#0B0F19] border border-white/10 text-xs text-slate-300 mb-4 space-y-2 dynamic-card">
          <div className="font-semibold flex items-center gap-1.5 text-blue-300 text-xs sm:text-sm">
            <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0" />
            <span>How Your Teachers Use This Link</span>
          </div>
          <ul className="space-y-1.5 text-slate-300 text-xs list-disc pl-4">
            <li>
              <strong className="text-white">Bypasses login &amp; password</strong>: Teachers do not need to register or type passwords.
            </li>
            <li>
              <strong className="text-white">Displays your school emblem</strong>: Your school crest and name appear automatically on entry.
            </li>
            <li>
              <strong className="text-white">Class selection</strong>: The teacher picks their class from the{" "}
              <strong className="text-white tabular-nums">{classesCount}</strong> registered classes and begins grading.
            </li>
          </ul>
        </div>

        {/* Access Link Box */}
        <div className="space-y-2.5 mb-4">
          <div className="flex items-center justify-between gap-2 text-xs">
            <label className="font-medium text-slate-200">
              Teacher Access Link
            </label>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-300 bg-blue-500/15 border border-blue-500/30 px-2.5 py-0.5 rounded-full select-none tabular-nums">
              <MousePointerClick className="w-3 h-3" />
              <span>{clickCount} {clickCount === 1 ? "click" : "clicks"}</span>
            </span>
          </div>

          <div className="p-4 rounded-xl bg-[#0B0F19] border border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0 flex-1">
              <div className="text-xs font-medium text-slate-400">
                Clickable Link
              </div>
              <a
                href={shortUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-base font-bold text-blue-400 hover:text-blue-300 underline underline-offset-4 transition-colors cursor-pointer"
                title="Click to open Teachers Pride"
              >
                <span>Teachers Pride</span>
                <ExternalLink className="w-4 h-4 shrink-0" />
              </a>
              <div className="text-xs text-slate-300 font-mono-code truncate">
                {shortUrl}
              </div>
            </div>

            <button
              type="button"
              onClick={handleCopyLink}
              className={`responsive-btn h-10 px-4 rounded-lg text-xs flex items-center gap-1.5 shrink-0 ${
                copied ? "btn-primary-emerald" : "btn-primary-blue"
              }`}
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copy Link</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Action Buttons: WhatsApp & Direct Copy */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-4">
          <button
            type="button"
            onClick={handleShareWhatsApp}
            className="btn-primary-emerald h-11 px-4 rounded-lg text-xs flex items-center justify-center gap-2"
          >
            <Share2 className="w-4 h-4" />
            <span>Send on WhatsApp</span>
          </button>

          <button
            type="button"
            onClick={handleCopyLink}
            className="btn-secondary-outline h-11 px-4 rounded-lg text-xs flex items-center justify-center gap-2"
          >
            <Copy className="w-4 h-4 text-blue-400" />
            <span>{copied ? "Link Copied" : "Copy Invite Link"}</span>
          </button>
        </div>

        {/* Registered Classes Preview */}
        {school.registeredClasses && school.registeredClasses.length > 0 && (
          <div className="mb-5 p-4 rounded-xl bg-[#0B0F19] border border-white/10">
            <div className="text-xs font-medium text-slate-400 mb-2.5 flex items-center justify-between gap-2">
              <span className="tabular-nums">Classes Available ({classesCount})</span>
              <span className="text-xs text-blue-300">
                {school.sections.join(" • ")}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
              {school.registeredClasses.map((cls) => (
                <span
                  key={cls}
                  className="px-2.5 py-0.5 rounded-full bg-[#111827] border border-white/10 text-xs font-medium text-slate-200 select-none"
                >
                  {cls}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Done / Continue button */}
        <button
          type="button"
          onClick={onClose}
          className="btn-primary-blue w-full h-11 px-4 rounded-lg text-sm flex items-center justify-center gap-2"
        >
          <span>Continue to School Workspace</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
