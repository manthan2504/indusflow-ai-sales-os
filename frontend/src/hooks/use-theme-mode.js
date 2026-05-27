"use client";

import { useCallback, useEffect, useState } from "react";

function resolveTheme() {
  if (typeof document === "undefined") return "dark";

  if (document.documentElement.classList.contains("dark")) return "dark";
  if (document.documentElement.classList.contains("light")) return "light";

  if (typeof window !== "undefined") {
    const saved = localStorage.getItem("theme");
    if (saved === "dark" || saved === "light") return saved;

    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  return "dark";
}

export function applyTheme(theme) {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("dark", theme === "dark");
  document.documentElement.classList.toggle("light", theme !== "dark");
  document.documentElement.setAttribute("data-theme", theme === "dark" ? "encon-dark" : "encon-light");
}

export function useThemeMode() {
  const [theme, setTheme] = useState("dark");

  useEffect(() => {
    const nextTheme = resolveTheme();
    setTheme(nextTheme);
    applyTheme(nextTheme);

    function handleThemeChange(event) {
      const detailTheme = event?.detail;
      const updatedTheme = detailTheme === "dark" || detailTheme === "light" ? detailTheme : resolveTheme();
      setTheme(updatedTheme);
      applyTheme(updatedTheme);
    }

    function handleStorage(event) {
      if (event.key === "theme") {
        handleThemeChange({ detail: event.newValue });
      }
    }

    window.addEventListener("themechange", handleThemeChange);
    window.addEventListener("storage", handleStorage);

    return () => {
      window.removeEventListener("themechange", handleThemeChange);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const toggleTheme = useCallback(() => {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    localStorage.setItem("theme", nextTheme);
    applyTheme(nextTheme);
    window.dispatchEvent(new CustomEvent("themechange", { detail: nextTheme }));
  }, [theme]);

  return {
    theme,
    isDark: theme === "dark",
    toggleTheme,
    setTheme
  };
}
