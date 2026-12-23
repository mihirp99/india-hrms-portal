"use client";

import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import Typography from "@mui/material/Typography";
import { brand } from "@/brand";

export function AttendanceHero({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <Box
      sx={{
        p: { xs: 2.5, md: 3 },
        borderRadius: 3,
        background: (theme) =>
          theme.palette.mode === "dark"
            ? `linear-gradient(120deg, ${theme.palette.background.paper} 0%, #2a1718 55%, #1c1c1c 100%)`
            : `linear-gradient(120deg, #fff 0%, ${brand.paper} 45%, #fbe6e7 100%)`,
        border: "1px solid",
        borderColor: "divider",
      }}
    >
      <Typography variant="h4" component="h1" sx={{ fontFamily: "var(--font-heading), Georgia, serif", fontWeight: 700 }}>
        {title}
      </Typography>
      <Typography color="text.secondary" sx={{ mt: 0.75, maxWidth: 720 }}>
        {subtitle}
      </Typography>
    </Box>
  );
}

export function AttendanceHintCard({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <Card sx={{ p: 2.25, height: "100%", bgcolor: "background.paper" }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.75 }}>
        {title}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        {text}
      </Typography>
      {action}
    </Card>
  );
}
