"use client";
import { useEffect, useState } from "react";
import { useTheme } from "@/store/theme-provider";

/** Resolves design tokens to concrete colours for libraries (charts) that need them. */
export function useThemeColors() {
  const { theme } = useTheme();
  const read = () => {
    if (typeof window === "undefined") return { primary: "#de142b", fg: "#0e0e10", muted: "#686870", border: "#e0e0e5", surface: "#f5f5f7", bg: "#fff" };
    const s = getComputedStyle(document.documentElement);
    const v = (n: string) => `rgb(${s.getPropertyValue(`--${n}`).trim().split(" ").join(",")})`;
    return { primary: v("primary"), fg: v("fg"), muted: v("muted"), border: v("border"), surface: v("surface"), bg: v("bg") };
  };
  const [colors, setColors] = useState(read);
  useEffect(() => {
    const t = window.setTimeout(() => setColors(read()), 30);
    return () => window.clearTimeout(t);
  }, [theme]);
  return colors;
}
