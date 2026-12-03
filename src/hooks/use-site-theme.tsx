import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type SiteTheme = "dark" | "light";

const SITE_THEME_STORAGE_KEY = "creare_site_theme";

interface SiteThemeContextValue {
  theme: SiteTheme;
  isDark: boolean;
  isLight: boolean;
  setTheme: (theme: SiteTheme) => void;
  toggleTheme: () => void;
}

const SiteThemeContext = createContext<SiteThemeContextValue>({
  theme: "dark",
  isDark: true,
  isLight: false,
  setTheme: () => {},
  toggleTheme: () => {},
});

function readInitialSiteTheme(): SiteTheme {
  if (typeof window === "undefined") return "dark";
  try {
    const saved = window.localStorage.getItem(SITE_THEME_STORAGE_KEY);
    return saved === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

/** Provides persistent Dark / Light mode state for public website routes and navbar controls. */
export function SiteThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<SiteTheme>(readInitialSiteTheme);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(SITE_THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, [theme]);

  const setTheme = (next: SiteTheme) => setThemeState(next);
  const toggleTheme = () => setThemeState((prev) => (prev === "dark" ? "light" : "dark"));

  return (
    <SiteThemeContext.Provider
      value={{
        theme,
        isDark: theme === "dark",
        isLight: theme === "light",
        setTheme,
        toggleTheme,
      }}
    >
      {children}
    </SiteThemeContext.Provider>
  );
}

/** Reads the active public website theme and toggle handler. */
export function useSiteTheme(): SiteThemeContextValue {
  return useContext(SiteThemeContext);
}
