"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";

const key = "twinlabs-theme";

function apply(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark);
  window.dispatchEvent(new Event("twinlabs:theme"));
}

function subscribe(notify: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) apply(event.newValue === "dark");
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener("twinlabs:theme", notify);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("twinlabs:theme", notify);
  };
}

export function useDarkMode() {
  return useSyncExternalStore(subscribe, () => document.documentElement.classList.contains("dark"), () => false);
}

export function ThemeToggle() {
  const dark = useDarkMode();
  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  function toggle() {
    const next = !document.documentElement.classList.contains("dark");
    apply(next);
    try {
      localStorage.setItem(key, next ? "dark" : "light");
    } catch {
      // Private windows may disable storage. The current tab can still change themes.
    }
  }
  return (
    <button type="button" title={label} aria-label={label} onClick={toggle} className="theme-switch">
      <Moon size={17} aria-hidden="true" className="night-icon"/>
      <Sun size={18} aria-hidden="true" className="day-icon"/>
    </button>
  );
}
