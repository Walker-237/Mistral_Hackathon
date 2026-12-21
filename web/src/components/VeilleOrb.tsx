"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { animate, motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";

/**
 * Veille's mascot: a sand-coloured glass sphere with two capsule eyes.
 *
 * mood        "watching": follows the cursor, blinks, then (idle) does the meerkat "sentinel" look and falls asleep.
 *             "sleepy": starts asleep (thin-line eyes, slow breathing, "z z"); wakes with a hop on mouse move.
 *             "analyzing": eyes scan left-right, pulsing halo.   "worried": tilted eyes, small shake.
 * size        xl 180px, md 96px, sm 28px (sm: no tracking, blink only).
 * interactive eye tracking, idle behaviours and jelly squash on click. Off: the mascot never receives pointer events.
 * foundKey    bump it (e.g. on every GO) to play the "found" burst: happy arched eyes, hop, soft green halo.
 * nodKey      bump it (e.g. when a step is validated) to nod.
 * prefers-reduced-motion: static sphere, blinking only.
 */
export type OrbMood = "watching" | "sleepy" | "analyzing" | "worried";
type Size = "xl" | "md" | "sm";
type Phase = "watching" | "sentinel" | "sleepy";

const PX: Record<Size, number> = { xl: 180, md: 96, sm: 28 };
const clamp = (v: number) => Math.max(-1, Math.min(1, v));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function VeilleOrb({ mood = "watching", size = "md", interactive = false, foundKey = 0, nodKey = 0 }: { mood?: OrbMood; size?: Size; interactive?: boolean; foundKey?: number; nodKey?: number }) {
  const S = PX[size];
  const reduced = useReducedMotion();
  const live = !reduced && size !== "sm"; // movement allowed
  const track = live && interactive; // cursor, idle behaviours, click

  const wrap = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  const last = useRef(0);
  const sentinelDone = useRef(false);
  const initial: Phase = mood === "sleepy" ? "sleepy" : "watching";
  const phaseRef = useRef<Phase>(initial);
  const [phase, setPhase] = useState<Phase>(initial);
  const go = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  }, []);
  const effective: OrbMood | Phase = mood === "analyzing" || mood === "worried" ? mood : phase;

  // gaze (-1..1), springs for the eyes / tilt / highlight
  const gx = useMotionValue(0);
  const gy = useMotionValue(0);
  const sgx = useSpring(gx, { stiffness: 170, damping: 20 });
  const sgy = useSpring(gy, { stiffness: 170, damping: 20 });
  // body
  const sx = useMotionValue(1);
  const sy = useMotionValue(1);
  const oy = useMotionValue(0);
  const shake = useMotionValue(0);
  // eyes and moods
  const blink = useMotionValue(1);
  const open = useMotionValue(1);
  const happy = useMotionValue(0);
  const worry = useMotionValue(0);
  const pulse = useMotionValue(0);
  const foundHalo = useMotionValue(0);

  const tilt = useTransform(sgx, (v) => v * 6);
  const hlX = useTransform(sgx, (v) => -v * S * 0.07);
  const hlY = useTransform(sgy, (v) => -v * S * 0.05);
  const eyeX = useTransform(sgx, (v) => v * S * 0.1);
  const eyeY = useTransform(sgy, (v) => v * S * 0.06);
  const eyeScale = useTransform([open, blink], ([o, b]: number[]) => o * b);
  const straight = useTransform(happy, (h) => 1 - h);
  const worryL = useTransform(worry, (w) => w * 16);
  const worryR = useTransform(worry, (w) => -w * 16);
  const shadowScale = useTransform(oy, [-S * 0.25, 0, S * 0.05], [0.66, 1, 1.03]);
  const sandHalo = useTransform(pulse, (p) => p * 0.55);

  // ---- one-shot animations ----
  const hop = useCallback(() => {
    animate(oy, [0, -S * 0.2, 0], { duration: 0.5, ease: ["easeOut", "easeIn"] });
    animate(sy, [1, 1.08, 0.86, 1], { duration: 0.5 });
    animate(sx, [1, 0.95, 1.1, 1], { duration: 0.5 });
  }, [oy, sx, sy, S]);
  const jelly = useCallback(() => {
    animate(sx, [1, 1.2, 0.88, 1.06, 1], { duration: 0.65 });
    animate(sy, [1, 0.8, 1.14, 0.95, 1], { duration: 0.65 });
  }, [sx, sy]);
  const nod = useCallback(() => {
    animate(oy, [0, S * 0.04, 0], { duration: 0.4 });
    animate(sy, [1, 0.94, 1], { duration: 0.4 });
  }, [oy, sy, S]);
  const found = useCallback(() => {
    hop();
    animate(happy, 1, { duration: 0.12 });
    animate(foundHalo, [0, 0.55, 0], { duration: 1.6 });
    setTimeout(() => alive.current && animate(happy, 0, { duration: 0.3 }), 1500);
  }, [hop, happy, foundHalo]);
  const sentinel = useCallback(async () => {
    go("sentinel");
    await Promise.all([animate(sy, 1.15, { type: "spring", stiffness: 200, damping: 14 }), animate(oy, -S * 0.06, { type: "spring", stiffness: 200, damping: 14 })]);
    gx.set(-1);
    await sleep(650);
    gx.set(1);
    await sleep(800);
    gx.set(0);
    await sleep(300);
    await Promise.all([animate(sy, [1.15, 0.9, 1], { duration: 0.45 }), animate(sx, [1, 1.08, 1], { duration: 0.45 }), animate(oy, 0, { duration: 0.3 })]);
    if (alive.current) go("watching");
  }, [go, gx, oy, sx, sy, S]);

  useEffect(() => {
    alive.current = true;
    last.current = Date.now();
    return () => {
      alive.current = false;
    };
  }, []);

  // ---- blink: every 3-5 s, sometimes twice. All sizes, also with reduced motion ----
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    let dead = false;
    const loop = () => {
      t = setTimeout(async () => {
        if (dead) return;
        await animate(blink, [1, 0.08, 1], { duration: 0.16 });
        if (!dead && Math.random() < 0.25) {
          await sleep(130);
          if (!dead) await animate(blink, [1, 0.08, 1], { duration: 0.16 });
        }
        if (!dead) loop();
      }, 3000 + Math.random() * 2000);
    };
    loop();
    return () => {
      dead = true;
      clearTimeout(t);
    };
  }, [blink]);

  // ---- cursor, activity, wake-up ----
  useEffect(() => {
    if (!track) return;
    const act = () => {
      last.current = Date.now();
      sentinelDone.current = false;
      if (phaseRef.current === "sleepy" && mood !== "analyzing" && mood !== "worried") {
        go("watching");
        hop();
      }
    };
    const move = (e: PointerEvent) => {
      act();
      if (phaseRef.current !== "watching" || mood === "analyzing" || mood === "worried") return;
      const r = wrap.current?.getBoundingClientRect();
      if (!r) return;
      gx.set(clamp((e.clientX - (r.left + r.width / 2)) / 420));
      gy.set(clamp((e.clientY - (r.top + r.height / 2)) / 420));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerdown", act);
    window.addEventListener("keydown", act);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", act);
      window.removeEventListener("keydown", act);
    };
  }, [track, mood, go, hop, gx, gy]);

  // ---- idle lifecycle: ~5 s sentinel (once per idle stretch), ~10 s asleep ----
  useEffect(() => {
    if (!track || mood === "analyzing" || mood === "worried") return;
    const id = setInterval(() => {
      const idle = Date.now() - last.current;
      if (phaseRef.current !== "watching") return;
      if (idle > 10000) {
        go("sleepy");
        gx.set(0);
        gy.set(0);
      } else if (idle > 5000 && !sentinelDone.current) {
        sentinelDone.current = true;
        void sentinel();
      }
    }, 400);
    return () => clearInterval(id);
  }, [track, mood, go, sentinel, gx, gy]);

  // ---- moods ----
  useEffect(() => {
    const c = animate(open, effective === "sleepy" ? 0.07 : 1, live ? { type: "spring", stiffness: 220, damping: 24 } : { duration: 0 });
    return () => c.stop();
  }, [effective, open, live]);

  useEffect(() => {
    if (!live || effective !== "sleepy") return;
    const a = animate(sy, [1, 1.035, 1], { duration: 4.2, repeat: Infinity, ease: "easeInOut" });
    const b = animate(sx, [1, 0.985, 1], { duration: 4.2, repeat: Infinity, ease: "easeInOut" });
    return () => {
      a.stop();
      b.stop();
      animate(sy, 1, { duration: 0.2 });
      animate(sx, 1, { duration: 0.2 });
    };
  }, [effective, live, sx, sy]);

  useEffect(() => {
    if (!live || mood !== "analyzing") return;
    const scan = animate(gx, [-1, 1], { duration: 1.2, repeat: Infinity, repeatType: "reverse", ease: "easeInOut" });
    const halo = animate(pulse, [0, 1], { duration: 1.4, repeat: Infinity, repeatType: "reverse", ease: "easeInOut" });
    return () => {
      scan.stop();
      halo.stop();
      gx.set(0);
      pulse.set(0);
    };
  }, [mood, live, gx, pulse]);

  useEffect(() => {
    const worried = mood === "worried";
    const c = animate(worry, worried ? 1 : 0, live ? { type: "spring", stiffness: 200, damping: 18 } : { duration: 0 });
    if (worried && live) animate(shake, [0, -S * 0.03, S * 0.03, -S * 0.02, S * 0.02, 0], { duration: 0.5 });
    return () => c.stop();
  }, [mood, live, worry, shake, S]);

  useEffect(() => {
    if (foundKey && live) found();
  }, [foundKey, live, found]);
  useEffect(() => {
    if (nodKey && live) nod();
  }, [nodKey, live, nod]);

  const eyeW = S * 0.105;
  const eyeH = S * 0.25;
  const eye = (rot: typeof worryL) => (
    <span className="relative block" style={{ width: eyeW, height: eyeH }}>
      <motion.span
        className="absolute inset-0 block"
        style={{ borderRadius: 999, background: "var(--color-orb-eye)", boxShadow: `0 0 ${S * 0.07}px ${S * 0.02}px var(--orb-eye-glow)`, scaleY: eyeScale, rotate: rot, opacity: straight }}
      />
      <motion.span
        className="absolute block"
        style={{
          left: "50%",
          top: "50%",
          x: "-50%",
          y: "-45%",
          width: S * 0.15,
          height: S * 0.085,
          borderTop: `${Math.max(2, S * 0.03)}px solid var(--color-orb-eye)`,
          borderRadius: "999px 999px 0 0",
          filter: `drop-shadow(0 0 ${S * 0.03}px var(--orb-eye-glow))`,
          opacity: happy,
        }}
      />
    </span>
  );

  return (
    <div ref={wrap} aria-hidden className="pointer-events-none relative inline-block shrink-0" style={{ width: S, height: S * 1.1 }}>
      {/* ground shadow */}
      <motion.div className="absolute" style={{ left: "50%", bottom: 0, width: S * 0.66, height: S * 0.09, marginLeft: -S * 0.33, background: "radial-gradient(ellipse at center, var(--orb-shadow) 0%, transparent 70%)", filter: `blur(${Math.max(1, S * 0.02)}px)`, scaleX: shadowScale }} />
      {/* halos: sand while analyzing, soft green when something is found */}
      <motion.div className="absolute rounded-full" style={{ inset: -S * 0.12, bottom: S * 0.1 - S * 0.12, background: "radial-gradient(circle, var(--color-orb-mid) 0%, transparent 68%)", opacity: sandHalo }} />
      <motion.div className="absolute rounded-full" style={{ inset: -S * 0.18, bottom: S * 0.1 - S * 0.18, background: "radial-gradient(circle, var(--color-found) 0%, transparent 66%)", opacity: foundHalo }} />
      {/* body */}
      <motion.div
        className="absolute left-0 top-0"
        onPointerDown={() => track && jelly()}
        style={{
          width: S,
          height: S,
          borderRadius: "50%",
          background: "radial-gradient(circle at 36% 28%, var(--color-orb-hi) 0%, var(--color-orb-mid) 38%, var(--color-orb-low) 74%, var(--color-orb-edge) 100%)",
          boxShadow: `inset 0 ${-S * 0.07}px ${S * 0.14}px var(--orb-rim-dark), inset 0 ${S * 0.03}px ${S * 0.07}px var(--orb-rim-light)`,
          rotate: tilt,
          x: shake,
          y: oy,
          scaleX: sx,
          scaleY: sy,
          transformOrigin: "50% 92%",
          pointerEvents: track ? "auto" : "none",
        }}
      >
        <motion.div className="absolute" style={{ left: "16%", top: "9%", width: S * 0.36, height: S * 0.2, borderRadius: "50%", background: "var(--orb-specular)", filter: `blur(${Math.max(1, S * 0.035)}px)`, rotate: -22, x: hlX, y: hlY }} />
        <motion.div className="absolute flex justify-center" style={{ left: 0, top: S * 0.25, width: S, gap: S * 0.16, x: eyeX, y: eyeY }}>
          {eye(worryL)}
          {eye(worryR)}
        </motion.div>
      </motion.div>
      {/* sleeping: z z */}
      {live && effective === "sleepy" && (
        <>
          {[0, 1].map((i) => (
            <motion.span
              key={i}
              className="absolute font-semibold text-accent-ink"
              style={{ left: S * (0.72 + i * 0.1), top: S * 0.08, fontSize: Math.max(10, S * (0.17 - i * 0.03)) }}
              initial={{ opacity: 0, y: 0 }}
              animate={{ opacity: [0, 0.85, 0], y: [0, -S * 0.22] }}
              transition={{ duration: 3, repeat: Infinity, delay: i * 1.1, ease: "easeOut" }}
            >
              {i ? "Z" : "z"}
            </motion.span>
          ))}
        </>
      )}
    </div>
  );
}
