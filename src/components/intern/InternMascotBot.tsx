import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Sparkles } from "lucide-react";
import { BoopBotMascot } from "@/components/site/BoopBotMascot";

interface InternMascotBotProps {
  internName?: string;
  compact?: boolean;
  /** Duration in ms for the initial "Hello {name}" happy greeting (default 4000ms). */
  welcomeDurationMs?: number;
}

function getFirstName(fullName?: string): string {
  const cleaned = (fullName || "").trim();
  if (!cleaned) return "Intern";
  return cleaned.split(/\s+/)[0] || "Intern";
}

let lastSpokenAt = 0;

function speakBabyGreeting(firstName: string, onBlocked?: () => void) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const utter = new SpeechSynthesisUtterance(`Hello ${firstName}!`);
    utter.pitch = 1.88;
    utter.rate = 1.08;
    utter.volume = 0.9;

    const voices = synth.getVoices?.() || [];
    const preferred =
      voices.find((v) =>
        /samantha|victoria|zira|karen|tessa|google uk english female|google us english/i.test(v.name)
      ) || voices.find((v) => /^en/i.test(v.lang));
    if (preferred) utter.voice = preferred;

    let started = false;
    utter.onstart = () => {
      started = true;
    };
    utter.onerror = () => {
      if (!started) onBlocked?.();
    };

    synth.speak(utter);

    // If browser autoplay policy blocked speech before a user gesture, retry on first tap/key
    if (onBlocked) {
      window.setTimeout(() => {
        if (!started && !synth.speaking && !synth.pending) {
          onBlocked();
        }
      }, 250);
    }
  } catch {
    onBlocked?.();
  }
}

export function InternMascotBot({
  internName,
  compact = false,
  welcomeDurationMs = 4000,
}: InternMascotBotProps) {
  const firstName = getFirstName(internName);
  const [showHello, setShowHello] = useState(true);

  useEffect(() => {
    let cleanupGesture: (() => void) | undefined;

    if (firstName && firstName !== "Intern") {
      const now = Date.now();
      // 1.5s debounce prevents mobile + desktop instances from double-speaking on the same mount,
      // while still speaking fresh every time the user opens the Intern Panel.
      if (now - lastSpokenAt > 1500) {
        lastSpokenAt = now;
        const attachUnlock = () => {
          if (cleanupGesture) return;
          const unlock = () => {
            cleanupGesture?.();
            cleanupGesture = undefined;
            speakBabyGreeting(firstName);
          };
          window.addEventListener("pointerdown", unlock, { once: true });
          window.addEventListener("keydown", unlock, { once: true });
          cleanupGesture = () => {
            window.removeEventListener("pointerdown", unlock);
            window.removeEventListener("keydown", unlock);
          };
        };
        speakBabyGreeting(firstName, attachUnlock);
      }
    }

    const timer = window.setTimeout(() => {
      setShowHello(false);
    }, welcomeDurationMs);

    return () => {
      window.clearTimeout(timer);
      cleanupGesture?.();
    };
  }, [welcomeDurationMs, firstName]);

  return (
    <div
      className={`flex flex-col items-center justify-center text-center select-none ${
        compact ? "py-0" : "py-2"
      }`}
    >
      <div
        className={`${
          compact ? "min-h-[22px] mb-0.5" : "min-h-[30px] mb-1"
        } flex items-center justify-center`}
      >
        <AnimatePresence>
          {showHello && (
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
              <Sparkles
                className={`${compact ? "h-2.5 w-2.5" : "h-3.5 w-3.5"} text-amber-500`}
              />
              <span className="truncate max-w-[110px] sm:max-w-none">
                Hello {firstName}!
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div
        onClick={() => {
          setShowHello(true);
          speakBabyGreeting(firstName);
        }}
        className="cursor-pointer"
        title="Tap to hear greeting"
      >
        <BoopBotMascot
          variant="intern"
          initialHoldSec={welcomeDurationMs / 1000}
          sizeClassName={
            compact
              ? "max-w-[78px] max-h-[78px]"
              : "max-w-[175px] max-h-[175px]"
          }
        />
      </div>
    </div>
  );
}
