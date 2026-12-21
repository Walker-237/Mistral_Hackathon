"use client";
import { motion } from "framer-motion";

/** Veille's presence. Breathes slowly; pulses fast while it is "thinking". Frozen under prefers-reduced-motion (MotionConfig). */
export default function Orb({ size = 96, thinking = false, still = false }: { size?: number; thinking?: boolean; still?: boolean }) {
  return (
    <motion.div
      className="orb shrink-0"
      style={{ width: size, height: size }}
      aria-hidden
      animate={still ? undefined : { scale: thinking ? [1, 1.14, 0.98, 1.1, 1] : [1, 1.06, 1], filter: thinking ? ["saturate(1)", "saturate(1.4)", "saturate(1)"] : ["saturate(1)", "saturate(1.15)", "saturate(1)"] }}
      transition={{ duration: thinking ? 1.4 : 5, repeat: Infinity, ease: "easeInOut" }}
    />
  );
}
