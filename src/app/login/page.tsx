import type { Metadata } from "next";
import Image from "next/image";
import Box from "@mui/material/Box";
import CardContent from "@mui/material/CardContent";
import Typography from "@mui/material/Typography";
import ColorModeToggle from "@/components/ColorModeToggle";
import { AuthCard, AuthPageShell } from "@/components/ThemeAwareSurface";
import { ROLE_LABELS } from "@/lib/rbac/roles";
import { TEST_PASSWORD, TEST_USERS } from "@/lib/test-users";
import { companyLogoSrc } from "@/modules/settings/queries";
import LoginForm, { type QuickLogin } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const resetDone = (await searchParams).reset === "1";
  // Test-login shortcuts only appear when explicitly enabled AND never in production.
  const showTestLogins = process.env.SHOW_TEST_LOGINS === "true" && process.env.NODE_ENV !== "production";
  const quickLogins: QuickLogin[] = showTestLogins
    ? TEST_USERS.map((u) => ({ label: ROLE_LABELS[u.role], email: u.email, password: TEST_PASSWORD }))
    : [];
  const logoSrc = await companyLogoSrc();

  return (
    <AuthPageShell>
      <Box sx={{ position: "absolute", top: 16, right: 16 }}>
        <ColorModeToggle />
      </Box>
      <AuthCard>
        <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
          {logoSrc.startsWith("/api/") ? (
            // The uploaded logo is served by our own route, so it is not passed through the image optimizer.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoSrc} alt="Company logo" style={{ display: "block", maxWidth: 220, maxHeight: 56, width: "auto", height: "auto", objectFit: "contain" }} />
          ) : (
            <Image src={logoSrc} alt="SolidCAM - The Ecosystem for Digital Manufacturing" width={220} height={46} priority style={{ height: "auto" }} />
          )}
          <Typography variant="h5" component="h1" sx={{ mt: 3 }}>
            India HRMS portal
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5, mb: 3 }}>
            Sign in to see your dashboard, attendance and leave.
          </Typography>
          {resetDone && (
            <Typography color="success.main" sx={{ mb: 2 }}>
              Your password was updated. Sign in with the new password.
            </Typography>
          )}
          <LoginForm quickLogins={quickLogins} />
        </CardContent>
      </AuthCard>
    </AuthPageShell>
  );
}
