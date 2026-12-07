import { Appearance, Platform, useColorScheme } from "react-native";

/**
 * In-app light/dark switch.
 *
 * Every screen already reads the scheme through react-native's
 * `useColorScheme()`. Instead of editing every file, this module overrides
 * what the Appearance API reports, so ALL screens follow the toggle.
 *
 * - Default = the device/browser setting (your laptop in dark mode -> dark).
 * - Once a user taps the toggle, their choice wins and is remembered (web).
 *
 * Import this file once, early (see _layout.tsx): `import "../lib/themeMode";`
 */

export type Mode = "light" | "dark";

const KEY = "citc_theme_mode";

let override: Mode | null = null;
const rnListeners = new Set<(p: { colorScheme: Mode }) => void>();

const A: any = Appearance;
const origGet: () => any = A.getColorScheme.bind(A);
const origAdd: (fn: any) => { remove: () => void } = A.addChangeListener.bind(A);

function readSaved(): Mode | null {
  try {
    if (typeof window === "undefined") return null;
    const v = window.localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : null;
  } catch {
    return null;
  }
}

function applyToDocument(mode: Mode) {
  if (Platform.OS === "web" && typeof document !== "undefined") {
    // Makes native scrollbars / form controls match the chosen mode.
    document.documentElement.style.colorScheme = mode;
  }
}

if (Platform.OS === "web") {
  // Patch once. Components calling useColorScheme() now see our override.
  A.getColorScheme = () => override ?? origGet();
  A.addChangeListener = (fn: any) => {
    const sub = origAdd(fn);
    rnListeners.add(fn);
    return {
      remove() {
        sub.remove();
        rnListeners.delete(fn);
      },
    };
  };

  const saved = readSaved();
  if (saved) {
    override = saved;
    applyToDocument(saved);
  }
}

export function setThemeMode(mode: Mode) {
  override = mode;

  try {
    if (typeof window !== "undefined") window.localStorage.setItem(KEY, mode);
  } catch {
    /* storage unavailable, the choice just won't persist */
  }

  applyToDocument(mode);

  if (Platform.OS === "web") {
    rnListeners.forEach((fn) => fn({ colorScheme: mode }));
  } else if (typeof (Appearance as any).setColorScheme === "function") {
    (Appearance as any).setColorScheme(mode);
  }
}

export function useThemeMode() {
  const scheme = (useColorScheme() ?? "light") as Mode;
  return {
    mode: scheme,
    isDark: scheme === "dark",
    toggle: () => setThemeMode(scheme === "dark" ? "light" : "dark"),
  };
}