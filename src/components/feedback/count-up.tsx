"use client";
import { animate, useMotionValue, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";

export function CountUp({ value, format, duration = 0.9 }: { value: number; format: (n: number) => string; duration?: number }) {
  const mv = useMotionValue(0);
  const reduced = useReducedMotion();
  const [text, setText] = useState(format(0));
  const first = useRef(true);

  useEffect(() => {
    const from = first.current ? 0 : mv.get();
    first.current = false;
    if (reduced) { setText(format(value)); mv.set(value); return; }
    const c = animate(from, value, { duration: from === 0 ? duration : 0.4, ease: [0.22, 1, 0.36, 1], onUpdate: (v) => { mv.set(v); setText(format(v)); } });
    return () => c.stop();
  }, [value, duration, format, mv, reduced]);

  return <span className="tabular">{text}</span>;
}
