import { useEffect, useId, useMemo, useRef } from "react";

function createSuperellipsePath(a: number, b: number, n: number, cy = 0, steps = 100): string {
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

/**
 * Same BOOP-01 mascot sprinting fast with big muscular robo arms, fists, legs, and speed lines.
 */
export function RunningBoopBot({ className = "h-52 w-52 sm:h-56 sm:w-56" }: { className?: string }) {
  const uid = useId().replace(/:/g, "");
  const rootRef = useRef<SVGGElement>(null);
  const bodyGroupRef = useRef<SVGGElement>(null);
  const shadowRef = useRef<SVGEllipseElement>(null);
  const stalkRef = useRef<SVGPathElement>(null);
  const stalkHiRef = useRef<SVGPathElement>(null);
  const tipRef = useRef<SVGGElement>(null);

  const armBackRef = useRef<SVGGElement>(null);
  const forearmBackRef = useRef<SVGGElement>(null);
  const armFrontRef = useRef<SVGGElement>(null);
  const forearmFrontRef = useRef<SVGGElement>(null);

  const legBackRef = useRef<SVGGElement>(null);
  const shinBackRef = useRef<SVGGElement>(null);
  const legFrontRef = useRef<SVGGElement>(null);
  const shinFrontRef = useRef<SVGGElement>(null);

  const speedLine1Ref = useRef<SVGLineElement>(null);
  const speedLine2Ref = useRef<SVGLineElement>(null);
  const speedLine3Ref = useRef<SVGLineElement>(null);
  const dust1Ref = useRef<SVGCircleElement>(null);
  const dust2Ref = useRef<SVGCircleElement>(null);

  const paths = useMemo(
    () => ({
      body: createSuperellipsePath(112, 108, 2.75),
      bezel: createSuperellipsePath(88, 60, 2.8, -8),
      screen: createSuperellipsePath(80, 52, 2.8, -8),
    }),
    [],
  );

  useEffect(() => {
    let rafId = 0;
    const start = performance.now();

    const animate = (now: number) => {
      const t = (now - start) / 1000;
      // Fast sprint cadence (~3.2 strides/sec)
      const phase = t * 20;

      // Body bounce (2x frequency of stride) + forward sprint lean
      const bounceY = -Math.abs(Math.sin(phase)) * 16;
      const leanDeg = 12 + Math.sin(phase * 2) * 2.4;

      if (bodyGroupRef.current) {
        bodyGroupRef.current.setAttribute(
          "transform",
          `translate(0, ${bounceY.toFixed(1)}) rotate(${leanDeg.toFixed(1)})`,
        );
      }

      if (shadowRef.current) {
        const s = 1 - Math.abs(Math.sin(phase)) * 0.16;
        shadowRef.current.setAttribute("rx", (105 * s).toFixed(1));
        shadowRef.current.setAttribute("opacity", (0.45 + 0.2 * s).toFixed(2));
      }

      // Antenna whips backward from running speed
      const whipX = -22 + Math.sin(phase * 2 - 0.6) * 7;
      const whipY = -44 + Math.cos(phase * 2) * 3;
      if (stalkRef.current) {
        stalkRef.current.setAttribute("d", `M 0 0 Q ${(whipX * 0.45).toFixed(1)} -24 ${whipX.toFixed(1)} ${whipY.toFixed(1)}`);
      }
      if (stalkHiRef.current) {
        stalkHiRef.current.setAttribute("d", `M -1 0 Q ${(whipX * 0.45 - 1).toFixed(1)} -24 ${(whipX - 1).toFixed(1)} ${whipY.toFixed(1)}`);
      }
      if (tipRef.current) {
        tipRef.current.setAttribute("transform", `translate(${whipX.toFixed(1)}, ${whipY.toFixed(1)})`);
      }

      // Articulated muscular robo legs (thigh + bent knee/shin)
      const legSwing = (p: number) => {
        const hipAngle = Math.sin(p) * 50;
        const kneeBend = Math.max(0, Math.sin(p - 0.85)) * 75 + 14;
        return { hipAngle, kneeBend };
      };

      const frontLeg = legSwing(phase);
      const backLeg = legSwing(phase + Math.PI);

      if (legFrontRef.current && shinFrontRef.current) {
        legFrontRef.current.setAttribute("transform", `translate(30, 92) rotate(${frontLeg.hipAngle.toFixed(1)})`);
        shinFrontRef.current.setAttribute("transform", `translate(0, 50) rotate(${frontLeg.kneeBend.toFixed(1)})`);
      }
      if (legBackRef.current && shinBackRef.current) {
        legBackRef.current.setAttribute("transform", `translate(-30, 92) rotate(${backLeg.hipAngle.toFixed(1)})`);
        shinBackRef.current.setAttribute("transform", `translate(0, 50) rotate(${backLeg.kneeBend.toFixed(1)})`);
      }

      // Articulated muscular robo arms on left/right shoulders (pumping opposite to legs)
      const armSwing = (p: number) => {
        const shoulderAngle = Math.sin(p) * 54;
        const elbowAngle = -58 - Math.max(0, Math.cos(p)) * 28;
        return { shoulderAngle, elbowAngle };
      };

      const frontArm = armSwing(phase + Math.PI);
      const backArm = armSwing(phase);

      if (armFrontRef.current && forearmFrontRef.current) {
        armFrontRef.current.setAttribute("transform", `translate(-92, 24) rotate(${frontArm.shoulderAngle.toFixed(1)})`);
        forearmFrontRef.current.setAttribute("transform", `translate(0, 44) rotate(${frontArm.elbowAngle.toFixed(1)})`);
      }
      if (armBackRef.current && forearmBackRef.current) {
        armBackRef.current.setAttribute("transform", `translate(96, 18) rotate(${backArm.shoulderAngle.toFixed(1)})`);
        forearmBackRef.current.setAttribute("transform", `translate(0, 44) rotate(${backArm.elbowAngle.toFixed(1)})`);
      }

      // Fast streaking speed lines
      const streak = (offset: number, speed: number, minX: number, span: number) => {
        const progress = (t * speed + offset) % 1;
        const x2 = minX + (1 - progress) * span;
        const x1 = x2 - 54;
        return { x1, x2, op: Math.sin(progress * Math.PI) * 0.72 };
      };

      const s1 = streak(0.0, 2.4, -200, 120);
      const s2 = streak(0.35, 2.8, -210, 130);
      const s3 = streak(0.7, 2.2, -195, 110);

      if (speedLine1Ref.current) {
        speedLine1Ref.current.setAttribute("x1", s1.x1.toFixed(1));
        speedLine1Ref.current.setAttribute("x2", s1.x2.toFixed(1));
        speedLine1Ref.current.setAttribute("opacity", s1.op.toFixed(2));
      }
      if (speedLine2Ref.current) {
        speedLine2Ref.current.setAttribute("x1", s2.x1.toFixed(1));
        speedLine2Ref.current.setAttribute("x2", s2.x2.toFixed(1));
        speedLine2Ref.current.setAttribute("opacity", s2.op.toFixed(2));
      }
      if (speedLine3Ref.current) {
        speedLine3Ref.current.setAttribute("x1", s3.x1.toFixed(1));
        speedLine3Ref.current.setAttribute("x2", s3.x2.toFixed(1));
        speedLine3Ref.current.setAttribute("opacity", s3.op.toFixed(2));
      }

      // Ground dust puffs behind feet
      const d1 = (t * 2.6) % 1;
      const d2 = (t * 2.6 + 0.5) % 1;
      if (dust1Ref.current) {
        dust1Ref.current.setAttribute("cx", (145 - d1 * 120).toFixed(1));
        dust1Ref.current.setAttribute("cy", (416 - d1 * 20).toFixed(1));
        dust1Ref.current.setAttribute("r", (6 + d1 * 12).toFixed(1));
        dust1Ref.current.setAttribute("opacity", ((1 - d1) * 0.45).toFixed(2));
      }
      if (dust2Ref.current) {
        dust2Ref.current.setAttribute("cx", (155 - d2 * 120).toFixed(1));
        dust2Ref.current.setAttribute("cy", (418 - d2 * 18).toFixed(1));
        dust2Ref.current.setAttribute("r", (5 + d2 * 10).toFixed(1));
        dust2Ref.current.setAttribute("opacity", ((1 - d2) * 0.4).toFixed(2));
      }

      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const bodyShellId = `run-shell-${uid}`;
  const bodyRimId = `run-rim-${uid}`;
  const visorGlassId = `run-visor-${uid}`;
  const visorReflectId = `run-reflect-${uid}`;
  const metalDarkId = `run-metal-${uid}`;
  const armorPlateId = `run-armor-${uid}`;
  const antennaBulbId = `run-bulb-${uid}`;
  const eyeGlowId = `run-eyeglow-${uid}`;
  const antGlowId = `run-antglow-${uid}`;
  const visorClipId = `run-visorclip-${uid}`;

  return (
    <svg
      viewBox="0 0 460 450"
      className={`${className} overflow-visible drop-shadow-[0_14px_24px_rgba(0,0,0,0.45)]`}
      role="img"
      aria-label="Creare AI Bot running fast"
    >
      <defs>
        <radialGradient id={bodyShellId} cx="38%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="52%" stopColor="#e8edf5" />
          <stop offset="86%" stopColor="#c4cedd" />
          <stop offset="100%" stopColor="#9aa7bc" />
        </radialGradient>

        <linearGradient id={armorPlateId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="50%" stopColor="#dbe4f0" />
          <stop offset="100%" stopColor="#94a3b8" />
        </linearGradient>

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

        <clipPath id={visorClipId}>
          <path d={paths.screen} />
        </clipPath>
      </defs>

      {/* Ground shadow & dust */}
      <ellipse ref={shadowRef} cx="235" cy="424" rx="105" ry="13" fill="rgba(0,0,0,0.5)" />
      <circle ref={dust1Ref} cx="120" cy="414" r="9" fill="rgba(255,255,255,0.28)" />
      <circle ref={dust2Ref} cx="100" cy="416" r="7" fill="rgba(255,255,255,0.22)" />

      {/* Speed lines */}
      <g transform="translate(220, 210)">
        <line ref={speedLine1Ref} x1="-200" y1="-65" x2="-146" y2="-65" stroke="#38bdf8" strokeWidth="4" strokeLinecap="round" />
        <line ref={speedLine2Ref} x1="-210" y1="8" x2="-156" y2="8" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" />
        <line ref={speedLine3Ref} x1="-195" y1="74" x2="-141" y2="74" stroke="#ff7a1a" strokeWidth="3.5" strokeLinecap="round" />
      </g>

      <g ref={rootRef} transform="translate(230, 198)">
        <g ref={bodyGroupRef}>
          {/* Back muscular robo arm (behind torso on right side) */}
          <g ref={armBackRef} transform="translate(96, 18)">
            {/* Shoulder pauldron */}
            <circle cx="0" cy="0" r="18" fill={`url(#${metalDarkId})`} stroke="#98a2b3" strokeWidth="1.5" />
            {/* Bulging bicep */}
            <path d="M -14 0 C -20 16, -20 32, -12 44 L 12 44 C 20 32, 20 16, 14 0 Z" fill={`url(#${armorPlateId})`} stroke="#94a3b8" strokeWidth="1.5" />
            <circle cx="0" cy="44" r="11" fill={`url(#${metalDarkId})`} stroke="#98a2b3" strokeWidth="1.3" />
            <g ref={forearmBackRef} transform="translate(0, 44)">
              {/* Thick muscular forearm */}
              <path d="M -11 0 C -17 14, -15 30, -10 40 L 10 40 C 15 30, 17 14, 11 0 Z" fill={`url(#${armorPlateId})`} stroke="#94a3b8" strokeWidth="1.5" />
              {/* Big robo fist */}
              <rect x="-15" y="36" width="30" height="24" rx="10" fill={`url(#${metalDarkId})`} stroke="#cbd5e1" strokeWidth="1.6" />
              <circle cx="0" cy="48" r="5" fill="#ff7a1a" />
            </g>
          </g>

          {/* Back muscular robo leg */}
          <g ref={legBackRef} transform="translate(-30, 92)">
            {/* Thick quad/thigh */}
            <path d="M -16 0 C -24 18, -22 36, -14 50 L 14 50 C 22 36, 24 18, 16 0 Z" fill={`url(#${armorPlateId})`} stroke="#94a3b8" strokeWidth="1.5" />
            {/* Knee joint */}
            <circle cx="0" cy="50" r="12" fill={`url(#${metalDarkId})`} stroke="#98a2b3" strokeWidth="1.5" />
            <circle cx="0" cy="50" r="4.5" fill="#ff7a1a" />
            <g ref={shinBackRef} transform="translate(0, 50)">
              {/* Muscular calf/shin */}
              <path d="M -13 0 C -20 14, -18 32, -11 46 L 11 46 C 18 32, 20 14, 13 0 Z" fill={`url(#${metalDarkId})`} stroke="#98a2b3" strokeWidth="1.5" />
              {/* Big heavy robo boot */}
              <rect x="-16" y="42" width="52" height="22" rx="11" fill={`url(#${metalDarkId})`} stroke="#cbd5e1" strokeWidth="1.6" />
              <rect x="-4" y="46" width="26" height="5" rx="2.5" fill="rgba(255,255,255,0.28)" />
            </g>
          </g>

          {/* Front muscular robo leg */}
          <g ref={legFrontRef} transform="translate(30, 92)">
            {/* Thick quad/thigh */}
            <path d="M -16 0 C -24 18, -22 36, -14 50 L 14 50 C 22 36, 24 18, 16 0 Z" fill={`url(#${armorPlateId})`} stroke="#94a3b8" strokeWidth="1.5" />
            {/* Knee joint */}
            <circle cx="0" cy="50" r="12" fill={`url(#${metalDarkId})`} stroke="#cbd5e1" strokeWidth="1.6" />
            <circle cx="0" cy="50" r="4.5" fill="#38bdf8" />
            <g ref={shinFrontRef} transform="translate(0, 50)">
              {/* Muscular calf/shin */}
              <path d="M -13 0 C -20 14, -18 32, -11 46 L 11 46 C 18 32, 20 14, 13 0 Z" fill={`url(#${metalDarkId})`} stroke="#cbd5e1" strokeWidth="1.6" />
              {/* Big heavy robo boot */}
              <rect x="-16" y="42" width="52" height="22" rx="11" fill={`url(#${metalDarkId})`} stroke="#cbd5e1" strokeWidth="1.6" />
              <rect x="-4" y="46" width="26" height="5" rx="2.5" fill="rgba(255,255,255,0.3)" />
            </g>
          </g>

          {/* Ears */}
          <g transform="translate(-118, 0)">
            <rect x="-14" y="-26" width="18" height="52" rx="9" fill={`url(#${metalDarkId})`} stroke="#98a2b3" strokeWidth="1.5" />
            <circle cx="-5" cy="0" r="4" fill="#ff7a1a" opacity="0.9" />
          </g>
          <g transform="translate(118, 0)">
            <rect x="-4" y="-26" width="18" height="52" rx="9" fill={`url(#${metalDarkId})`} stroke="#98a2b3" strokeWidth="1.5" />
            <circle cx="5" cy="0" r="4" fill="#ff7a1a" opacity="0.9" />
          </g>

          {/* Main BOOP-01 body */}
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

          {/* Visor & determined sprint eyes */}
          <g>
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
              <g filter={`url(#${eyeGlowId})`} transform="translate(12, -4)">
                <path d="M -56 4 Q -38 -18 -20 4" fill="none" stroke="#38bdf8" strokeWidth="7.5" strokeLinecap="round" />
                <path d="M 20 4 Q 38 -18 56 4" fill="none" stroke="#38bdf8" strokeWidth="7.5" strokeLinecap="round" />
                <path d="M -12 18 Q 0 28 12 18" fill="none" stroke="#38bdf8" strokeWidth="4" strokeLinecap="round" />
              </g>
              <path d="M -86 -44 Q 0 -58 86 -44 L 78 -14 Q 0 -26 -78 -14 Z" fill={`url(#${visorReflectId})`} pointerEvents="none" />
            </g>
          </g>

          {/* Antenna */}
          <g transform="translate(0, -110)">
            <path d="M -16 4 C -16 -6, 16 -6, 16 4 Z" fill={`url(#${metalDarkId})`} stroke="#98a2b3" strokeWidth="1.2" />
            <path ref={stalkRef} d="M 0 0 Q 0 -24 0 -48" fill="none" stroke="#334155" strokeWidth="5.5" strokeLinecap="round" />
            <path ref={stalkHiRef} d="M -1 0 Q -1 -24 -1 -48" fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeLinecap="round" />
            <g ref={tipRef} transform="translate(0, -48)">
              <circle cx="0" cy="0" r="18" fill="#ff7a1a" opacity="0.28" filter={`url(#${antGlowId})`} />
              <circle cx="0" cy="0" r="10.5" fill={`url(#${antennaBulbId})`} stroke="#ffbe76" strokeWidth="1.2" filter={`url(#${antGlowId})`} />
              <ellipse cx="-3" cy="-3.5" rx="3.2" ry="2" transform="rotate(-25 -3 -3.5)" fill="#ffffff" opacity="0.85" />
            </g>
          </g>

          {/* Front muscular robo arm (attached on left/front shoulder side, clear of visor) */}
          <g ref={armFrontRef} transform="translate(-92, 24)">
            {/* Heavy shoulder armor */}
            <circle cx="0" cy="0" r="20" fill={`url(#${metalDarkId})`} stroke="#cbd5e1" strokeWidth="1.8" />
            <circle cx="0" cy="0" r="7" fill="#38bdf8" opacity="0.85" />
            {/* Bulging muscular bicep */}
            <path d="M -15 0 C -22 16, -22 32, -13 44 L 13 44 C 22 32, 22 16, 15 0 Z" fill={`url(#${armorPlateId})`} stroke="#94a3b8" strokeWidth="1.6" />
            {/* Elbow joint */}
            <circle cx="0" cy="44" r="12" fill={`url(#${metalDarkId})`} stroke="#cbd5e1" strokeWidth="1.5" />
            <g ref={forearmFrontRef} transform="translate(0, 44)">
              {/* Thick muscular forearm */}
              <path d="M -12 0 C -18 14, -16 30, -10 40 L 10 40 C 16 30, 18 14, 12 0 Z" fill={`url(#${armorPlateId})`} stroke="#94a3b8" strokeWidth="1.6" />
              {/* Big armored robo fist / hand */}
              <rect x="-16" y="36" width="32" height="26" rx="11" fill={`url(#${metalDarkId})`} stroke="#cbd5e1" strokeWidth="1.8" />
              <rect x="-10" y="40" width="20" height="5" rx="2.5" fill="rgba(255,255,255,0.28)" />
              <circle cx="0" cy="52" r="5" fill="#38bdf8" />
            </g>
          </g>
        </g>
      </g>
    </svg>
  );
}

export default RunningBoopBot;
