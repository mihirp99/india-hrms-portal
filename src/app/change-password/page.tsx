import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CardContent from "@mui/material/CardContent";
import Typography from "@mui/material/Typography";
import ColorModeToggle from "@/components/ColorModeToggle";
import { AuthCard, AuthPageShell } from "@/components/ThemeAwareSurface";
import { getCurrentUser } from "@/lib/auth/dal";
import { logoutAction } from "../login/actions";
import ChangePasswordForm from "./ChangePasswordForm";

export const metadata: Metadata = { title: "Change password" };

/**
 * Lives outside the (portal) group on purpose: a person with a temporary password is redirected here
 * by requireUser(), so this page must not call requireUser() itself (that would loop).
 */
export default async function ChangePasswordPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <AuthPageShell>
      <Box sx={{ position: "absolute", top: 16, right: 16 }}>
        <ColorModeToggle />
      </Box>
      <AuthCard maxWidth={460}>
        <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
          <Image src="/solidcam-logo.svg" alt="SolidCAM" width={200} height={42} priority style={{ height: "auto" }} />
          <Typography variant="h5" component="h1" sx={{ mt: 3 }}>
            {user.mustChangePassword ? "Choose your own password" : "Change your password"}
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5, mb: 3 }}>
            {user.mustChangePassword
              ? `Hello ${user.name}. You signed in with a temporary password. Set a personal password to continue.`
              : `Signed in as ${user.email}.`}
          </Typography>
          <ChangePasswordForm forced={user.mustChangePassword} />
          <Box component="form" action={logoutAction} sx={{ mt: 2, textAlign: "center" }}>
            <Button type="submit" size="small" color="secondary">
              Sign out
            </Button>
          </Box>
        </CardContent>
      </AuthCard>
    </AuthPageShell>
  );
}
