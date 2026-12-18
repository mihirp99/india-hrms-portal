"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import Button, { type ButtonProps } from "@mui/material/Button";
import CardActionArea, { type CardActionAreaProps } from "@mui/material/CardActionArea";

/**
 * MUI buttons that navigate. They are client components because a Server Component
 * cannot pass `component={Link}` (a function) down to MUI. Use these instead of
 * writing `<Button component={Link}>` in a page. Add more props to the lists below if you need them.
 */
interface LinkButtonProps {
  href: string;
  children: ReactNode;
  variant?: ButtonProps["variant"];
  color?: ButtonProps["color"];
  size?: ButtonProps["size"];
  disabled?: ButtonProps["disabled"];
  startIcon?: ReactNode;
  endIcon?: ReactNode;
  sx?: ButtonProps["sx"];
}

export function LinkButton({ href, children, ...rest }: LinkButtonProps) {
  return (
    <Button component={Link} href={href} {...rest}>
      {children}
    </Button>
  );
}

interface LinkCardActionAreaProps {
  href: string;
  children: ReactNode;
  sx?: CardActionAreaProps["sx"];
}

export function LinkCardActionArea({ href, children, ...rest }: LinkCardActionAreaProps) {
  return (
    <CardActionArea component={Link} href={href} {...rest}>
      {children}
    </CardActionArea>
  );
}
