import React, { useState, useEffect } from "react";
import { Palette, Check, Sun, Moon, Type, Sparkles, X } from "lucide-react";
import type { ThemePaletteId, FontFamilyId, ThemeMode, AppThemeConfig } from "../types";

interface ThemeSwitcherProps {
  themeConfig: AppThemeConfig;
  onThemeChange: (newConfig: AppThemeConfig) => void;
}

const PALETTES: Array<{
  id: ThemePaletteId;
  name: string;
  color: string;
  accent: string;
  desc: string;
}> = [
  {
    id: "linkedin",
    name: "Royal Blue",
    color: "#2563EB",
    accent: "#60A5FA",
    desc: "Clean Midnight Slate & Royal Blue SaaS palette",
  },
  {
    id: "emerald",
    name: "Emerald Slate",
    color: "#059669",
    accent: "#34D399",
    desc: "High-contrast academic emerald accent palette",
  },
  {
    id: "gold",
    name: "Sapphire Cobalt",
    color: "#2563EB",
    accent: "#93C5FD",
    desc: "Classic high-contrast midnight and cobalt accents",
  },
  {
    id: "crimson",
    name: "Academic Blue",
    color: "#1D4ED8",
    accent: "#60A5FA",
    desc: "Crisp institutional navy and blue palette",
  },
  {
    id: "indigo",
    name: "Scholastic Indigo",
    color: "#4F46E5",
    accent: "#818CF8",
    desc: "Modern indigo and slate education palette",
  },
];

const FONTS: Array<{
  id: FontFamilyId;
  name: string;
  style: string;
  preview: string;
}> = [
  {
    id: "sans",
    name: "Executive Inter Sans",
    style: "font-theme-sans",
    preview: "Clean, legible modern UI typography",
  },
  {
    id: "serif",
    name: "Academic Plus Jakarta",
    style: "font-theme-serif",
    preview: "Crisp collegiate geometric sans-serif",
  },
  {
    id: "display",
    name: "Modern Display Sans",
    style: "font-theme-display",
    preview: "Contemporary Plus Jakarta headings",
  },
  {
    id: "mono",
    name: "Ledger Tabular Mono",
    style: "font-theme-mono",
    preview: "Precision accounting & grading digits",
  },
];

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({
  themeConfig,
  onThemeChange,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);

  const currentPalette = PALETTES.find((p) => p.id === themeConfig.palette) || PALETTES[0];
  const currentFont = FONTS.find((f) => f.id === themeConfig.fontFamily) || FONTS[0];

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  // Lock body scroll while modal is open
  useEffect(() => {
    if (isOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isOpen]);

  return (
    <>
      {/* Trigger Button in Header */}
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="btn-secondary-outline min-h-[34px] sm:min-h-[36px] px-2 sm:px-2.5 py-1.5 rounded-lg flex items-center gap-1 sm:gap-1.5 text-xs shrink-0"
        title="Change colors, fonts and visual style"
        aria-label="Color and Themes"
      >
        <div
          className="w-3 h-3 rounded-full ring-1 ring-white/30 shrink-0"
          style={{ backgroundColor: currentPalette.color }}
        />
        <span className="hidden 2xl:inline-block text-xs font-medium truncate max-w-[90px]">
          {currentPalette.name}
        </span>
        <Palette className="w-3.5 h-3.5 text-blue-400 shrink-0" />
      </button>

      {/* Centered, Non-Overflowing Responsive Theme Modal */}
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsOpen(false);
            }
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Color and Themes Selector"
        >
          <div
            className="relative w-full max-w-lg rounded-2xl bg-[#111827] border border-white/10 shadow-2xl flex flex-col my-auto max-h-[90vh] overflow-hidden text-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-white/10 p-4 sm:p-5 bg-[#111827] shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-8 h-8 rounded-xl border border-white/15 flex items-center justify-center shrink-0"
                  style={{ backgroundColor: currentPalette.color }}
                >
                  <Palette className="w-4 h-4 text-white" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-white truncate">
                    Color Palettes &amp; Visual Themes
                  </h3>
                  <p className="text-xs text-slate-400 truncate">
                    Customize your portal display mode, accent, and typography
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="btn-secondary-outline p-2 rounded-lg shrink-0 ml-2"
                aria-label="Close theme modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Modal Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 overscroll-contain">
              {/* 1. Surface Appearance (Cohesive Midnight Slate) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-blue-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-blue-400" />
                    <span>1. Display Surface</span>
                  </span>
                  <span className="text-xs text-slate-400 font-mono-code">
                    Midnight Slate
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-blue-600/15 border border-blue-500 flex items-center justify-between gap-2 text-xs font-semibold text-blue-100">
                  <div className="flex items-center gap-2">
                    <Moon className="w-4 h-4 text-blue-400 shrink-0" />
                    <span>Midnight Slate Executive Workspace</span>
                  </div>
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                </div>
              </div>

              {/* 2. Color Palettes */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-blue-300 flex items-center gap-1.5">
                    <Palette className="w-3.5 h-3.5 text-blue-400" />
                    <span>2. Accent Palette</span>
                  </span>
                  <span className="text-xs text-slate-400 font-mono-code tabular-nums">
                    {PALETTES.length} Presets
                  </span>
                </div>

                <div className="space-y-2">
                  {PALETTES.map((pal) => {
                    const isSelected = themeConfig.palette === pal.id;
                    return (
                      <button
                        key={pal.id}
                        type="button"
                        onClick={() => onThemeChange({ ...themeConfig, palette: pal.id })}
                        className={`w-full p-3 rounded-xl border flex items-center justify-between transition-all cursor-pointer text-left ${
                          isSelected
                            ? "bg-blue-600/15 border-blue-500 text-white"
                            : "bg-[#0B0F19] border-slate-700 hover:border-slate-500 text-slate-300"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="w-7 h-7 rounded-full ring-2 ring-white/25 shrink-0 flex items-center justify-center"
                            style={{ backgroundColor: pal.color }}
                          >
                            <div
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: pal.accent }}
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-semibold leading-tight truncate text-white">
                              {pal.name}
                            </div>
                            <div className="text-xs text-slate-400 line-clamp-1 mt-0.5">
                              {pal.desc}
                            </div>
                          </div>
                        </div>

                        {isSelected && (
                          <div className="w-6 h-6 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center shrink-0 ml-2">
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Font Style Selection */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-blue-300 flex items-center gap-1.5">
                    <Type className="w-3.5 h-3.5 text-blue-400" />
                    <span>3. Typography</span>
                  </span>
                  <span className="text-xs text-slate-400">
                    {currentFont.name}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {FONTS.map((font) => {
                    const isSelected = themeConfig.fontFamily === font.id;
                    return (
                      <button
                        key={font.id}
                        type="button"
                        onClick={() => onThemeChange({ ...themeConfig, fontFamily: font.id })}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          isSelected
                            ? "bg-blue-600/15 border-blue-500 text-white"
                            : "bg-[#0B0F19] border-slate-700 text-slate-300 hover:text-white hover:border-slate-500"
                        } ${font.style}`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <div className="text-xs font-semibold leading-tight truncate">
                            {font.name}
                          </div>
                          {isSelected && (
                            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate mt-1">
                          {font.preview}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-[#0B0F19] border-t border-white/10 flex items-center justify-between gap-3 shrink-0">
              <div className="text-xs text-slate-400 truncate hidden xs:block">
                Theme: <strong className="text-blue-300 font-semibold">{currentPalette.name}</strong> •{" "}
                <span className="text-slate-300">Midnight Slate</span>
              </div>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="btn-primary-blue w-full xs:w-auto h-10 px-5 rounded-lg text-xs ml-auto"
              >
                Done / Apply
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
