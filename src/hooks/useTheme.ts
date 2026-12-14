import { useEffect, useState } from "react";

export type Theme = "light" | "dark";

const STORAGE_KEY = "rillx:theme";

function readInitialTheme(): Theme {
  if (typeof window === "undefined") return "light";
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    /* Storage may be unavailable in restricted contexts. */
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(readInitialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector<HTMLMetaElement>(
      'meta[name="theme-color"]',
    );
    if (meta) {
      meta.content = theme === "dark" ? "#0a101b" : "#f9fafc";
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      /* Ignore storage quota or private-mode errors. */
    }
  }, [theme]);

  const toggle = () => setTheme((current) => (current === "dark" ? "light" : "dark"));

  return { theme, setTheme, toggle };
}
