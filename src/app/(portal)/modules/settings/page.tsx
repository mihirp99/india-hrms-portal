import type { Metadata } from "next";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { requireModule } from "@/lib/auth/dal";
import { getCompanySettings } from "@/modules/settings/queries";
import { BUSINESS_HOURS_SUMMARY, COMPANY_TIME_ZONE_LABEL, WORKING_WEEK_SUMMARY } from "@/modules/settings/rules";
import SettingsForm from "./SettingsForm";

export const metadata: Metadata = { title: "Company settings" };

export default async function SettingsPage() {
  await requireModule("settings");
  const settings = await getCompanySettings();

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h4" component="h1">
          Company settings
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 720 }}>
          Only Admin, Super Admin and Technical Admin (IT) can open this page. Save the company profile and logo here. The working week and time zone stay as the company policy already uses them.
        </Typography>
      </Box>

      {!settings.saved && (
        <Card variant="outlined">
          <CardContent>
            <Typography sx={{ fontWeight: 600 }}>Nothing is saved yet.</Typography>
            <Typography variant="body2" color="text.secondary">
              Fill in the company profile and save. Until then the portal keeps the SolidCAM name and logo.
            </Typography>
          </CardContent>
        </Card>
      )}

      <Card variant="outlined">
        <CardContent>
          <Typography variant="h6" component="h2">
            Working week and time
          </Typography>
          <Typography sx={{ mt: 1 }}>{WORKING_WEEK_SUMMARY}</Typography>
          <Typography sx={{ mt: 0.5 }}>Business hours: {BUSINESS_HOURS_SUMMARY}</Typography>
          <Typography sx={{ mt: 0.5 }}>Time zone: {COMPANY_TIME_ZONE_LABEL}. All portal times are shown in IST.</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            These rules are not edited here. Leave, work from home and attendance already count days with this working week.
          </Typography>
        </CardContent>
      </Card>

      <SettingsForm settings={settings} />
    </Stack>
  );
}
