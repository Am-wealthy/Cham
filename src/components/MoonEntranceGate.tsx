import React, { useState, useEffect, useRef, useCallback } from "react";
import { ArrowRight, UserPlus, GraduationCap } from "lucide-react";
import { SchoolAccount } from "../types";

interface MoonEntranceGateProps {
  onEnter: () => void;
  activeSchool?: SchoolAccount | null;
  onOpenAuthModal?: () => void;
  schoolName?: string;
  schoolMotto?: string;
  schoolLogo?: string;
  isTeacherSession?: boolean;
}

export const MoonEntranceGate: React.FC<MoonEntranceGateProps> = ({
  onEnter,
  activeSchool,
  onOpenAuthModal,
  schoolName,
  schoolMotto,
  schoolLogo,
  isTeacherSession = false,
}) => {
  const isRegistered = Boolean(activeSchool || isTeacherSession);
  const [isHolding, setIsHolding] = useState<boolean>(false);

  const [holdProgress, setHoldProgress] = useState<number>(0); // 0 to 100
  const [isCompleted, setIsCompleted] = useState<boolean>(false);
  const animFrameRef = useRef<number | null>(null);
  const startTimeRef = useRef<number | null>(null);

  // Target hold duration: 1.2 seconds for a magical, responsive feel
  const HOLD_DURATION_MS = 1200;

  // Animation loop for holding
  const startHold = useCallback(() => {
    if (isCompleted) return;
    setIsHolding(true);
    startTimeRef.current = performance.now() - (holdProgress / 100) * HOLD_DURATION_MS;

    if (typeof navigator !== "undefined" && navigator.vibrate) {
      try {
        navigator.vibrate(20);
      } catch {
        // Ignore haptic error
      }
    }

    const step = (time: number) => {
      if (!startTimeRef.current) return;
      const elapsed = time - startTimeRef.current;
      const progress = Math.min(100, (elapsed / HOLD_DURATION_MS) * 100);
      setHoldProgress(progress);

      if (progress >= 100) {
        if (!isRegistered) {
          setIsHolding(false);
          setHoldProgress(0);
          if (onOpenAuthModal) onOpenAuthModal();
          return;
        }

        setIsCompleted(true);
        setIsHolding(false);
        if (typeof navigator !== "undefined" && navigator.vibrate) {
          try {
            navigator.vibrate([40, 50, 60]);
          } catch {
            // Ignore
          }
        }
        // Brief luminous pause for bloom effect before opening into the website
        setTimeout(() => {
          onEnter();
        }, 450);
        return;
      }

      animFrameRef.current = requestAnimationFrame(step);
    };

    animFrameRef.current = requestAnimationFrame(step);
  }, [holdProgress, isCompleted, onEnter, isRegistered, onOpenAuthModal]);

  const endHold = useCallback(() => {
    if (isCompleted) return;
    setIsHolding(false);
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }

    // Graceful release rewind
    const rewindStart = performance.now();
    const currentProg = holdProgress;

    const rewindStep = (time: number) => {
      const elapsed = time - rewindStart;
      const decayedProg = Math.max(0, currentProg - (elapsed / 300) * 100);
      setHoldProgress(decayedProg);
      if (decayedProg > 0) {
        animFrameRef.current = requestAnimationFrame(rewindStep);
      }
    };

    animFrameRef.current = requestAnimationFrame(rewindStep);
  }, [holdProgress, isCompleted]);

  useEffect(() => {
    return () => {
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, []);

  // Block text selection, copying, and long-press context menus across the entire intro screen
  useEffect(() => {
    const blockCopyAndSelect = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      return false;
    };

    document.addEventListener("contextmenu", blockCopyAndSelect, { capture: true });
    document.addEventListener("copy", blockCopyAndSelect, { capture: true });
    document.addEventListener("cut", blockCopyAndSelect, { capture: true });
    document.addEventListener("selectstart", blockCopyAndSelect, { capture: true });
    document.addEventListener("dragstart", blockCopyAndSelect, { capture: true });

    return () => {
      document.removeEventListener("contextmenu", blockCopyAndSelect, { capture: true });
      document.removeEventListener("copy", blockCopyAndSelect, { capture: true });
      document.removeEventListener("cut", blockCopyAndSelect, { capture: true });
      document.removeEventListener("selectstart", blockCopyAndSelect, { capture: true });
      document.removeEventListener("dragstart", blockCopyAndSelect, { capture: true });
    };
  }, []);

  // Keyboard accessibility: hold Space or Enter
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.code === "Space" || e.code === "Enter") && !isHolding && !isCompleted) {
        e.preventDefault();
        startHold();
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if ((e.code === "Space" || e.code === "Enter") && isHolding) {
        e.preventDefault();
        endHold();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [isHolding, isCompleted, startHold, endHold]);

  // Touch event handlers that prevent long-press context menu / callout loupe on mobile
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.cancelable) {
      e.preventDefault();
    }
    startHold();
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (e.cancelable) {
      e.preventDefault();
    }
    endHold();
  };

  const handleTouchCancel = (e: React.TouchEvent) => {
    if (e.cancelable) {
      e.preventDefault();
    }
    endHold();
  };

  // Dynamic glow intensity based on hold progress
  const glowMultiplier = holdProgress / 100;

  const cleanSchoolName = (name?: string | null) => {
    if (!name) return null;
    const trimmed = name.trim();
    if (!trimmed || trimmed.toLowerCase() === "school portal") return null;
    return trimmed;
  };

  const displayedSchoolName =
    cleanSchoolName(activeSchool?.schoolName) ||
    cleanSchoolName(schoolName) ||
    "TEACHERS PRIDE";

  const displayedSchoolMotto =
    activeSchool?.schoolMotto?.trim() ||
    schoolMotto?.trim() ||
    "";

  return (
    <div
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }}
      onCopy={(e) => {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }}
      onCut={(e) => {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }}
      onSelect={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onDragStart={(e) => {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-between p-4 sm:p-8 overflow-y-auto overflow-x-hidden select-none intro-unselectable intro-solid-bg transition-all duration-700 ${
        isCompleted
          ? "bg-[#0B0F19] opacity-0 scale-105 pointer-events-none"
          : "bg-[#0B0F19] opacity-100 scale-100"
      }`}
      style={{
        backgroundColor: "#0B0F19",
        touchAction: "pan-y",
        WebkitTouchCallout: "none",
        WebkitUserSelect: "none",
        KhtmlUserSelect: "none",
        MozUserSelect: "none",
        msUserSelect: "none",
        userSelect: "none",
        WebkitTapHighlightColor: "transparent",
      }}
    >
      {/* Subtle Architectural Grid Backdrop */}
      <div
        className="fixed inset-0 pointer-events-none z-0 opacity-60"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(255, 255, 255, 0.025) 1px, transparent 1px), linear-gradient(to bottom, rgba(255, 255, 255, 0.025) 1px, transparent 1px)",
          backgroundSize: "44px 44px",
          maskImage: "radial-gradient(ellipse 75% 70% at 50% 45%, black 30%, transparent 100%)",
          WebkitMaskImage: "radial-gradient(ellipse 75% 70% at 50% 45%, black 30%, transparent 100%)",
        }}
      />

      {/* Subtle Animated Ambient Mesh Glow */}
      <div
        className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[360px] sm:w-[580px] h-[360px] sm:h-[580px] rounded-full pointer-events-none obsidian-mesh-glow z-0"
        style={{
          background: `radial-gradient(circle at 42% 40%, rgba(37, 99, 235, ${0.14 + glowMultiplier * 0.2}) 0%, rgba(5, 150, 105, ${0.08 + glowMultiplier * 0.12}) 48%, transparent 72%)`,
          filter: "blur(64px)",
        }}
      />

      {/* Top Spacer for vertical balance */}
      <div className="h-2 sm:h-4 shrink-0" />

      {/* Center Executive Cluster */}
      <div className="relative z-10 w-full max-w-md mx-auto flex flex-col items-center text-center my-auto py-4 select-none intro-unselectable">
        {/* Subtle Non-Clickable Portal Badge */}
        <div className="mb-3 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#111827] border border-white/[0.08] text-xs font-medium text-slate-300">
          <span className="text-[11px] uppercase tracking-[0.14em] text-blue-300 font-semibold">
            Academic Suite
          </span>
        </div>

        {/* School / Brand Heading */}
        <div className="mb-6 flex flex-col items-center text-center px-3 max-w-md select-none">
          <h1 className="font-display font-bold text-xl sm:text-2xl md:text-[26px] tracking-tight text-[#F8FAFC] leading-tight">
            {displayedSchoolName}
          </h1>
          {displayedSchoolMotto && (
            <p className="text-xs sm:text-sm text-slate-400 mt-1.5 tracking-wide line-clamp-2 max-w-sm">
              &ldquo;{displayedSchoolMotto}&rdquo;
            </p>
          )}
        </div>

        {/* Glowing Glassmorphism Medallion with Smooth Circular SVG Progress Ring */}
        <div className="relative flex items-center justify-center select-none my-1">
          {/* Soft Ambient Halo */}
          <div
            className={`absolute rounded-full pointer-events-none transition-all duration-500 ${
              isHolding
                ? "w-[196px] h-[196px] sm:w-[224px] sm:h-[224px] bg-blue-500/20 blur-2xl scale-105"
                : "w-[172px] h-[172px] sm:w-[198px] sm:h-[198px] bg-blue-500/10 blur-xl"
            }`}
          />

          <button
            type="button"
            onMouseDown={startHold}
            onMouseUp={endHold}
            onMouseLeave={endHold}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={handleTouchCancel}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              return false;
            }}
            onCopy={(e) => {
              e.preventDefault();
              e.stopPropagation();
              return false;
            }}
            onSelect={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            className={`group relative flex items-center justify-center rounded-full cursor-pointer focus:outline-none transition-transform duration-300 w-[156px] h-[156px] sm:w-[180px] sm:h-[180px] bg-[#111827]/85 backdrop-blur-2xl border border-white/[0.1] select-none intro-unselectable ${
              isHolding ? "scale-[1.03]" : "scale-100 hover:scale-[1.015]"
            }`}
            style={{
              WebkitTouchCallout: "none",
              WebkitUserSelect: "none",
              KhtmlUserSelect: "none",
              MozUserSelect: "none",
              msUserSelect: "none",
              userSelect: "none",
              WebkitTapHighlightColor: "transparent",
              touchAction: "none",
              boxShadow: isHolding
                ? "0 0 42px rgba(37, 99, 235, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.14)"
                : "0 18px 40px -12px rgba(0, 0, 0, 0.75), 0 0 28px rgba(37, 99, 235, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.08)",
            }}
            aria-label="Press and hold the medallion to enter website"
          >
            {/* Glass Inner Surface */}
            <div className="absolute inset-2 rounded-full bg-gradient-to-b from-white/[0.04] to-transparent pointer-events-none" />

            {/* Smooth Circular Progress Ring */}
            <svg
              viewBox="0 0 200 200"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="absolute inset-0 w-full h-full pointer-events-none select-none z-10"
            >
              <defs>
                <linearGradient id="medallionTrackGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="rgba(255,255,255,0.14)" />
                  <stop offset="100%" stopColor="rgba(59,130,246,0.28)" />
                </linearGradient>
                <linearGradient id="medallionProgressGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#60A5FA" />
                  <stop offset="50%" stopColor="#2563EB" />
                  <stop offset="100%" stopColor="#10B981" />
                </linearGradient>
              </defs>

              {/* Base Hairline Track */}
              <circle
                cx="100"
                cy="100"
                r="92"
                stroke="url(#medallionTrackGrad)"
                strokeWidth="2"
                fill="none"
              />

              {/* Active Smooth Progress Ring */}
              {holdProgress > 0 && (
                <circle
                  cx="100"
                  cy="100"
                  r="92"
                  stroke="url(#medallionProgressGrad)"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  fill="none"
                  strokeDasharray="578.05"
                  strokeDashoffset={578.05 - (holdProgress / 100) * 578.05}
                  transform="rotate(-90 100 100)"
                  style={{
                    filter: "drop-shadow(0 0 8px rgba(37, 99, 235, 0.7))",
                  }}
                />
              )}
            </svg>

            {/* Centered Emblem Image */}
            <div className="relative z-20 flex items-center justify-center w-[74%] h-[74%] rounded-full select-none pointer-events-none">
              <div className="relative flex items-center justify-center w-full h-full rounded-full overflow-hidden bg-[#0B0F19] border border-white/[0.12] shadow-inner aspect-square">
                <img
                  src={
                    (activeSchool?.schoolLogo && activeSchool.schoolLogo.trim()) ||
                    (schoolLogo && schoolLogo.trim()) ||
                    "/assets/website_logo_square.jpg"
                  }
                  alt={displayedSchoolName || "Website Logo"}
                  className="w-full h-full object-cover rounded-full select-none pointer-events-none transition-transform duration-300"
                  style={{
                    transform: isHolding ? "scale(1.06)" : "scale(1)",
                  }}
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = "/assets/website_logo_square.jpg";
                  }}
                />
              </div>
            </div>
          </button>
        </div>

        {/* Hold Hint & Minimal Linear Progress Status */}
        <div className="mt-5 flex flex-col items-center text-center space-y-2 select-none pointer-events-none">
          <p
            className={`font-sans-ui text-xs sm:text-sm font-medium tracking-wide transition-colors duration-300 select-none ${
              isHolding ? "text-blue-300" : "text-slate-300"
            }`}
          >
            {isRegistered
              ? "Press & hold medallion to unlock portal"
              : "Sign in or register your school to continue"}
          </p>

          <div className="flex items-center gap-2 text-[11px] font-mono-code text-slate-400">
            <span className={isHolding ? "text-blue-400 font-semibold" : "text-slate-400"}>
              {isHolding
                ? isRegistered
                  ? `UNLOCKING ${Math.round(holdProgress)}%`
                  : "OPENING PORTAL..."
                : isRegistered
                ? "HOLD TOUCH / MOUSE / SPACE"
                : "REGISTRATION REQUIRED"}
            </span>
          </div>
        </div>

        {/* Single Primary Royal Blue CTA */}
        <div className="mt-6 flex flex-col items-center gap-3 w-full max-w-[300px] pointer-events-auto">
          {isRegistered && (
            <button
              type="button"
              onClick={onEnter}
              className="btn-primary-blue w-full min-h-[48px] py-3 px-5 rounded-xl font-semibold text-sm text-white flex items-center justify-center gap-2.5 cursor-pointer"
            >
              <GraduationCap className="w-4 h-4 text-white shrink-0" />
              <span>Enter to Scan Sheet</span>
              <ArrowRight className="w-4 h-4 text-white shrink-0" />
            </button>
          )}

          {!activeSchool && !isTeacherSession && onOpenAuthModal && (
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="btn-primary-blue w-full min-h-[48px] py-3 px-5 rounded-xl font-semibold text-sm text-white flex items-center justify-center gap-2.5 cursor-pointer"
            >
              <UserPlus className="w-4 h-4 text-white shrink-0" />
              <span>Register / Sign In</span>
            </button>
          )}
        </div>
      </div>

      {/* Sleek, Understated Footer Attribution */}
      <footer className="relative z-10 pt-4 pb-1 flex items-center justify-center select-none">
        <div className="px-3.5 py-1.5 rounded-full border border-white/[0.07] bg-[#111827]/60 backdrop-blur-md flex items-center justify-center text-center">
          <span className="text-[11px] font-sans-ui tracking-wide text-slate-400">
            Powered by{" "}
            <strong className="text-slate-200 font-semibold tracking-normal">
              Fav Li$ Noble tech company
            </strong>
          </span>
        </div>
      </footer>
    </div>
  );
};
