import type { Metadata } from "next";
import Image from "next/image";
import Box from "@mui/material/Box";
import CardContent from "@mui/material/CardContent";
import Typography from "@mui/material/Typography";
import ColorModeToggle from "@/components/ColorModeToggle";
import { AuthCard, AuthPageShell } from "@/components/ThemeAwareSurface";
import ForgotPasswordForm from "./ForgotPasswordForm";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return (
    <AuthPageShell>
      <Box sx={{ position: "absolute", top: 16, right: 16 }}>
        <ColorModeToggle />
      </Box>
      <AuthCard>
        <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
          <Image src="/solidcam-logo.svg" alt="SolidCAM" width={200} height={42} priority style={{ height: "auto" }} />
          <Typography variant="h5" component="h1" sx={{ mt: 3 }}>
            Forgot password
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5, mb: 3 }}>
            Enter your work email. If it belongs to an active portal account, we will send a link to choose a new password.
          </Typography>
          <ForgotPasswordForm />
        </CardContent>
      </AuthCard>
    </AuthPageShell>
  );
}
