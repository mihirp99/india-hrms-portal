"use client";

import type { ReactNode } from "react";
import Divider from "@mui/material/Divider";
import Stack, { type StackProps } from "@mui/material/Stack";

/**
 * MUI Stack with a line between rows. It is a client component so the divider
 * is created on the client, inside the dashboard cards.
 */
export function DividedStack({ children, sx }: { children: ReactNode; sx?: StackProps["sx"] }) {
  return (
    <Stack divider={<Divider flexItem />} sx={sx}>
      {children}
    </Stack>
  );
}
