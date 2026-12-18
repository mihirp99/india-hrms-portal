"use client";

import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";

/** Full-page auth backdrop that follows light/dark mode. */
export function AuthPageShell({ children }: { children: ReactNode }) {
  return (
    <Box
      component="main"
      sx={{
        position: "relative",
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        p: 2,
        background: (theme) =>
          theme.palette.mode === "dark"
            ? "radial-gradient(900px 380px at 0% -10%, rgba(211,26,34,0.22), transparent 55%), radial-gradient(700px 340px at 100% 0%, rgba(227,210,173,0.08), transparent 50%), #121212"
            : "radial-gradient(900px 380px at 0% -10%, rgba(211,26,34,0.12), transparent 55%), radial-gradient(700px 340px at 100% 0%, rgba(227,210,173,0.4), transparent 50%), #f7f4ef",
      }}
    >
      {children}
    </Box>
  );
}

export function AuthCard({ children, maxWidth = 440 }: { children: ReactNode; maxWidth?: number }) {
  return (
    <Card
      sx={{
        width: "100%",
        maxWidth,
        boxShadow: (theme) => (theme.palette.mode === "dark" ? "0 18px 50px rgba(0,0,0,0.45)" : "0 18px 50px rgba(29,29,27,0.10)"),
      }}
    >
      {children}
    </Card>
  );
}
