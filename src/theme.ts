"use client";

import { createTheme } from "@mui/material/styles";

/** SolidCAM brand colours taken from the official logo: red, near-black and warm gold. */
export const brand = {
  red: "#d31a22",
  redDark: "#a32618",
  black: "#1d1d1b",
  gold: "#e3d2ad",
  goldSoft: "#f6e5c3",
  paper: "#f7f4ef",
} as const;

export const theme = createTheme({
  palette: {
    primary: { main: brand.red, dark: brand.redDark, contrastText: "#ffffff" },
    secondary: { main: brand.black, contrastText: "#ffffff" },
    background: { default: brand.paper, paper: "#ffffff" },
    text: { primary: "#191916", secondary: "#554f4e" },
    divider: "#e8e0d4",
  },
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
    MuiCard: {
      defaultProps: { variant: "outlined" },
      styleOverrides: { root: { borderColor: "#e8e0d4" } },
    },
    MuiChip: { styleOverrides: { root: { fontWeight: 600 } } },
    MuiTableCell: {
      styleOverrides: { head: { fontWeight: 700, backgroundColor: "#faf7f1" } },
    },
  },
});
