import React, { useMemo } from "react";

// Realistic SVGs for School Items:
// 1. Real Book
// 2. Real School Bag
// 3. Real Pencil
// 4. Real Pen
// 5. Real Marker

export const RealBookSvg: React.FC<{ className?: string }> = ({ className = "" }) => (
  <svg
    viewBox="0 0 40 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    style={{ filter: "drop-shadow(0 4px 6px rgba(0,0,0,0.45))" }}
  >
    <defs>
      <linearGradient id="bookCoverGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#1E3A8A" />
        <stop offset="40%" stopColor="#172554" />
        <stop offset="100%" stopColor="#0F172A" />
      </linearGradient>
      <linearGradient id="bookSpineGrad" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#3B82F6" />
        <stop offset="50%" stopColor="#1D4ED8" />
        <stop offset="100%" stopColor="#1E3A8A" />
      </linearGradient>
      <linearGradient id="pageEdgeGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#FFFDF7" />
        <stop offset="50%" stopColor="#F5EEDB" />
        <stop offset="100%" stopColor="#E2D6BC" />
      </linearGradient>
      <linearGradient id="ribbonGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#EF4444" />
        <stop offset="100%" stopColor="#991B1B" />
      </linearGradient>
    </defs>
    {/* Book Pages Block (Depth) */}
    <path
      d="M7 6 L33 4 L38 38 L10 42 Z"
      fill="url(#pageEdgeGrad)"
      stroke="#D6C7A1"
      strokeWidth="0.75"
    />
    {/* Page Lines simulation on bottom and right */}
    <line x1="33" y1="6" x2="38" y2="38" stroke="#C4B58D" strokeWidth="0.5" strokeDasharray="1.5 1" />
    <line x1="10" y1="41" x2="37" y2="38" stroke="#C4B58D" strokeWidth="0.5" strokeDasharray="2 1" />

    {/* Hardcover Front */}
    <path
      d="M5 4 C5 4, 18 3, 34 2 C35.5 2 36 3 36 4.5 L34 39 C34 40.5 33 41 31.5 41 L5 41 Z"
      fill="url(#bookCoverGrad)"
      stroke="#60A5FA"
      strokeWidth="0.75"
    />

    {/* Gold Crest & Corner Accents on Cover */}
    <rect x="9" y="8" width="21" height="27" rx="1.5" fill="none" stroke="#D4AF37" strokeWidth="0.75" strokeOpacity="0.8" />
    <rect x="11" y="10" width="17" height="23" rx="1" fill="none" stroke="#D4AF37" strokeWidth="0.4" strokeOpacity="0.6" />
    {/* Center Gold Emblem */}
    <circle cx="19.5" cy="21.5" r="4" fill="#D4AF37" fillOpacity="0.2" stroke="#D4AF37" strokeWidth="0.75" />
    <polygon points="19.5,19 21,22.5 18,22.5" fill="#D4AF37" />

    {/* Book Spine with Curved Volume */}
    <path
      d="M3 3 C4.5 3 6 4 6 5 L6 41 C6 42 4.5 43 3 43 C2 43 1 42 1 41 L1 5 C1 4 2 3 3 3 Z"
      fill="url(#bookSpineGrad)"
      stroke="#93C5FD"
      strokeWidth="0.5"
    />
    {/* Spine Gold Foil Ribs */}
    <line x1="1.5" y1="10" x2="5.5" y2="10" stroke="#F3E5AB" strokeWidth="0.8" />
    <line x1="1.5" y1="18" x2="5.5" y2="18" stroke="#F3E5AB" strokeWidth="0.8" />
    <line x1="1.5" y1="26" x2="5.5" y2="26" stroke="#F3E5AB" strokeWidth="0.8" />
    <line x1="1.5" y1="34" x2="5.5" y2="34" stroke="#F3E5AB" strokeWidth="0.8" />

    {/* Satin Bookmark Ribbon */}
    <path
      d="M20 4 C20 4 22 18 21 28 C20.5 34 23 44 23 46 L26 43 L28 47 C27 41 24 33 23 26 Z"
      fill="url(#ribbonGrad)"
      filter="drop-shadow(0 1px 2px rgba(0,0,0,0.5))"
    />
  </svg>
);

export const RealSchoolBagSvg: React.FC<{ className?: string }> = ({ className = "" }) => (
  <svg
    viewBox="0 0 42 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    style={{ filter: "drop-shadow(0 4px 6px rgba(0,0,0,0.45))" }}
  >
    <defs>
      <linearGradient id="bagBodyGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#1E293B" />
        <stop offset="45%" stopColor="#0F172A" />
        <stop offset="100%" stopColor="#020617" />
      </linearGradient>
      <linearGradient id="bagTrimGrad" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#D4AF37" />
        <stop offset="50%" stopColor="#F59E0B" />
        <stop offset="100%" stopColor="#B45309" />
      </linearGradient>
      <linearGradient id="pocketGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#334155" />
        <stop offset="100%" stopColor="#1E293B" />
      </linearGradient>
    </defs>

    {/* Shoulder Straps Behind */}
    <path
      d="M10 10 C6 14 5 24 7 34"
      stroke="#475569"
      strokeWidth="2.5"
      strokeLinecap="round"
    />
    <path
      d="M32 10 C36 14 37 24 35 34"
      stroke="#475569"
      strokeWidth="2.5"
      strokeLinecap="round"
    />

    {/* Top Grab Handle */}
    <path
      d="M15 9 C15 4 27 4 27 9"
      fill="none"
      stroke="url(#bagTrimGrad)"
      strokeWidth="2"
      strokeLinecap="round"
    />

    {/* Main Backpack Body */}
    <rect
      x="8"
      y="8"
      width="26"
      height="34"
      rx="7"
      fill="url(#bagBodyGrad)"
      stroke="#38BDF8"
      strokeWidth="0.75"
      strokeOpacity="0.4"
    />

    {/* Main Curved Zipper Line */}
    <path
      d="M10 16 C10 12 16 11 21 11 C26 11 32 12 32 16"
      fill="none"
      stroke="#E2E8F0"
      strokeWidth="1"
      strokeDasharray="1.5 1"
    />
    {/* Brass Zipper Pulls */}
    <circle cx="21" cy="11" r="1.2" fill="#D4AF37" />
    <path d="M21 12.2 L21 15" stroke="#D4AF37" strokeWidth="1" />

    {/* Front Accessory Pocket */}
    <rect
      x="11"
      y="22"
      width="20"
      height="17"
      rx="4"
      fill="url(#pocketGrad)"
      stroke="#475569"
      strokeWidth="0.75"
    />
    {/* Front Pocket Zipper */}
    <path d="M12 25 L30 25" stroke="#CBD5E1" strokeWidth="0.8" strokeDasharray="1.5 1" />
    <circle cx="27" cy="25" r="1" fill="#D4AF37" />

    {/* Diamond Leather Lash Tab ("Pig Snout") */}
    <polygon points="21,28 24,31 21,34 18,31" fill="#D4AF37" />
    <circle cx="20" cy="31" r="0.6" fill="#1E293B" />
    <circle cx="22" cy="31" r="0.6" fill="#1E293B" />

    {/* Side Mesh Water Bottle Pocket */}
    <path
      d="M8 26 C6 27 6 36 8 38"
      stroke="#0284C7"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    {/* Mini Water Bottle protruding */}
    <rect x="5.5" y="22" width="3" height="7" rx="1" fill="#38BDF8" opacity="0.8" />
    <rect x="6.5" y="20.5" width="1" height="1.5" fill="#E0F2FE" />
  </svg>
);

export const RealPencilSvg: React.FC<{ className?: string }> = ({ className = "" }) => (
  <svg
    viewBox="0 0 16 52"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    style={{ filter: "drop-shadow(0 3px 5px rgba(0,0,0,0.45))" }}
  >
    <defs>
      <linearGradient id="pencilYellow" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#F59E0B" />
        <stop offset="35%" stopColor="#FBBF24" />
        <stop offset="65%" stopColor="#FDE68A" />
        <stop offset="100%" stopColor="#D97706" />
      </linearGradient>
      <linearGradient id="ferruleBrass" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#CA8A04" />
        <stop offset="50%" stopColor="#FEF08A" />
        <stop offset="100%" stopColor="#A16207" />
      </linearGradient>
      <linearGradient id="eraserPink" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#F472B6" />
        <stop offset="50%" stopColor="#FBCFE8" />
        <stop offset="100%" stopColor="#DB2777" />
      </linearGradient>
      <linearGradient id="cedarWood" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#D4A373" />
        <stop offset="50%" stopColor="#FAEDCD" />
        <stop offset="100%" stopColor="#BC6C25" />
      </linearGradient>
    </defs>

    {/* Pink Rubber Eraser */}
    <path
      d="M4.5 5 C4.5 2 11.5 2 11.5 5 L11.5 9 L4.5 9 Z"
      fill="url(#eraserPink)"
    />

    {/* Metal Ferrule with Ring Grooves */}
    <rect x="4" y="9" width="8" height="7" fill="url(#ferruleBrass)" rx="0.5" />
    <line x1="4" y1="11" x2="12" y2="11" stroke="#713F12" strokeWidth="0.6" />
    <line x1="4" y1="13.5" x2="12" y2="13.5" stroke="#713F12" strokeWidth="0.6" />

    {/* Hexagonal Lacquered Yellow Body */}
    <rect x="4.5" y="16" width="7" height="24" fill="url(#pencilYellow)" />
    {/* Hex Facet Divider Lines */}
    <line x1="6.8" y1="16" x2="6.8" y2="40" stroke="#B45309" strokeWidth="0.4" />
    <line x1="9.2" y1="16" x2="9.2" y2="40" stroke="#FEF3C7" strokeWidth="0.4" />

    {/* Green Brand Imprint Band */}
    <rect x="4.5" y="24" width="7" height="3" fill="#065F46" />
    <text x="5.5" y="26.3" fontSize="2.2" fill="#FDE68A" fontWeight="bold">HB</text>

    {/* Sharpened Cedar Wood Cone */}
    <polygon points="4.5,40 11.5,40 8,49" fill="url(#cedarWood)" />
    {/* Scalloped wood cut border */}
    <path d="M4.5 40 Q6 41 8 40 Q10 41 11.5 40" fill="none" stroke="#9A3412" strokeWidth="0.5" />

    {/* Graphite Lead Point */}
    <polygon points="7,46 9,46 8,50.5" fill="#1E293B" />
    <circle cx="8" cy="50.5" r="0.5" fill="#0F172A" />
  </svg>
);

export const RealPenSvg: React.FC<{ className?: string }> = ({ className = "" }) => (
  <svg
    viewBox="0 0 16 52"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    style={{ filter: "drop-shadow(0 3px 5px rgba(0,0,0,0.45))" }}
  >
    <defs>
      <linearGradient id="penBarrel" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#1E40AF" />
        <stop offset="35%" stopColor="#3B82F6" />
        <stop offset="70%" stopColor="#60A5FA" />
        <stop offset="100%" stopColor="#1D4ED8" />
      </linearGradient>
      <linearGradient id="chromeMetal" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#94A3B8" />
        <stop offset="40%" stopColor="#FFFFFF" />
        <stop offset="70%" stopColor="#E2E8F0" />
        <stop offset="100%" stopColor="#64748B" />
      </linearGradient>
      <linearGradient id="penGrip" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#0F172A" />
        <stop offset="50%" stopColor="#334155" />
        <stop offset="100%" stopColor="#0F172A" />
      </linearGradient>
    </defs>

    {/* Click Push Button (Plunger) */}
    <rect x="6.5" y="2" width="3" height="4" rx="0.75" fill="url(#chromeMetal)" />

    {/* Top Cap Ring */}
    <rect x="5.5" y="6" width="5" height="2" fill="url(#chromeMetal)" />

    {/* Polished Metal Pocket Clip */}
    <path
      d="M5.5 7 L3.5 8 L3 24 C3 25.5 4.5 25.5 5 24"
      stroke="url(#chromeMetal)"
      strokeWidth="1.2"
      fill="none"
      strokeLinecap="round"
    />
    <circle cx="4.5" cy="24" r="1" fill="url(#chromeMetal)" />

    {/* Main Glossy Body */}
    <rect x="5" y="8" width="6" height="23" fill="url(#penBarrel)" rx="0.5" />
    {/* Ink Level Window */}
    <rect x="7" y="14" width="2" height="10" rx="1" fill="#0C4A6E" stroke="#7DD3FC" strokeWidth="0.3" opacity="0.8" />

    {/* Chrome Joint Ring */}
    <rect x="5" y="31" width="6" height="1.5" fill="url(#chromeMetal)" />

    {/* Contoured Ergonomic Rubber Grip with Ridges */}
    <rect x="5.2" y="32.5" width="5.6" height="11" fill="url(#penGrip)" rx="0.5" />
    <line x1="5.2" y1="35" x2="10.8" y2="35" stroke="#475569" strokeWidth="0.5" />
    <line x1="5.2" y1="38" x2="10.8" y2="38" stroke="#475569" strokeWidth="0.5" />
    <line x1="5.2" y1="41" x2="10.8" y2="41" stroke="#475569" strokeWidth="0.5" />

    {/* Chrome Tapered Nose Cone */}
    <polygon points="5.2,43.5 10.8,43.5 8.8,49.5 7.2,49.5" fill="url(#chromeMetal)" />

    {/* Tungsten Carbide Ball Tip */}
    <rect x="7.4" y="49.5" width="1.2" height="1.8" fill="#475569" />
    <circle cx="8" cy="51.3" r="0.6" fill="#0284C7" />
  </svg>
);

export const RealMarkerSvg: React.FC<{ className?: string }> = ({ className = "" }) => (
  <svg
    viewBox="0 0 18 52"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    style={{ filter: "drop-shadow(0 3px 5px rgba(0,0,0,0.45))" }}
  >
    <defs>
      <linearGradient id="markerNeon" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#10B981" />
        <stop offset="35%" stopColor="#34D399" />
        <stop offset="70%" stopColor="#A7F3D0" />
        <stop offset="100%" stopColor="#059669" />
      </linearGradient>
      <linearGradient id="markerCap" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#065F46" />
        <stop offset="40%" stopColor="#059669" />
        <stop offset="100%" stopColor="#022C22" />
      </linearGradient>
    </defs>

    {/* Back Cap Plug */}
    <rect x="5" y="2" width="8" height="4" rx="1.5" fill="url(#markerCap)" />

    {/* Wide Cylindrical Barrel */}
    <rect x="4.5" y="6" width="9" height="28" rx="1.5" fill="url(#markerNeon)" />
    {/* Shiny Plastic Specular Reflection Strip */}
    <rect x="10" y="7" width="1.5" height="26" fill="#FFFFFF" opacity="0.35" rx="0.5" />

    {/* Printed Graphic Label on Marker */}
    <rect x="4.5" y="14" width="9" height="11" fill="#111827" />
    <text x="5.5" y="19" fontSize="2.8" fill="#34D399" fontWeight="bold">CHISEL</text>
    <text x="5.5" y="23" fontSize="2" fill="#E5E7EB">1-5mm</text>

    {/* Collar / Shoulder */}
    <polygon points="4.5,34 13.5,34 12,38 6,38" fill="url(#markerCap)" />

    {/* Nib Neck */}
    <rect x="6.8" y="38" width="4.4" height="4" fill="#E5E7EB" stroke="#9CA3AF" strokeWidth="0.5" />

    {/* Angled Chisel Felt Tip (Realistic Slanted Highlighter Nib) */}
    <polygon points="7,42 11,42 11,48 7,45" fill="#10B981" stroke="#047857" strokeWidth="0.4" />
    {/* Chisel Writing Edge Highlight */}
    <line x1="7" y1="45" x2="11" y2="48" stroke="#6EE7B7" strokeWidth="0.8" strokeLinecap="round" />
  </svg>
);

// Particle Configuration
interface SchoolItemParticle {
  id: number;
  type: "bag" | "pencil" | "pen" | "marker" | "book";
  leftPercent: number; // 2% to 96%
  sizePx: number; // small: 22px to 36px
  durationSec: number; // gentle fall: 14s to 24s
  delaySec: number; // randomized start stagger
  swayType: 1 | 2 | 3;
  initialRotateDeg: number;
  opacity: number;
}

export const FallingSchoolItems: React.FC = () => {
  // 26 gently falling items distributed evenly across viewport width
  // Pure CSS keyframes, zero JS loops, zero memory leaks, GPU composited = ZERO LAG
  const particles = useMemo<SchoolItemParticle[]>(() => {
    const types: SchoolItemParticle["type"][] = ["book", "bag", "pencil", "pen", "marker"];
    const count = 26;

    return Array.from({ length: count }, (_, i) => {
      const type = types[i % types.length];
      // Even horizontal spread with jitter to prevent clumping
      const baseCol = (i / count) * 94 + 3;
      const jitter = ((i * 13) % 9) - 4;
      const leftPercent = Math.max(2, Math.min(96, baseCol + jitter));

      // Increased sizes (22px - 32px) so items are clearly visible, elegant, and float gently
      const sizePx = 22 + (i % 4) * 2.8;
      // Extra serene, slow floating duration (26s to 42s) so items drift gently down
      const durationSec = 26 + ((i * 5) % 17);
      // Staggered delays so they are smoothly dispersed across the screen from start
      const delaySec = -((i * 3.7) % 36);
      const swayType = ((i % 3) + 1) as 1 | 2 | 3;
      const initialRotateDeg = ((i * 23) % 40) - 20;
      const opacity = 0.45 + ((i % 4) * 0.06); // clear, luminous ambient items

      return {
        id: i,
        type,
        leftPercent,
        sizePx,
        durationSec,
        delaySec,
        swayType,
        initialRotateDeg,
        opacity,
      };
    });
  }, []);

  const renderItem = (type: SchoolItemParticle["type"], size: number) => {
    switch (type) {
      case "book":
        return <RealBookSvg className="w-full h-full" />;
      case "bag":
        return <RealSchoolBagSvg className="w-full h-full" />;
      case "pencil":
        return <RealPencilSvg className="w-full h-full" />;
      case "pen":
        return <RealPenSvg className="w-full h-full" />;
      case "marker":
        return <RealMarkerSvg className="w-full h-full" />;
    }
  };

  return (
    <div
      className="absolute inset-0 overflow-hidden pointer-events-none select-none z-10 intro-unselectable"
      aria-hidden="true"
      style={{
        WebkitTouchCallout: "none",
        WebkitUserSelect: "none",
        userSelect: "none",
      }}
    >
      <style>{`
        @keyframes gentleSchoolItemFall1 {
          0% {
            transform: translateY(-50px) translateX(0px) rotate(0deg);
            opacity: 0;
          }
          10% {
            opacity: 0.6;
          }
          30% {
            transform: translateY(30vh) translateX(10px) rotate(4deg);
          }
          60% {
            transform: translateY(60vh) translateX(-8px) rotate(-3deg);
          }
          85% {
            transform: translateY(85vh) translateX(6px) rotate(3deg);
          }
          95% {
            opacity: 0.6;
          }
          100% {
            transform: translateY(105vh) translateX(-4px) rotate(-2deg);
            opacity: 0;
          }
        }

        @keyframes gentleSchoolItemFall2 {
          0% {
            transform: translateY(-50px) translateX(0px) rotate(-4deg);
            opacity: 0;
          }
          10% {
            opacity: 0.6;
          }
          35% {
            transform: translateY(35vh) translateX(-10px) rotate(5deg);
          }
          65% {
            transform: translateY(65vh) translateX(9px) rotate(-4deg);
          }
          85% {
            transform: translateY(85vh) translateX(-6px) rotate(3deg);
          }
          95% {
            opacity: 0.6;
          }
          100% {
            transform: translateY(105vh) translateX(5px) rotate(-2deg);
            opacity: 0;
          }
        }

        @keyframes gentleSchoolItemFall3 {
          0% {
            transform: translateY(-50px) translateX(0px) rotate(4deg);
            opacity: 0;
          }
          10% {
            opacity: 0.6;
          }
          30% {
            transform: translateY(30vh) translateX(8px) rotate(-5deg);
          }
          55% {
            transform: translateY(55vh) translateX(-9px) rotate(4deg);
          }
          80% {
            transform: translateY(80vh) translateX(7px) rotate(-3deg);
          }
          95% {
            opacity: 0.6;
          }
          100% {
            transform: translateY(105vh) translateX(-5px) rotate(2deg);
            opacity: 0;
          }
        }
      `}</style>
      {particles.map((p) => {
        const animationName = `gentleSchoolItemFall${p.swayType}`;
        return (
          <div
            key={p.id}
            className="absolute top-0 will-change-transform"
            style={{
              left: `${p.leftPercent}%`,
              width: `${p.sizePx}px`,
              height: `${p.sizePx * 1.25}px`,
              opacity: p.opacity,
              animationName,
              animationDuration: `${p.durationSec}s`,
              animationTimingFunction: "linear",
              animationIterationCount: "infinite",
              animationDelay: `${p.delaySec}s`,
            }}
          >
            <div
              style={{
                transform: `rotate(${p.initialRotateDeg}deg)`,
                width: "100%",
                height: "100%",
              }}
            >
              {renderItem(p.type, p.sizePx)}
            </div>
          </div>
        );
      })}
    </div>
  );
};
