"use client";

import { createTheme, type ThemeOptions } from "@mui/material/styles";
import { brand } from "@/brand";

export { brand };

const shared: ThemeOptions = {
  shape: { borderRadius: 12 },
  typography: {
    fontFamily: "var(--font-body), 'Segoe UI', sans-serif",
    h1: { fontFamily: "var(--font-heading), Georgia, serif", fontWeight: 700 },
    h2: { fontFamily: "var(--font-heading), Georgia, serif", fontWeight: 700 },
    h3: { fontFamily: "var(--font-heading), Georgia, serif", fontWeight: 700 },
    h4: { fontFamily: "var(--font-heading), Georgia, serif", fontWeight: 700 },
    h5: { fontFamily: "var(--font-heading), Georgia, serif", fontWeight: 600 },
    h6: { fontFamily: "var(--font-heading), Georgia, serif", fontWeight: 600 },
    button: { textTransform: "none", fontWeight: 600 },
  },
  components: {
    MuiButton: { defaultProps: { disableElevation: true } },
    MuiChip: { styleOverrides: { root: { fontWeight: 600 } } },
  },
};

export function createAppTheme(mode: "light" | "dark") {
  const isDark = mode === "dark";
  return createTheme({
    ...shared,
    palette: {
      mode,
      primary: { main: brand.red, dark: brand.redDark, contrastText: "#ffffff" },
      secondary: isDark
        ? { main: "#e8e4dc", contrastText: "#121212" }
        : { main: brand.black, contrastText: "#ffffff" },
      background: isDark
        ? { default: "#121212", paper: "#1c1c1c" }
        : { default: brand.paper, paper: "#ffffff" },
      text: isDark
        ? { primary: "#f3efe8", secondary: "#b7b0a6" }
        : { primary: "#191916", secondary: "#554f4e" },
      divider: isDark ? "rgba(243,239,232,0.12)" : "#e8e0d4",
    },
    components: {
      ...shared.components,
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            backgroundColor: isDark ? "#121212" : brand.paper,
            color: isDark ? "#f3efe8" : "#191916",
          },
        },
      },
      MuiCard: {
        defaultProps: { variant: "outlined" as const },
        styleOverrides: {
          root: {
            borderColor: isDark ? "rgba(243,239,232,0.12)" : "#e8e0d4",
            backgroundImage: "none",
          },
        },
      },
      MuiAppBar: {
        styleOverrides: {
          root: {
            backgroundImage: "none",
          },
        },
      },
      MuiDrawer: {
        styleOverrides: {
          paper: {
            backgroundImage: "none",
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          head: {
            fontWeight: 700,
            backgroundColor: isDark ? "#242424" : "#faf7f1",
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: "none",
          },
        },
      },
    },
  });
}

/** Default light theme kept for any static imports that still expect `theme`. */
export const theme = createAppTheme("light");
