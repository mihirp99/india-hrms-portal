import type { Metadata } from "next";
import Image from "next/image";
import Box from "@mui/material/Box";
import CardContent from "@mui/material/CardContent";
import Typography from "@mui/material/Typography";
import ColorModeToggle from "@/components/ColorModeToggle";
import { AuthCard, AuthPageShell } from "@/components/ThemeAwareSurface";
import { readResetToken } from "@/lib/auth/password-reset";
import ResetPasswordForm from "./ResetPasswordForm";

export const metadata: Metadata = { title: "Reset password" };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const raw = (await searchParams).token;
  const token = typeof raw === "string" ? raw : "";
  const account = token ? await readResetToken(token) : null;

  return (
    <AuthPageShell>
      <Box sx={{ position: "absolute", top: 16, right: 16 }}>
        <ColorModeToggle />
      </Box>
      <AuthCard>
        <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
          <Image src="/solidcam-logo.svg" alt="SolidCAM" width={200} height={42} priority style={{ height: "auto" }} />
          <Typography variant="h5" component="h1" sx={{ mt: 3 }}>
            Choose a new password
          </Typography>
          {account ? (
            <>
              <Typography color="text.secondary" sx={{ mt: 0.5, mb: 3 }}>
                Resetting the password for {account.email}.
              </Typography>
              <ResetPasswordForm token={token} />
            </>
          ) : (
            <Typography color="text.secondary" sx={{ mt: 0.5, mb: 3 }}>
              This reset link is invalid or has expired. <a href="/forgot-password">Request a new link</a>.
            </Typography>
          )}
        </CardContent>
      </AuthCard>
    </AuthPageShell>
  );
}
