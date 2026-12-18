import type { Metadata } from "next";
import Image from "next/image";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Typography from "@mui/material/Typography";
import { ROLE_LABELS } from "@/lib/rbac/roles";
import { TEST_PASSWORD, TEST_USERS } from "@/lib/test-users";
import { companyLogoSrc } from "@/modules/settings/queries";
import LoginForm, { type QuickLogin } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  // Test-login shortcuts only appear when explicitly enabled AND never in production.
  const showTestLogins = process.env.SHOW_TEST_LOGINS === "true" && process.env.NODE_ENV !== "production";
  const quickLogins: QuickLogin[] = showTestLogins
    ? TEST_USERS.map((u) => ({ label: ROLE_LABELS[u.role], email: u.email, password: TEST_PASSWORD }))
    : [];
  const logoSrc = await companyLogoSrc();

  return (
    <Box
      component="main"
      sx={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        p: 2,
        background:
          "radial-gradient(900px 380px at 0% -10%, rgba(211,26,34,0.12), transparent 55%), radial-gradient(700px 340px at 100% 0%, rgba(227,210,173,0.4), transparent 50%), #f7f4ef",
      }}
    >
      <Card sx={{ width: "100%", maxWidth: 440, boxShadow: "0 18px 50px rgba(29,29,27,0.10)" }}>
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
          <LoginForm quickLogins={quickLogins} />
        </CardContent>
      </Card>
    </Box>
  );
}
