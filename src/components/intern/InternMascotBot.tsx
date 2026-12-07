import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BookOpen, Code2, GraduationCap, Moon, Sparkles } from "lucide-react";

export type MascotReaction =
  | "happy"
  | "programming"
  | "reading"
  | "student"
  | "sleeping";

interface InternMascotBotProps {
  internName?: string;
  hasTasks?: boolean;
  compact?: boolean;
  /** Duration in ms for the initial "Hello {name}" happy greeting (default 4000ms). */
  welcomeDurationMs?: number;
}

const REACTION_META: Record<
  MascotReaction,
  { label: string; caption: string; icon: React.ComponentType<{ className?: string }> }
> = {
  happy: {
    label: "Hi!",
    caption: "Ready to build something awesome today!",
    icon: Sparkles,
  },
  programming: {
    label: "Code",
    caption: "Writing clean code & shipping projects...",
    icon: Code2,
  },
  reading: {
    label: "Read",
    caption: "Reading docs & sharpening fundamentals...",
    icon: BookOpen,
  },
  student: {
    label: "Study",
    caption: "Student mode: taking notes & leveling up!",
    icon: GraduationCap,
  },
  sleeping: {
    label: "Rest",
    caption: "No tasks assigned yet — recharging batteries.",
    icon: Moon,
  },
};

const IDLE_CYCLE: MascotReaction[] = ["programming", "reading", "student", "sleeping"];

function getFirstName(fullName?: string): string {
  const cleaned = (fullName || "").trim();
  if (!cleaned) return "Intern";
  return cleaned.split(/\s+/)[0] || "Intern";
}

export function InternMascotBot({
  internName,
  hasTasks = false,
  compact = false,
  welcomeDurationMs = 4000,
}: InternMascotBotProps) {
  const firstName = getFirstName(internName);
  const [reaction, setReaction] = useState<MascotReaction>("happy");
  const [showHelloBanner, setShowHelloBanner] = useState(true);
  const [manualOverride, setManualOverride] = useState(false);

  // Show "Hello {intern name}" with happy reaction for 3-5 sec on initial load
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setShowHelloBanner(false);
      if (!manualOverride) {
        setReaction(hasTasks ? "programming" : "sleeping");
      }
    }, welcomeDurationMs);
    return () => window.clearTimeout(timer);
  }, [welcomeDurationMs, hasTasks, manualOverride]);

  // Gently cycle through programming / reading / student / sleeping when idle
  useEffect(() => {
    if (showHelloBanner || manualOverride) return;
    const interval = window.setInterval(() => {
      setReaction((prev) => {
        const idx = IDLE_CYCLE.indexOf(prev);
        return IDLE_CYCLE[(idx + 1) % IDLE_CYCLE.length];
      });
    }, 5500);
    return () => window.clearInterval(interval);
  }, [showHelloBanner, manualOverride]);

  const handleSelectReaction = (next: MascotReaction) => {
    setManualOverride(true);
    setReaction(next);
    setShowHelloBanner(next === "happy");
  };

  const meta = REACTION_META[reaction];
  const botSize = compact ? 74 : 148;

  return (
    <div
      className={`flex flex-col items-center justify-center text-center select-none ${
        compact ? "py-0" : "py-3"
      }`}
    >
      {/* Speech Bubble */}
      <div className={`${compact ? "min-h-[24px] mb-0.5" : "min-h-[34px] mb-1.5"} flex items-center justify-center`}>
        <AnimatePresence mode="wait">
          {showHelloBanner || reaction === "happy" ? (
            <motion.div
              key="hello-bubble"
              initial={{ opacity: 0, y: 6, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.94 }}
              transition={{ duration: 0.25 }}
              className={`inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 font-semibold text-amber-900 shadow-2xs ${
                compact ? "px-2 py-0.5 text-[10px]" : "px-3 py-1 text-xs"
              }`}
            >
              <Sparkles className={`${compact ? "h-2.5 w-2.5" : "h-3.5 w-3.5"} text-amber-500`} />
              <span className="truncate max-w-[110px] sm:max-w-none">Hello {firstName}!</span>
            </motion.div>
          ) : !compact ? (
            <motion.div
              key={reaction}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2 }}
              className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 bg-neutral-50 px-3 py-1 text-[11px] font-medium text-neutral-600"
            >
              <span>{meta.caption}</span>
            </motion.div>
          ) : (
            <motion.div
              key={reaction}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="inline-flex items-center gap-1 rounded-full bg-neutral-100 px-2 py-0.5 text-[9px] font-semibold text-neutral-600"
            >
              <span>{meta.label}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Animated Robot Mascot */}
      <motion.button
        type="button"
        onClick={() => {
          const all: MascotReaction[] = ["happy", "programming", "reading", "student", "sleeping"];
          const next = all[(all.indexOf(reaction) + 1) % all.length];
          handleSelectReaction(next);
        }}
        title="Click to switch bot reaction"
        animate={
          reaction === "happy"
            ? { y: [0, -7, 0], rotate: [0, -3, 3, 0] }
            : reaction === "sleeping"
            ? { y: [0, 2, 0], rotate: [0, -1, 0] }
            : { y: [0, -3, 0], rotate: [0, 1, -1, 0] }
        }
        transition={{
          duration: reaction === "happy" ? 1.1 : 3.2,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className="relative cursor-pointer focus:outline-none group"
        aria-label={`Intern assistant bot (${reaction})`}
      >
        <svg
          width={botSize}
          height={botSize}
          viewBox="0 0 180 180"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="drop-shadow-[0_10px_18px_rgba(15,23,42,0.16)]"
        >
          <defs>
            <linearGradient id="botBodyGrad" x1="90" y1="38" x2="90" y2="148" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="65%" stopColor="#EEF2F9" />
              <stop offset="100%" stopColor="#D7DFEC" />
            </linearGradient>
            <linearGradient id="botVisorGrad" x1="90" y1="62" x2="90" y2="122" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#1B2130" />
              <stop offset="100%" stopColor="#090C12" />
            </linearGradient>
            <radialGradient id="antennaGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FF8B3D" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#FF6B1A" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Student Graduation Cap (only in student mode) */}
          {reaction === "student" && (
            <g transform="translate(0, -4)">
              <polygon points="90,26 130,40 90,52 50,40" fill="#1E293B" stroke="#334155" strokeWidth="1.5" />
              <rect x="70" y="45" width="40" height="8" rx="3" fill="#0F172A" />
              <line x1="126" y1="41" x2="132" y2="56" stroke="#F59E0B" strokeWidth="2.2" strokeLinecap="round" />
              <circle cx="132" cy="58" r="3" fill="#F59E0B" />
            </g>
          )}

          {/* Antenna (hidden under grad cap if student, or glowing above) */}
          {reaction !== "student" && (
            <g>
              <motion.circle
                cx="90"
                cy="20"
                r="14"
                fill="url(#antennaGlow)"
                animate={{ scale: [0.92, 1.18, 0.92], opacity: [0.65, 1, 0.65] }}
                transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
              />
              <path d="M84 42 L96 42 L93 37 L87 37 Z" fill="#334155" />
              <line x1="90" y1="38" x2="90" y2="23" stroke="#64748B" strokeWidth="2.8" strokeLinecap="round" />
              <circle cx="90" cy="20" r="5.5" fill="#FF731D" />
              <circle cx="88.5" cy="18.3" r="1.6" fill="#FFD6B0" />
            </g>
          )}

          {/* Left & Right Ear Pods */}
          <rect x="24" y="76" width="12" height="32" rx="6" fill="#232B3B" stroke="#94A3B8" strokeWidth="1.2" />
          <circle cx="30" cy="92" r="2.6" fill="#FF731D" />
          <rect x="144" y="76" width="12" height="32" rx="6" fill="#232B3B" stroke="#94A3B8" strokeWidth="1.2" />
          <circle cx="150" cy="92" r="2.6" fill="#FF731D" />

          {/* Feet */}
          <rect x="57" y="140" width="22" height="12" rx="6" fill="#262F40" stroke="#64748B" strokeWidth="1" />
          <rect x="101" y="140" width="22" height="12" rx="6" fill="#262F40" stroke="#64748B" strokeWidth="1" />

          {/* Main Rounded-Square Body */}
          <rect
            x="34"
            y="42"
            width="112"
            height="104"
            rx="34"
            fill="url(#botBodyGrad)"
            stroke="#CBD5E1"
            strokeWidth="1.5"
          />
          {/* Top Rim Highlight */}
          <path d="M62 47 H118" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" opacity="0.85" />

          {/* Dark Visor Screen */}
          <rect x="46" y="61" width="88" height="58" rx="18" fill="url(#botVisorGrad)" stroke="#334155" strokeWidth="1.2" />

          {/* Subtle Visor Scanlines */}
          <g opacity="0.16" stroke="#94A3B8" strokeWidth="0.7">
            <line x1="50" y1="72" x2="130" y2="72" />
            <line x1="50" y1="81" x2="130" y2="81" />
            <line x1="50" y1="90" x2="130" y2="90" />
            <line x1="50" y1="99" x2="130" y2="99" />
            <line x1="50" y1="108" x2="130" y2="108" />
          </g>

          {/* === REACTION VISOR FACES === */}
          {reaction === "sleeping" && (
            <g>
              {/* Closed Curved Periwinkle Eyes */}
              <path d="M62 91 Q71 98 80 91" stroke="#8B9DFF" strokeWidth="4.2" strokeLinecap="round" fill="none" />
              <path d="M100 91 Q109 98 118 91" stroke="#8B9DFF" strokeWidth="4.2" strokeLinecap="round" fill="none" />
              {/* Floating Zzz */}
              <motion.text
                x="111"
                y="80"
                fill="#94A3B8"
                fontSize="9"
                fontWeight="700"
                fontFamily="monospace"
                animate={{ opacity: [0.3, 1, 0.3], y: [81, 77, 81] }}
                transition={{ duration: 2.2, repeat: Infinity }}
              >
                z
              </motion.text>
              <motion.text
                x="119"
                y="72"
                fill="#64748B"
                fontSize="11"
                fontWeight="700"
                fontFamily="monospace"
                animate={{ opacity: [0.2, 0.85, 0.2], y: [73, 68, 73] }}
                transition={{ duration: 2.2, delay: 0.4, repeat: Infinity }}
              >
                Z
              </motion.text>
            </g>
          )}

          {reaction === "happy" && (
            <g>
              {/* Joyful Happy Arc Eyes */}
              <path d="M62 92 Q71 80 80 92" stroke="#7DD3FC" strokeWidth="4.5" strokeLinecap="round" fill="none" />
              <path d="M100 92 Q109 80 118 92" stroke="#7DD3FC" strokeWidth="4.5" strokeLinecap="round" fill="none" />
              {/* Rosy / Warm Cheeks */}
              <ellipse cx="62" cy="103" rx="5.5" ry="2.8" fill="#FB7185" opacity="0.55" />
              <ellipse cx="118" cy="103" rx="5.5" ry="2.8" fill="#FB7185" opacity="0.55" />
              {/* Smile */}
              <path d="M84 99 Q90 106 96 99" stroke="#A5B4FC" strokeWidth="2.8" strokeLinecap="round" fill="none" />
            </g>
          )}

          {reaction === "programming" && (
            <g>
              {/* Coding Eyes + Terminal Brackets */}
              <text x="58" y="88" fill="#38BDF8" fontSize="13" fontWeight="800" fontFamily="monospace">
                &lt;/&gt;
              </text>
              <text x="97" y="87" fill="#34D399" fontSize="11" fontWeight="700" fontFamily="monospace">
                {"{js}"}
              </text>
              {/* Animated Code Line */}
              <motion.rect
                x="58"
                y="98"
                width="44"
                height="4"
                rx="2"
                fill="#818CF8"
                animate={{ width: [24, 56, 34, 60] }}
                transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
              />
              <rect x="58" y="106" width="32" height="3" rx="1.5" fill="#475569" />
            </g>
          )}

          {reaction === "reading" && (
            <g>
              {/* Focused Reading Eyes scanning left-right */}
              <motion.g
                animate={{ x: [-3, 3, -3] }}
                transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
              >
                <rect x="65" y="78" width="11" height="14" rx="5.5" fill="#A5B4FC" />
                <rect x="104" y="78" width="11" height="14" rx="5.5" fill="#A5B4FC" />
              </motion.g>
              {/* Open Book Inside Lower Visor */}
              <path d="M70 108 Q80 103 90 108 Q100 103 110 108 L110 115 Q100 111 90 115 Q80 111 70 115 Z" fill="#F8FAFC" />
              <line x1="90" y1="108" x2="90" y2="115" stroke="#64748B" strokeWidth="1.2" />
            </g>
          )}

          {reaction === "student" && (
            <g>
              {/* Sparkly Inspired Student Eyes */}
              <circle cx="71" cy="88" r="7" fill="#93C5FD" />
              <circle cx="69" cy="86" r="2.2" fill="#FFFFFF" />
              <circle cx="109" cy="88" r="7" fill="#93C5FD" />
              <circle cx="107" cy="86" r="2.2" fill="#FFFFFF" />
              <path d="M84 102 Q90 107 96 102" stroke="#FBBF24" strokeWidth="2.8" strokeLinecap="round" fill="none" />
            </g>
          )}

          {/* Chin 3-Dot Speaker Pill */}
          <rect x="74" y="128" width="32" height="9" rx="4.5" fill="#E2E8F0" stroke="#CBD5E1" strokeWidth="0.9" />
          <circle cx="82" cy="132.5" r="1.7" fill="#64748B" />
          <circle cx="90" cy="132.5" r="1.7" fill="#64748B" />
          <circle cx="98" cy="132.5" r="1.7" fill="#64748B" />
        </svg>
      </motion.button>

      {/* Reaction Switcher Pills */}
      {!compact && (
        <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
          {(["happy", "programming", "reading", "student", "sleeping"] as MascotReaction[]).map(
            (key) => {
              const Icon = REACTION_META[key].icon;
              const active = reaction === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleSelectReaction(key)}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? "bg-neutral-900 text-white"
                      : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200"
                  }`}
                >
                  <Icon className="h-2.5 w-2.5" />
                  {REACTION_META[key].label}
                </button>
              );
            }
          )}
        </div>
      )}
    </div>
  );
}
