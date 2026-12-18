import type { Metadata } from "next";
import type { ReactNode } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { requireModule } from "@/lib/auth/dal";
import {
  EMPLOYMENT_TYPE_LABELS,
  GENDER_LABELS,
  STATUS_LABELS,
  WORK_MODE_LABELS,
  formatCalendarDate,
  formatIndianMobile,
} from "@/modules/employees/schema";
import { getOwnProfile } from "@/modules/my-profile/queries";
import { canEditOwnContact, NO_EMPLOYEE_MESSAGE } from "@/modules/my-profile/rules";
import ContactForm from "./ContactForm";

export const metadata: Metadata = { title: "My profile" };

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "200px 1fr" }, gap: 0.5, py: 0.75 }}>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>
        {children || "-"}
      </Typography>
    </Box>
  );
}

export default async function MyProfilePage() {
  const user = await requireModule("my-profile");
  const profile = await getOwnProfile(user.id);

  return (
    <Stack spacing={3} sx={{ maxWidth: 860 }}>
      <Box>
        <Typography variant="h4" component="h1">
          My profile
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 700 }}>
          Your own employee details. You can update your personal email, mobile number, address and emergency contact. Ask HR to change your name, job details or work email.
        </Typography>
      </Box>

      {!profile ? (
        <Alert severity="info" variant="outlined">
          <Typography sx={{ fontWeight: 700 }}>Your login is not linked to an employee record</Typography>
          <Typography variant="body2">{NO_EMPLOYEE_MESSAGE}</Typography>
        </Alert>
      ) : (
        <>
          <Card variant="outlined">
            <CardContent>
              <Typography variant="h6" component="h2" sx={{ mb: 1 }}>
                {profile.name}
              </Typography>
              <Row label="Employee code">{profile.employeeCode}</Row>
              <Row label="Work email">{profile.workEmail}</Row>
              <Row label="Department">{profile.department}</Row>
              <Row label="Designation">{profile.designation}</Row>
              <Row label="Location">{profile.location}</Row>
              <Row label="Reporting manager">{profile.reportingManager ?? "Not set"}</Row>
              <Row label="Employment type">{EMPLOYMENT_TYPE_LABELS[profile.employmentType]}</Row>
              <Row label="Status">{STATUS_LABELS[profile.status]}</Row>
              <Row label="Work mode">{profile.workMode ? WORK_MODE_LABELS[profile.workMode] : "-"}</Row>
              <Row label="Date of joining">{formatCalendarDate(profile.dateOfJoining)}</Row>
              <Row label="Date of birth">{profile.dateOfBirth ? formatCalendarDate(profile.dateOfBirth) : "-"}</Row>
              <Row label="Gender">{profile.gender ? GENDER_LABELS[profile.gender] : "-"}</Row>
            </CardContent>
          </Card>

          <Card variant="outlined">
            <CardContent>
              <Typography variant="h6" component="h2" sx={{ mb: 0.5 }}>
                Contact details
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                {canEditOwnContact(profile.status)
                  ? "These are the only details you can change yourself."
                  : "This profile can no longer be edited."}
              </Typography>
              {!canEditOwnContact(profile.status) && (
                <Stack spacing={0.5} sx={{ mb: 1 }}>
                  <Row label="Personal email">{profile.personalEmail ?? "-"}</Row>
                  <Row label="Mobile number">{formatIndianMobile(profile.phone)}</Row>
                  <Row label="Address">{profile.address ?? "-"}</Row>
                  <Row label="Emergency contact">{profile.emergencyContactName ?? "-"}</Row>
                  <Row label="Emergency phone">{formatIndianMobile(profile.emergencyContactPhone)}</Row>
                </Stack>
              )}
              {canEditOwnContact(profile.status) && (
                <ContactForm
                  personalEmail={profile.personalEmail ?? ""}
                  phone={profile.phone ?? ""}
                  address={profile.address ?? ""}
                  emergencyContactName={profile.emergencyContactName ?? ""}
                  emergencyContactPhone={profile.emergencyContactPhone ?? ""}
                />
              )}
            </CardContent>
          </Card>
        </>
      )}
    </Stack>
  );
}
