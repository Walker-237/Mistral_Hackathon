"use client";
import { motion } from "framer-motion";

/** Re-mounted on each navigation: a soft spring entrance for every page (the header stays in place). */
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 240, damping: 26 }}>
      {children}
    </motion.div>
  );
}
