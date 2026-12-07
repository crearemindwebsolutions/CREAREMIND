import { useEffect, useId, useMemo, useRef } from "react";

function createSuperellipsePath(a: number, b: number, n: number, cy = 0, steps = 120): string {
  const exp = 2 / n;
  let d = "";
  for (let i = 0; i < steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const x = a * Math.sign(cosT) * Math.pow(Math.abs(cosT), exp);
    const y = cy + b * Math.sign(sinT) * Math.pow(Math.abs(sinT), exp);
    d += (i === 0 ? "M " : "L ") + x.toFixed(2) + " " + y.toFixed(2) + " ";
  }
  return d + "Z";
}

class Spring1D {
  x: number;
  v = 0;
  target: number;
  k: number;
  c: number;

  constructor(value = 0, stiffness = 180, damping = 12) {
    this.x = value;
    this.target = value;
    this.k = stiffness;
    this.c = damping;
  }

  step(dt: number) {
    const force = -this.k * (this.x - this.target) - this.c * this.v;
    this.v += force * dt;
    this.x += this.v * dt;
    return this.x;
  }

  impulse(dv: number) {
    this.v += dv;
  }
}

type ExprSpec = {
  id: string;
  color: string;
  antennaSpeed: number;
  tilt: number;
  render: (leftEl: SVGGElement, rightEl: SVGGElement, extrasEl: SVGGElement) => void;
};

const EXPRESSIONS: ExprSpec[] = [
  {
    id: "happy",
    color: "#38bdf8",
    antennaSpeed: 1.0,
    tilt: 0,
    render(leftEl, rightEl, extrasEl) {
      const arc = `<path d="M -20 6 Q 0 -18 20 6" fill="none" stroke="#38bdf8" stroke-width="7.5" stroke-linecap="round"/>`;
      leftEl.innerHTML = arc;
      rightEl.innerHTML = arc;
      extrasEl.innerHTML = `
        <ellipse cx="-56" cy="14" rx="10" ry="5" fill="#fb7185" opacity="0.45"/>
        <ellipse cx="56" cy="14" rx="10" ry="5" fill="#fb7185" opacity="0.45"/>
      `;
    },
  },
  {
    id: "neutral",
    color: "#38bdf8",
    antennaSpeed: 0.7,
    tilt: 0,
    render(leftEl, rightEl, extrasEl) {
      const eye = `
        <g>
          <rect x="-14" y="-18" width="28" height="36" rx="14" fill="#38bdf8"/>
          <circle cx="-5" cy="-8" r="4.5" fill="#e0f2fe" opacity="0.9"/>
        </g>`;
      leftEl.innerHTML = eye;
      rightEl.innerHTML = eye;
      extrasEl.innerHTML = "";
    },
  },
  {
    id: "excited",
    color: "#fde047",
    antennaSpeed: 2.2,
    tilt: 0,
    render(leftEl, rightEl, extrasEl) {
      const star = `
        <path d="M 0 -22 L 6.5 -7 L 22 -5 L 10.5 6 L 13.5 21 L 0 13.5 L -13.5 21 L -10.5 6 L -22 -5 L -6.5 -7 Z"
              fill="#fde047" stroke="#fef08a" stroke-width="1.5" stroke-linejoin="round"/>
        <circle cx="-4" cy="-5" r="3.5" fill="#ffffff"/>
      `;
      leftEl.innerHTML = star;
      rightEl.innerHTML = star;
      extrasEl.innerHTML = `
        <circle cx="0" cy="-28" r="2.5" fill="#fde047"/>
        <circle cx="-66" cy="-18" r="2" fill="#fde047"/>
        <circle cx="66" cy="-18" r="2" fill="#fde047"/>
      `;
    },
  },
  {
    id: "wink",
    color: "#38bdf8",
    antennaSpeed: 1.3,
    tilt: 4,
    render(leftEl, rightEl, extrasEl) {
      leftEl.innerHTML = `
        <rect x="-14" y="-18" width="28" height="36" rx="14" fill="#38bdf8"/>
        <circle cx="-5" cy="-8" r="4.5" fill="#e0f2fe"/>
      `;
      rightEl.innerHTML = `
        <path d="M -18 -6 L 14 2 L -18 10" fill="none" stroke="#38bdf8" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
      `;
      extrasEl.innerHTML = `<ellipse cx="54" cy="15" rx="9" ry="4.5" fill="#fb7185" opacity="0.45"/>`;
    },
  },
  {
    id: "cool",
    color: "#22d3ee",
    antennaSpeed: 0.9,
    tilt: -3,
    render(leftEl, rightEl, extrasEl) {
      leftEl.innerHTML = "";
      rightEl.innerHTML = "";
      extrasEl.innerHTML = `
        <path d="M -68 -14 L 68 -14 L 64 8 Q 52 16 36 16 L 16 16 Q 6 16 4 4 L -4 4 Q -6 16 -16 16 L -36 16 Q -52 16 -64 8 Z"
              fill="#090d16" stroke="#22d3ee" stroke-width="3.5" stroke-linejoin="round"/>
        <line x1="-54" y1="-8" x2="-36" y2="10" stroke="#67e8f9" stroke-width="3" stroke-linecap="round" opacity="0.7"/>
        <line x1="22" y1="-8" x2="40" y2="10" stroke="#67e8f9" stroke-width="3" stroke-linecap="round" opacity="0.7"/>
        <path d="M -12 24 Q 4 28 16 20" fill="none" stroke="#22d3ee" stroke-width="3.5" stroke-linecap="round"/>
      `;
    },
  },
  {
    id: "proud",
    color: "#4ade80",
    antennaSpeed: 1.8,
    tilt: 0,
    render(leftEl, rightEl, extrasEl) {
      const chevron = `<path d="M -18 8 L 0 -12 L 18 8" fill="none" stroke="#4ade80" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"/>`;
      leftEl.innerHTML = chevron;
      rightEl.innerHTML = chevron;
      extrasEl.innerHTML = `
        <path d="M -14 18 Q 0 28 14 18" fill="none" stroke="#4ade80" stroke-width="4" stroke-linecap="round"/>
        <circle cx="-62" cy="-16" r="2.5" fill="#4ade80"/>
        <circle cx="62" cy="-16" r="2.5" fill="#4ade80"/>
      `;
    },
  },
  {
    id: "love",
    color: "#fb7185",
    antennaSpeed: 1.8,
    tilt: -3,
    render(leftEl, rightEl, extrasEl) {
      const heart = `
        <path d="M 0 18 C -22 4, -24 -16, -10 -18 C -3 -19, 0 -12, 0 -12 C 0 -12, 3 -19, 10 -18 C 24 -16, 22 4, 0 18 Z"
              fill="#fb7185"/>
        <ellipse cx="-7" cy="-9" rx="3.5" ry="2" transform="rotate(-30 -7 -9)" fill="#ffe4e6" opacity="0.85"/>
      `;
      leftEl.innerHTML = heart;
      rightEl.innerHTML = heart;
      extrasEl.innerHTML = `
        <ellipse cx="-56" cy="18" rx="12" ry="5.5" fill="#f43f5e" opacity="0.55"/>
        <ellipse cx="56" cy="18" rx="12" ry="5.5" fill="#f43f5e" opacity="0.55"/>
      `;
    },
  },
  {
    id: "surprised",
    color: "#38bdf8",
    antennaSpeed: 3.0,
    tilt: 0,
    render(leftEl, rightEl, extrasEl) {
      const oEye = `
        <circle cx="0" cy="0" r="19" fill="none" stroke="#38bdf8" stroke-width="6.5"/>
        <circle cx="0" cy="0" r="6" fill="#e0f2fe"/>
      `;
      leftEl.innerHTML = oEye;
      rightEl.innerHTML = oEye;
      extrasEl.innerHTML = `<ellipse cx="0" cy="22" rx="7" ry="9" fill="none" stroke="#38bdf8" stroke-width="4"/>`;
    },
  },
  {
    id: "sleepy",
    color: "#818cf8",
    antennaSpeed: 0.3,
    tilt: -6,
    render(leftEl, rightEl, extrasEl) {
      const lid = `
        <path d="M -18 4 Q 0 14 18 4" fill="none" stroke="#818cf8" stroke-width="6.5" stroke-linecap="round"/>
        <line x1="-19" y1="-2" x2="19" y2="-2" stroke="#818cf8" stroke-width="3" stroke-linecap="round" opacity="0.6"/>
      `;
      leftEl.innerHTML = lid;
      rightEl.innerHTML = lid;
      extrasEl.innerHTML = `
        <text data-z="1" x="50" y="-14" fill="#a5b4fc" font-family="monospace" font-weight="bold" font-size="14">z</text>
        <text data-z="2" x="62" y="-26" fill="#c7d2fe" font-family="monospace" font-weight="bold" font-size="18">Z</text>
      `;
    },
  },
  {
    id: "dizzy",
    color: "#34d399",
    antennaSpeed: 2.2,
    tilt: 7,
    render(leftEl, rightEl, extrasEl) {
      const spiral = `
        <g data-spiral="1">
          <path d="M 0 0 C 3 -3, 7 0, 5 5 C 2 10, -7 9, -9 2 C -11 -7, -2 -15, 8 -13 C 18 -10, 20 4, 13 13"
                fill="none" stroke="#34d399" stroke-width="4.5" stroke-linecap="round"/>
        </g>
      `;
      leftEl.innerHTML = spiral;
      rightEl.innerHTML = spiral;
      extrasEl.innerHTML = "";
    },
  },
  {
    id: "thinking",
    color: "#38bdf8",
    antennaSpeed: 1.5,
    tilt: 6,
    render(leftEl, rightEl, extrasEl) {
      leftEl.innerHTML = `
        <rect x="-14" y="-18" width="28" height="34" rx="14" fill="#38bdf8"/>
        <circle cx="4" cy="-9" r="4.5" fill="#e0f2fe"/>
      `;
      rightEl.innerHTML = `
        <rect x="-16" y="-4" width="32" height="10" rx="5" fill="#38bdf8"/>
        <line x1="-18" y1="-13" x2="18" y2="-10" stroke="#7dd3fc" stroke-width="3.5" stroke-linecap="round"/>
      `;
      extrasEl.innerHTML = `
        <circle data-load="1" cx="-14" cy="24" r="3.2" fill="#38bdf8"/>
        <circle data-load="2" cx="0" cy="24" r="3.2" fill="#38bdf8" opacity="0.6"/>
        <circle data-load="3" cx="14" cy="24" r="3.2" fill="#38bdf8" opacity="0.3"/>
      `;
    },
  },
  {
    id: "laughing",
    color: "#38bdf8",
    antennaSpeed: 2.4,
    tilt: 0,
    render(leftEl, rightEl, extrasEl) {
      leftEl.innerHTML = `<path d="M -16 -12 L 14 0 L -16 12" fill="none" stroke="#38bdf8" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"/>`;
      rightEl.innerHTML = `<path d="M 16 -12 L -14 0 L 16 12" fill="none" stroke="#38bdf8" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"/>`;
      extrasEl.innerHTML = `<path d="M -16 14 L 16 14 Q 0 32 -16 14 Z" fill="#38bdf8"/>`;
    },
  },
  {
    id: "curious",
    color: "#38bdf8",
    antennaSpeed: 1.4,
    tilt: 9,
    render(leftEl, rightEl, extrasEl) {
      leftEl.innerHTML = `
        <circle cx="0" cy="-2" r="20" fill="#38bdf8"/>
        <circle cx="-6" cy="-8" r="6" fill="#e0f2fe"/>
      `;
      rightEl.innerHTML = `
        <circle cx="0" cy="3" r="11" fill="#38bdf8"/>
        <circle cx="-3" cy="0" r="3.5" fill="#e0f2fe"/>
      `;
      extrasEl.innerHTML = `<circle cx="14" cy="24" r="4" fill="none" stroke="#38bdf8" stroke-width="3"/>`;
    },
  },
  {
    id: "programming",
    color: "#38bdf8",
    antennaSpeed: 1.8,
    tilt: 2,
    render(leftEl, rightEl, extrasEl) {
      leftEl.innerHTML = `<text x="0" y="7" text-anchor="middle" fill="#38bdf8" font-family="monospace" font-weight="800" font-size="22">&lt;/&gt;</text>`;
      rightEl.innerHTML = `<text x="0" y="6" text-anchor="middle" fill="#34d399" font-family="monospace" font-weight="800" font-size="18">{js}</text>`;
      extrasEl.innerHTML = `
        <rect data-code="1" x="-36" y="16" width="42" height="4.5" rx="2.2" fill="#818cf8"/>
        <rect x="12" y="16" width="24" height="4.5" rx="2.2" fill="#38bdf8" opacity="0.65"/>
        <rect x="-26" y="25" width="52" height="3.5" rx="1.7" fill="#475569"/>
      `;
    },
  },
  {
    id: "reading",
    color: "#a5b4fc",
    antennaSpeed: 0.9,
    tilt: -3,
    render(leftEl, rightEl, extrasEl) {
      const eye = `
        <g data-read-eye="1">
          <rect x="-11" y="-14" width="22" height="28" rx="11" fill="#a5b4fc"/>
          <circle cx="-3" cy="-5" r="4" fill="#eef2ff"/>
        </g>`;
      leftEl.innerHTML = eye;
      rightEl.innerHTML = eye;
      extrasEl.innerHTML = `
        <path d="M -26 20 Q -13 13 0 20 Q 13 13 26 20 L 26 32 Q 13 26 0 32 Q -13 26 -26 32 Z" fill="#f8fafc" opacity="0.92"/>
        <line x1="0" y1="20" x2="0" y2="32" stroke="#64748b" stroke-width="2"/>
      `;
    },
  },
  {
    id: "student",
    color: "#fbbf24",
    antennaSpeed: 1.5,
    tilt: 4,
    render(leftEl, rightEl, extrasEl) {
      const eye = `
        <circle cx="0" cy="0" r="14" fill="#93c5fd"/>
        <circle cx="-4" cy="-5" r="4.5" fill="#ffffff"/>
      `;
      leftEl.innerHTML = eye;
      rightEl.innerHTML = eye;
      extrasEl.innerHTML = `
        <polygon points="0,-36 30,-26 0,-18 -30,-26" fill="#fbbf24" stroke="#fef08a" stroke-width="1.5"/>
        <rect x="-14" y="-21" width="28" height="6" rx="2" fill="#d97706"/>
        <path d="M -10 21 Q 0 29 10 21" fill="none" stroke="#fbbf24" stroke-width="4" stroke-linecap="round"/>
      `;
    },
  },
];

const INTERN_EXPRESSIONS: ExprSpec[] = [
  EXPRESSIONS[0], // happy
  ...EXPRESSIONS.slice(-3), // programming, reading, student
  EXPRESSIONS[5], // sleepy
  EXPRESSIONS[7], // thinking
  EXPRESSIONS[2], // excited
  EXPRESSIONS[9], // curious
];

const ANGRY_EXPR: ExprSpec = {
  id: "angry",
  color: "#ef4444",
  antennaSpeed: 3.2,
  tilt: 0,
  render(leftEl, rightEl, extrasEl) {
    leftEl.innerHTML = `
      <path d="M -18 -12 L 16 -2 L 16 12 Q 0 18 -18 10 Z" fill="#ef4444"/>
      <line x1="-20" y1="-17" x2="18" y2="-6" stroke="#fca5a5" stroke-width="4.5" stroke-linecap="round"/>
    `;
    rightEl.innerHTML = `
      <path d="M 18 -12 L -16 -2 L -16 12 Q 0 18 18 10 Z" fill="#ef4444"/>
      <line x1="20" y1="-17" x2="-18" y2="-6" stroke="#fca5a5" stroke-width="4.5" stroke-linecap="round"/>
    `;
    extrasEl.innerHTML = `
      <path d="M -14 24 L -7 19 L 0 24 L 7 19 L 14 24" fill="none" stroke="#ef4444" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
    `;
  },
};

const BLUSH_EXPR: ExprSpec = {
  id: "blush",
  color: "#ff4d8d",
  antennaSpeed: 2.0,
  tilt: -5,
  render(leftEl, rightEl, extrasEl) {
    const arc = `<path d="M -18 4 Q 0 -15 18 4" fill="none" stroke="#ff7eb3" stroke-width="7.5" stroke-linecap="round"/>`;
    leftEl.innerHTML = arc;
    rightEl.innerHTML = arc;
    extrasEl.innerHTML = `
      <ellipse cx="-54" cy="14" rx="15" ry="7.5" fill="#ff3b7f" opacity="0.9"/>
      <ellipse cx="54" cy="14" rx="15" ry="7.5" fill="#ff3b7f" opacity="0.9"/>
      <line x1="-60" y1="18" x2="-55" y2="10" stroke="#ffd1e3" stroke-width="2.2" stroke-linecap="round"/>
      <line x1="-53" y1="18" x2="-48" y2="10" stroke="#ffd1e3" stroke-width="2.2" stroke-linecap="round"/>
      <line x1="48" y1="18" x2="53" y2="10" stroke="#ffd1e3" stroke-width="2.2" stroke-linecap="round"/>
      <line x1="55" y1="18" x2="60" y2="10" stroke="#ffd1e3" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M -7 18 Q 0 24 7 18" fill="none" stroke="#ff7eb3" stroke-width="3.5" stroke-linecap="round"/>
    `;
  },
};

export interface BoopBotMascotProps {
  variant?: "default" | "intern";
  sizeClassName?: string;
  /** Initial happy-hold duration in seconds before auto-cycling (default 2.8s, 4.0s for intern). */
  initialHoldSec?: number;
}

export function BoopBotMascot({
  variant = "default",
  sizeClassName,
  initialHoldSec,
}: BoopBotMascotProps = {}) {
  const activeExpressions = variant === "intern" ? INTERN_EXPRESSIONS : EXPRESSIONS;
  const firstCycleHold = initialHoldSec ?? (variant === "intern" ? 4.0 : 2.8);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const stageRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<SVGGElement>(null);
  const shadowRef = useRef<SVGEllipseElement>(null);
  const visorRef = useRef<SVGGElement>(null);
  const eyesRef = useRef<SVGGElement>(null);
  const eyeLeftRef = useRef<SVGGElement>(null);
  const eyeRightRef = useRef<SVGGElement>(null);
  const extrasRef = useRef<SVGGElement>(null);
  const earLeftRef = useRef<SVGGElement>(null);
  const earRightRef = useRef<SVGGElement>(null);
  const footLeftRef = useRef<SVGGElement>(null);
  const footRightRef = useRef<SVGGElement>(null);
  const stalkRef = useRef<SVGPathElement>(null);
  const stalkHiRef = useRef<SVGPathElement>(null);
  const tipRef = useRef<SVGGElement>(null);
  const haloRef = useRef<SVGCircleElement>(null);
  const particlesRef = useRef<SVGGElement>(null);

  const paths = useMemo(
    () => ({
      body: createSuperellipsePath(112, 110, 3.65, 0, 120),
      bezel: createSuperellipsePath(92, 54, 3.4, -6, 100),
      screen: createSuperellipsePath(86, 48, 3.4, -6, 100),
    }),
    []
  );

  useEffect(() => {
    const stage = stageRef.current;
    const robotRoot = rootRef.current;
    const groundShadow = shadowRef.current;
    const visorGroup = visorRef.current;
    const eyesWrapper = eyesRef.current;
    const eyeLeft = eyeLeftRef.current;
    const eyeRight = eyeRightRef.current;
    const visorExtras = extrasRef.current;
    const earLeft = earLeftRef.current;
    const earRight = earRightRef.current;
    const footLeft = footLeftRef.current;
    const footRight = footRightRef.current;
    const antennaStalk = stalkRef.current;
    const antennaStalkHi = stalkHiRef.current;
    const antennaTip = tipRef.current;
    const antennaHalo = haloRef.current;
    const particlesLayer = particlesRef.current;

    if (
      !stage ||
      !robotRoot ||
      !groundShadow ||
      !visorGroup ||
      !eyesWrapper ||
      !eyeLeft ||
      !eyeRight ||
      !visorExtras ||
      !earLeft ||
      !earRight ||
      !footLeft ||
      !footRight ||
      !antennaStalk ||
      !antennaStalkHi ||
      !antennaTip ||
      !antennaHalo ||
      !particlesLayer
    ) {
      return;
    }

    let exprIndex = 0;
    let cycleTimer = 0;
    let isInitialHold = true;
    let pointerNormX = 0;
    let pointerNormY = 0;
    let lastBlinkTime = 0;
    let nextBlinkInterval = 3.0;
    let isBlinking = false;
    let visible = true;
    let angryUntil = 0;
    let isAngry = false;
    let isBlushing = false;
    let blushUntil = 0;
    let nearMoveMs = 0;
    let lastNearMoveMs = 0;
    let lastPointerX: number | null = null;
    let lastPointerY: number | null = null;
    const clickTimestamps: number[] = [];

    const springs = {
      bodyX: new Spring1D(0, 140, 13),
      bodyY: new Spring1D(0, 180, 12),
      bodyRot: new Spring1D(0, 150, 13),
      squash: new Spring1D(1, 240, 11),
      gazeX: new Spring1D(0, 190, 16),
      gazeY: new Spring1D(0, 190, 16),
      antennaX: new Spring1D(0, 130, 8.5),
      antennaY: new Spring1D(-48, 170, 10),
      earY: new Spring1D(0, 150, 10),
    };

    const particles: Array<{
      el: SVGCircleElement;
      x: number;
      y: number;
      vx: number;
      vy: number;
      life: number;
      maxLife: number;
    }> = [];

    let audioCtx: AudioContext | null = null;
    const ensureAudio = () => {
      if (typeof window === "undefined") return null;
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtx) {
        audioCtx = new Ctx();
      }
      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    };

    const playBotSound = (kind: "hover" | "boop" | "chirp" | "angry") => {
      try {
        const ctx = ensureAudio();
        if (!ctx || ctx.state !== "running") return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);

        if (kind === "angry") {
          osc.type = "sawtooth";
          osc.frequency.setValueAtTime(230, now);
          osc.frequency.exponentialRampToValueAtTime(125, now + 0.16);
          osc.frequency.exponentialRampToValueAtTime(160, now + 0.26);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(0.075, now + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
          osc.start(now);
          osc.stop(now + 0.29);
        } else if (kind === "boop") {
          osc.type = "sine";
          osc.frequency.setValueAtTime(420, now);
          osc.frequency.exponentialRampToValueAtTime(790, now + 0.08);
          osc.frequency.exponentialRampToValueAtTime(540, now + 0.17);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(0.08, now + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
          osc.start(now);
          osc.stop(now + 0.2);
        } else if (kind === "hover") {
          osc.type = "triangle";
          osc.frequency.setValueAtTime(540, now);
          osc.frequency.exponentialRampToValueAtTime(740, now + 0.09);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(0.035, now + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
          osc.start(now);
          osc.stop(now + 0.13);
        } else {
          osc.type = "sine";
          osc.frequency.setValueAtTime(640, now);
          osc.frequency.exponentialRampToValueAtTime(860, now + 0.06);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(0.02, now + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
          osc.start(now);
          osc.stop(now + 0.09);
        }
      } catch {
        // Ignore browser autoplay restrictions
      }
    };

    const spawnBurst = (color: string) => {
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2 + Math.random() * 0.4;
        const speed = 50 + Math.random() * 50;
        const el = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        el.setAttribute("r", (2.2 + Math.random() * 2).toFixed(1));
        el.setAttribute("fill", color);
        particlesLayer.appendChild(el);
        particles.push({
          el,
          x: Math.cos(angle) * 62,
          y: Math.sin(angle) * 52 - 10,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 25,
          life: 0,
          maxLife: 0.55,
        });
      }
    };

    const applyExpression = (idx: number, bounce = true) => {
      exprIndex = (idx + activeExpressions.length) % activeExpressions.length;
      const expr = activeExpressions[exprIndex];
      expr.render(eyeLeft, eyeRight, visorExtras);
      if (bounce) {
        springs.squash.impulse(1.4);
        springs.bodyY.impulse(-80);
        springs.antennaX.impulse((Math.random() > 0.5 ? 1 : -1) * 120);
        spawnBurst(expr.color);
        playBotSound("chirp");
      }
    };

    applyExpression(0, false);

    const triggerBlushMode = (nowMs: number) => {
      if (!isBlushing) {
        BLUSH_EXPR.render(eyeLeft, eyeRight, visorExtras);
        springs.squash.impulse(1.6);
        springs.bodyY.impulse(-65);
        springs.antennaX.impulse(110);
        spawnBurst(BLUSH_EXPR.color);
        playBotSound("hover");
      }
      isBlushing = true;
      blushUntil = nowMs + 3500;
      cycleTimer = 0;
    };

    const updatePointerFromCoords = (clientX: number, clientY: number) => {
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      pointerNormX = Math.max(-1.2, Math.min(1.2, (clientX - cx) / (rect.width * 0.7)));
      pointerNormY = Math.max(-1.2, Math.min(1.2, (clientY - cy) / (rect.height * 0.7)));

      if (isAngry) return;

      const dist = Math.hypot(clientX - cx, clientY - cy);
      const nearRadius = Math.max(rect.width, rect.height, 340) * 1.1;
      const moved =
        lastPointerX === null || lastPointerY === null
          ? 2
          : Math.hypot(clientX - lastPointerX, clientY - lastPointerY);
      lastPointerX = clientX;
      lastPointerY = clientY;

      const nowMs = performance.now();
      if (dist <= nearRadius) {
        if (moved > 0) {
          if (lastNearMoveMs > 0) {
            const delta = nowMs - lastNearMoveMs;
            if (delta <= 1200) {
              nearMoveMs += delta;
            } else {
              nearMoveMs = 0;
            }
          }
          lastNearMoveMs = nowMs;
          if (nearMoveMs >= 2000) {
            triggerBlushMode(nowMs);
            nearMoveMs = 0;
          }
        }
      } else {
        nearMoveMs = 0;
        lastNearMoveMs = 0;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      updatePointerFromCoords(e.clientX, e.clientY);
    };

    const onTouchMoveStage = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      updatePointerFromCoords(t.clientX, t.clientY);
    };

    const onTouchStartStage = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      updatePointerFromCoords(t.clientX, t.clientY);
    };

    const onTouchEndStage = () => {
      pointerNormX = 0;
      pointerNormY = 0;
    };

    const triggerAngryMode = (nowMs: number) => {
      isAngry = true;
      isBlushing = false;
      angryUntil = nowMs + 3000;
      cycleTimer = 0;
      ANGRY_EXPR.render(eyeLeft, eyeRight, visorExtras);
      springs.squash.impulse(3.2);
      springs.bodyY.impulse(150);
      springs.bodyRot.impulse((Math.random() > 0.5 ? 1 : -1) * 65);
      springs.antennaX.impulse((Math.random() > 0.5 ? 1 : -1) * 280);
      springs.antennaY.impulse(150);
      spawnBurst(ANGRY_EXPR.color);
      playBotSound("angry");
    };

    const onPointerEnter = () => {
      springs.squash.impulse(1.8);
      springs.bodyY.impulse(90);
      springs.antennaX.impulse(150);
      playBotSound(isAngry ? "angry" : "hover");
    };

    const onPointerDown = () => {
      const nowMs = performance.now();
      clickTimestamps.push(nowMs);
      while (clickTimestamps.length > 0 && nowMs - clickTimestamps[0] > 4000) {
        clickTimestamps.shift();
      }

      if (isAngry || clickTimestamps.length > 10) {
        triggerAngryMode(nowMs);
        return;
      }

      cycleTimer = 0;
      applyExpression(exprIndex + 1, false);
      springs.squash.impulse(3.0);
      springs.bodyY.impulse(160);
      springs.bodyRot.impulse((Math.random() > 0.5 ? 1 : -1) * 48);
      springs.antennaX.impulse((Math.random() > 0.5 ? 1 : -1) * 240);
      springs.antennaY.impulse(140);
      springs.earY.impulse(80);
      spawnBurst(EXPRESSIONS[exprIndex].color);
      playBotSound("boop");
    };

    const onPointerLeave = () => {
      pointerNormX = 0;
      pointerNormY = 0;
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    stage.addEventListener("pointerenter", onPointerEnter);
    stage.addEventListener("pointerdown", onPointerDown);
    stage.addEventListener("pointerleave", onPointerLeave);
    stage.addEventListener("touchstart", onTouchStartStage, { passive: true });
    stage.addEventListener("touchmove", onTouchMoveStage, { passive: true });
    stage.addEventListener("touchend", onTouchEndStage, { passive: true });
    stage.addEventListener("touchcancel", onTouchEndStage, { passive: true });

    const io =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            ([entry]) => {
              visible = !!entry?.isIntersecting;
            },
            { rootMargin: "120px" }
          )
        : null;
    io?.observe(stage);

    let rafId = 0;
    let lastTs = performance.now();

    const animate = (now: number) => {
      const dt = Math.min(0.04, (now - lastTs) / 1000);
      lastTs = now;

      if (visible) {
        const elapsed = now / 1000;

        if (isAngry && now >= angryUntil) {
          isAngry = false;
          clickTimestamps.length = 0;
          cycleTimer = 0;
          applyExpression(0, true);
        }

        if (isBlushing && now >= blushUntil) {
          isBlushing = false;
          nearMoveMs = 0;
          lastNearMoveMs = 0;
          cycleTimer = 0;
          applyExpression(0, true);
        }

        const expr = isAngry ? ANGRY_EXPR : isBlushing ? BLUSH_EXPR : activeExpressions[exprIndex];

        if (!isAngry && !isBlushing) {
          cycleTimer += dt;
          const threshold = isInitialHold ? firstCycleHold : variant === "intern" ? 3.8 : 2.8;
          if (cycleTimer >= threshold) {
            cycleTimer = 0;
            isInitialHold = false;
            applyExpression(exprIndex + 1, true);
          }
        }

        const hoverY = Math.sin(elapsed * 2.5) * 6;
        const hoverRot = Math.cos(elapsed * 1.8) * 1.5;
        const angryShakeX = isAngry ? Math.sin(elapsed * 42) * 3.5 : 0;
        const angryShakeRot = isAngry ? Math.cos(elapsed * 38) * 2.5 : 0;

        springs.bodyX.target = pointerNormX * 12 + angryShakeX;
        springs.bodyY.target = hoverY + pointerNormY * 7;
        springs.bodyRot.target = pointerNormX * 6 + hoverRot + expr.tilt + angryShakeRot;
        springs.gazeX.target = pointerNormX * 10;
        springs.gazeY.target = pointerNormY * 6.5;
        springs.antennaX.target = -springs.bodyRot.x * 1.3 + Math.sin(elapsed * 3.1) * 4;
        springs.antennaY.target = -48 + Math.abs(springs.antennaX.x) * 0.14;
        springs.earY.target = -springs.bodyY.v * 0.025;

        const bx = springs.bodyX.step(dt);
        const by = springs.bodyY.step(dt);
        const brot = springs.bodyRot.step(dt);
        const sq = Math.max(0.78, Math.min(1.26, springs.squash.step(dt)));
        const gx = springs.gazeX.step(dt);
        const gy = springs.gazeY.step(dt);
        const antX = springs.antennaX.step(dt);
        const antY = springs.antennaY.step(dt);
        const earY = springs.earY.step(dt);

        robotRoot.setAttribute(
          "transform",
          `translate(${(200 + bx).toFixed(2)}, ${(225 + by).toFixed(2)}) rotate(${brot.toFixed(2)}) scale(${sq.toFixed(3)}, ${(1 / sq).toFixed(3)})`
        );

        const heightRatio = Math.max(0.75, Math.min(1.2, 1 - by * 0.004));
        groundShadow.setAttribute("cx", (200 + bx * 0.85).toFixed(1));
        groundShadow.setAttribute("rx", (84 * heightRatio).toFixed(1));
        groundShadow.setAttribute("opacity", (0.6 * heightRatio).toFixed(2));

        visorGroup.setAttribute("transform", `translate(${(gx * 0.65).toFixed(2)}, ${(gy * 0.65).toFixed(2)})`);
        eyesWrapper.setAttribute("transform", `translate(${(gx * 0.55).toFixed(2)}, ${(gy * 0.55).toFixed(2)})`);

        earLeft.setAttribute("transform", `translate(-118, ${earY.toFixed(2)}) rotate(${(-earY * 0.4).toFixed(2)})`);
        earRight.setAttribute("transform", `translate(118, ${earY.toFixed(2)}) rotate(${(earY * 0.4).toFixed(2)})`);

        const footBobL = Math.sin(elapsed * 2.5 + 0.6) * 3 - by * 0.25;
        const footBobR = Math.sin(elapsed * 2.5 + 1.8) * 3 - by * 0.25;
        footLeft.setAttribute("transform", `translate(-44, ${(118 + footBobL).toFixed(2)})`);
        footRight.setAttribute("transform", `translate(44, ${(118 + footBobR).toFixed(2)})`);

        const ctrlX = antX * 0.35;
        const ctrlY = antY * 0.52;
        const stalkPath = `M 0 0 Q ${ctrlX.toFixed(2)} ${ctrlY.toFixed(2)} ${antX.toFixed(2)} ${antY.toFixed(2)}`;
        antennaStalk.setAttribute("d", stalkPath);
        antennaStalkHi.setAttribute("d", stalkPath);
        antennaTip.setAttribute("transform", `translate(${antX.toFixed(2)}, ${antY.toFixed(2)})`);

        const pulseWave = 0.5 + 0.5 * Math.sin(elapsed * 4.2 * expr.antennaSpeed);
        antennaHalo.setAttribute("transform", `scale(${(0.85 + pulseWave * 0.5).toFixed(2)})`);
        antennaHalo.setAttribute("opacity", (0.22 + pulseWave * 0.35).toFixed(2));

        if (expr.id === "neutral") {
          if (!isBlinking && elapsed - lastBlinkTime > nextBlinkInterval) {
            isBlinking = true;
            lastBlinkTime = elapsed;
            nextBlinkInterval = 2.4 + Math.random() * 2.5;
          }
          if (isBlinking) {
            const blinkElapsed = elapsed - lastBlinkTime;
            if (blinkElapsed >= 0.16) {
              isBlinking = false;
              eyeLeft.setAttribute("transform", "translate(-38, -4) scale(1, 1)");
              eyeRight.setAttribute("transform", "translate(38, -4) scale(1, 1)");
            } else {
              const lidScale = Math.max(0.08, Math.abs(Math.cos((blinkElapsed / 0.16) * Math.PI)));
              eyeLeft.setAttribute("transform", `translate(-38, -4) scale(1, ${lidScale.toFixed(2)})`);
              eyeRight.setAttribute("transform", `translate(38, -4) scale(1, ${lidScale.toFixed(2)})`);
            }
          }
        } else {
          eyeLeft.setAttribute("transform", "translate(-38, -4)");
          eyeRight.setAttribute("transform", "translate(38, -4)");
        }

        if (expr.id === "dizzy") {
          const deg = (elapsed * 260) % 360;
          eyesWrapper.querySelectorAll("[data-spiral]").forEach((s, idx) => {
            s.setAttribute("transform", `rotate(${idx === 0 ? deg : -deg})`);
          });
        } else if (expr.id === "sleepy") {
          const z1 = visorExtras.querySelector<SVGTextElement>('[data-z="1"]');
          const z2 = visorExtras.querySelector<SVGTextElement>('[data-z="2"]');
          if (z1 && z2) {
            const f1 = (elapsed * 14) % 14;
            const f2 = ((elapsed + 0.5) * 14) % 14;
            z1.setAttribute("y", (-12 - f1).toFixed(1));
            z1.setAttribute("opacity", (1 - f1 / 14).toFixed(2));
            z2.setAttribute("y", (-22 - f2).toFixed(1));
            z2.setAttribute("opacity", (1 - f2 / 14).toFixed(2));
          }
        } else if (expr.id === "reading") {
          const offset = Math.sin(elapsed * 2.8) * 5;
          eyesWrapper.querySelectorAll("[data-read-eye]").forEach((el) => {
            el.setAttribute("transform", `translate(${offset.toFixed(1)}, 0)`);
          });
        } else if (expr.id === "programming") {
          const bar = visorExtras.querySelector<SVGRectElement>('[data-code="1"]');
          if (bar) {
            const w = 28 + 18 * (0.5 + 0.5 * Math.sin(elapsed * 5));
            bar.setAttribute("width", w.toFixed(1));
          }
        } else if (expr.id === "thinking") {
          for (let i = 1; i <= 3; i++) {
            const dot = visorExtras.querySelector<SVGCircleElement>(`[data-load="${i}"]`);
            if (dot) {
              const wave = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(elapsed * 6 - i * 1.1));
              dot.setAttribute("opacity", wave.toFixed(2));
              dot.setAttribute("cy", (24 - wave * 3).toFixed(1));
            }
          }
        }

        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.life += dt;
          if (p.life >= p.maxLife) {
            p.el.remove();
            particles.splice(i, 1);
            continue;
          }
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy += 120 * dt;
          p.el.setAttribute("cx", p.x.toFixed(1));
          p.el.setAttribute("cy", p.y.toFixed(1));
          p.el.setAttribute("opacity", (1 - p.life / p.maxLife).toFixed(2));
        }
      }

      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      io?.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      stage.removeEventListener("pointerenter", onPointerEnter);
      stage.removeEventListener("pointerdown", onPointerDown);
      stage.removeEventListener("pointerleave", onPointerLeave);
      stage.removeEventListener("touchstart", onTouchStartStage);
      stage.removeEventListener("touchmove", onTouchMoveStage);
      stage.removeEventListener("touchend", onTouchEndStage);
      stage.removeEventListener("touchcancel", onTouchEndStage);
      particles.forEach((p) => p.el.remove());
      if (audioCtx) {
        audioCtx.close().catch(() => {});
      }
    };
  }, [variant, firstCycleHold]);

  const bodyShellId = `boop-shell-${uid}`;
  const bodyRimId = `boop-rim-${uid}`;
  const visorGlassId = `boop-visor-${uid}`;
  const visorReflectId = `boop-reflect-${uid}`;
  const metalDarkId = `boop-metal-${uid}`;
  const antennaBulbId = `boop-bulb-${uid}`;
  const eyeGlowId = `boop-eyeglow-${uid}`;
  const antGlowId = `boop-antglow-${uid}`;
  const shadowBlurId = `boop-shadow-${uid}`;
  const visorClipId = `boop-visorclip-${uid}`;

  return (
    <div
      ref={stageRef}
      className="relative flex h-full w-full cursor-pointer touch-none select-none items-center justify-center overflow-visible"
    >
      <svg
        viewBox="0 0 400 400"
        className={`relative z-10 h-auto w-full overflow-visible drop-shadow-[0_18px_28px_rgba(0,0,0,0.45)] ${
          sizeClassName || "max-w-[260px] max-h-[260px] sm:max-w-[450px] sm:max-h-[440px]"
        }`}
        role="img"
        aria-label="BOOP-01 animated robot mascot"
      >
        <defs>
          <radialGradient id={bodyShellId} cx="38%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="52%" stopColor="#e8edf5" />
            <stop offset="86%" stopColor="#c4cedd" />
            <stop offset="100%" stopColor="#9aa7bc" />
          </radialGradient>

          <linearGradient id={bodyRimId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
            <stop offset="50%" stopColor="#d7e0ed" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#7c8aa1" stopOpacity="0.8" />
          </linearGradient>

          <linearGradient id={visorGlassId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#171b24" />
            <stop offset="45%" stopColor="#0a0c10" />
            <stop offset="100%" stopColor="#050608" />
          </linearGradient>

          <linearGradient id={visorReflectId} x1="0%" y1="0%" x2="15%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.24" />
            <stop offset="55%" stopColor="#ffffff" stopOpacity="0.04" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>

          <linearGradient id={metalDarkId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#475467" />
            <stop offset="50%" stopColor="#1d2939" />
            <stop offset="100%" stopColor="#101828" />
          </linearGradient>

          <radialGradient id={antennaBulbId} cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#fff3d6" />
            <stop offset="35%" stopColor="#ff9933" />
            <stop offset="80%" stopColor="#ff5500" />
            <stop offset="100%" stopColor="#b82e00" />
          </radialGradient>

          <filter id={eyeGlowId} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="4" result="blur1" />
            <feMerge>
              <feMergeNode in="blur1" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          <filter id={antGlowId} x="-120%" y="-120%" width="340%" height="340%">
            <feGaussianBlur stdDeviation="6" result="blurSmall" />
            <feMerge>
              <feMergeNode in="blurSmall" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          <filter id={shadowBlurId} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="7" />
          </filter>

          <clipPath id={visorClipId}>
            <path d={paths.screen} />
          </clipPath>
        </defs>

        <ellipse ref={shadowRef} cx="200" cy="374" rx="84" ry="13" fill="rgba(0, 0, 0, 0.65)" filter={`url(#${shadowBlurId})`} />

        <g ref={rootRef} transform="translate(200, 225)">
          <g ref={footLeftRef} transform="translate(-44, 118)">
            <rect x="-20" y="-8" width="40" height="22" rx="11" fill={`url(#${metalDarkId})`} stroke="#667085" strokeWidth="1.2" />
            <rect x="-12" y="-4" width="24" height="5" rx="2.5" fill="rgba(255,255,255,0.22)" />
          </g>
          <g ref={footRightRef} transform="translate(44, 118)">
            <rect x="-20" y="-8" width="40" height="22" rx="11" fill={`url(#${metalDarkId})`} stroke="#667085" strokeWidth="1.2" />
            <rect x="-12" y="-4" width="24" height="5" rx="2.5" fill="rgba(255,255,255,0.22)" />
          </g>

          <g ref={earLeftRef} transform="translate(-118, 0)">
            <rect x="-14" y="-26" width="18" height="52" rx="9" fill={`url(#${metalDarkId})`} stroke="#98a2b3" strokeWidth="1.5" />
            <circle cx="-5" cy="0" r="4" fill="#ff7a1a" opacity="0.85" />
          </g>
          <g ref={earRightRef} transform="translate(118, 0)">
            <rect x="-4" y="-26" width="18" height="52" rx="9" fill={`url(#${metalDarkId})`} stroke="#98a2b3" strokeWidth="1.5" />
            <circle cx="5" cy="0" r="4" fill="#ff7a1a" opacity="0.85" />
          </g>

          <g>
            <path d={paths.body} fill={`url(#${bodyShellId})`} stroke={`url(#${bodyRimId})`} strokeWidth="3" />
            <path d="M -62 -92 Q 0 -106 62 -92" fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth="4" strokeLinecap="round" />
            <g transform="translate(0, 82)">
              <rect x="-26" y="-5" width="52" height="10" rx="5" fill="#cbd5e1" stroke="#94a3b8" strokeWidth="1" />
              <circle cx="-12" cy="0" r="2" fill="#64748b" />
              <circle cx="0" cy="0" r="2" fill="#64748b" />
              <circle cx="12" cy="0" r="2" fill="#64748b" />
            </g>
          </g>

          <g ref={visorRef}>
            <path d={paths.bezel} fill="#1e2430" stroke="rgba(255,255,255,0.35)" strokeWidth="2" />
            <path d={paths.screen} fill={`url(#${visorGlassId})`} />
            <g clipPath={`url(#${visorClipId})`}>
              <g opacity="0.14">
                <line x1="-100" y1="-40" x2="100" y2="-40" stroke="#38bdf8" strokeWidth="1" />
                <line x1="-100" y1="-25" x2="100" y2="-25" stroke="#38bdf8" strokeWidth="1" />
                <line x1="-100" y1="-10" x2="100" y2="-10" stroke="#38bdf8" strokeWidth="1" />
                <line x1="-100" y1="5" x2="100" y2="5" stroke="#38bdf8" strokeWidth="1" />
                <line x1="-100" y1="20" x2="100" y2="20" stroke="#38bdf8" strokeWidth="1" />
                <line x1="-100" y1="35" x2="100" y2="35" stroke="#38bdf8" strokeWidth="1" />
              </g>
              <g ref={eyesRef} filter={`url(#${eyeGlowId})`}>
                <g ref={eyeLeftRef} transform="translate(-38, -4)" />
                <g ref={eyeRightRef} transform="translate(38, -4)" />
                <g ref={extrasRef} />
              </g>
              <path d="M -86 -44 Q 0 -58 86 -44 L 78 -14 Q 0 -26 -78 -14 Z" fill={`url(#${visorReflectId})`} pointerEvents="none" />
            </g>
          </g>

          <g transform="translate(0, -110)">
            <path d="M -16 4 C -16 -6, 16 -6, 16 4 Z" fill={`url(#${metalDarkId})`} stroke="#98a2b3" strokeWidth="1.2" />
            <path ref={stalkRef} d="M 0 0 Q 0 -24 0 -48" fill="none" stroke="#334155" strokeWidth="5.5" strokeLinecap="round" />
            <path ref={stalkHiRef} d="M -1 0 Q -1 -24 -1 -48" fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeLinecap="round" />
            <g ref={tipRef} transform="translate(0, -48)">
              <circle ref={haloRef} cx="0" cy="0" r="18" fill="#ff7a1a" opacity="0.28" filter={`url(#${antGlowId})`} />
              <circle cx="0" cy="0" r="10.5" fill={`url(#${antennaBulbId})`} stroke="#ffbe76" strokeWidth="1.2" filter={`url(#${antGlowId})`} />
              <ellipse cx="-3" cy="-3.5" rx="3.2" ry="2" transform="rotate(-25 -3 -3.5)" fill="#ffffff" opacity="0.85" />
            </g>
          </g>

          <g ref={particlesRef} pointerEvents="none" />
        </g>
      </svg>
    </div>
  );
}

export default BoopBotMascot;
