import type { Metadata } from "next";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import BadgeOutlined from "@mui/icons-material/BadgeOutlined";
import CakeOutlined from "@mui/icons-material/CakeOutlined";
import LocationOnOutlined from "@mui/icons-material/LocationOnOutlined";
import PersonOutlined from "@mui/icons-material/PersonOutlined";
import WorkOutlineOutlined from "@mui/icons-material/WorkOutlineOutlined";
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
import { canEditOwnContact, canViewOwnStatutory, NO_EMPLOYEE_MESSAGE } from "@/modules/my-profile/rules";
import { PersonAvatar, StatusChip } from "@/app/(portal)/modules/employees/EmployeeParts";
import ProfileEditor, { ReadOnlyFact } from "./ProfileEditor";

export const metadata: Metadata = { title: "My profile" };

export default async function MyProfilePage() {
  const user = await requireModule("my-profile");
  const profile = await getOwnProfile(user.id);
  const details = profile?.details;

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h4" component="h1">
          My profile
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 760 }}>
          Your own employee details. You can update personal, family, address, emergency and statutory information. Name, date of birth, gender and job details stay read-only. Ask HR if those need to change.
        </Typography>
      </Box>

      {!profile || !details ? (
        <Alert severity="info" variant="outlined">
          <Typography sx={{ fontWeight: 700 }}>Your login is not linked to an employee record</Typography>
          <Typography variant="body2">{NO_EMPLOYEE_MESSAGE}</Typography>
        </Alert>
      ) : (
        <>
          {!canEditOwnContact(profile.status) && (
            <Alert severity="info" variant="outlined">
              This profile can be viewed, but it can no longer be edited. Ask HR if a detail needs to change.
            </Alert>
          )}

          <Card variant="outlined" sx={{ p: { xs: 2, sm: 2.5 } }}>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ alignItems: { sm: "center" } }}>
              <PersonAvatar firstName={profile.firstName} lastName={profile.lastName} size={64} />
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography variant="h5" component="h2">
                  {profile.name}
                </Typography>
                <Typography color="text.secondary">
                  {profile.employeeCode} · {profile.designation} · {profile.department}
                </Typography>
              </Box>
              <StatusChip status={profile.status} size="medium" />
            </Stack>
          </Card>

          <Stack spacing={1.5}>
            <Typography variant="h6" component="h2">
              Employee overview
            </Typography>
            <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))", lg: "repeat(3, minmax(0, 1fr))" } }}>
              <ReadOnlyFact icon={<PersonOutlined fontSize="small" />} label="Employee name" value={profile.name} />
              <ReadOnlyFact icon={<BadgeOutlined fontSize="small" />} label="Employee code" value={profile.employeeCode} />
              <ReadOnlyFact icon={<WorkOutlineOutlined fontSize="small" />} label="Department" value={profile.department} />
              <ReadOnlyFact icon={<WorkOutlineOutlined fontSize="small" />} label="Designation" value={profile.designation} />
              <ReadOnlyFact icon={<LocationOnOutlined fontSize="small" />} label="Location" value={profile.location} />
              <ReadOnlyFact icon={<BadgeOutlined fontSize="small" />} label="Employment status" value={STATUS_LABELS[profile.status]} />
            </Box>
          </Stack>

          <Stack spacing={1.5}>
            <Typography variant="h6" component="h2">
              Employment information
            </Typography>
            <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))", lg: "repeat(3, minmax(0, 1fr))" } }}>
              <ReadOnlyFact icon={<BadgeOutlined fontSize="small" />} label="Employee code" value={profile.employeeCode} />
              <ReadOnlyFact icon={<PersonOutlined fontSize="small" />} label="Work email" value={profile.workEmail} />
              <ReadOnlyFact icon={<WorkOutlineOutlined fontSize="small" />} label="Department" value={profile.department} />
              <ReadOnlyFact icon={<WorkOutlineOutlined fontSize="small" />} label="Designation" value={profile.designation} />
              <ReadOnlyFact icon={<LocationOnOutlined fontSize="small" />} label="Location" value={profile.location} />
              <ReadOnlyFact icon={<PersonOutlined fontSize="small" />} label="Reporting manager" value={profile.reportingManager ?? "Not set"} />
              <ReadOnlyFact icon={<WorkOutlineOutlined fontSize="small" />} label="Employment type" value={EMPLOYMENT_TYPE_LABELS[profile.employmentType]} />
              <ReadOnlyFact icon={<BadgeOutlined fontSize="small" />} label="Employment status" value={STATUS_LABELS[profile.status]} />
              <ReadOnlyFact icon={<WorkOutlineOutlined fontSize="small" />} label="Work mode" value={profile.workMode ? WORK_MODE_LABELS[profile.workMode] : "-"} />
              <ReadOnlyFact icon={<CakeOutlined fontSize="small" />} label="Date of joining" value={formatCalendarDate(profile.dateOfJoining)} />
            </Box>
          </Stack>

          <ProfileEditor
            data={{
              dateOfBirth: profile.dateOfBirth ? formatCalendarDate(profile.dateOfBirth) : "",
              gender: profile.gender ? GENDER_LABELS[profile.gender] : "",
              personalEmail: profile.personalEmail ?? "",
              workEmail: profile.workEmail,
              canEditWorkEmail: profile.onboardingOpen,
              phone: formatIndianMobile(profile.phone) === "-" ? "" : formatIndianMobile(profile.phone),
              panNumber: "",
              aadhaarNumber: "",
              uanNumber: "",
              fatherName: details.fatherName ?? "",
              motherName: details.motherName ?? "",
              hasSpouse: details.hasSpouse === true ? "YES" : details.hasSpouse === false ? "NO" : "",
              spouseName: details.spouseName ?? "",
              spouseRelation: details.spouseRelation ?? "",
              emergencyContactName: profile.emergencyContactName ?? "",
              emergencyContactRelation: details.emergencyContactRelation ?? "",
              emergencyContactPhone: formatIndianMobile(profile.emergencyContactPhone) === "-" ? "" : formatIndianMobile(profile.emergencyContactPhone),
              emergencyContactAddress: details.emergencyContactAddress ?? "",
              permanentLine1: details.permanentLine1 ?? profile.address ?? "",
              permanentLine2: details.permanentLine2 ?? "",
              permanentCountry: details.permanentCountry ?? "",
              permanentState: details.permanentState ?? "",
              permanentCity: details.permanentCity ?? "",
              permanentPin: details.permanentPin ?? "",
              currentSameAsPermanent: details.currentSameAsPermanent,
              currentLine1: details.currentLine1 ?? "",
              currentLine2: details.currentLine2 ?? "",
              currentCountry: details.currentCountry ?? "",
              currentState: details.currentState ?? "",
              currentCity: details.currentCity ?? "",
              currentPin: details.currentPin ?? "",
              hideStatutory: !canViewOwnStatutory(user.role),
              masks: canViewOwnStatutory(user.role)
                ? {
                    panNumber: details.masks.panNumber,
                    aadhaarLast4: details.masks.aadhaarLast4,
                    uanNumber: details.masks.uanNumber,
                  }
                : {},
              documents: canViewOwnStatutory(user.role)
                ? details.documents.map((doc) => ({
                    id: doc.id,
                    kind: doc.kind,
                    originalName: doc.originalName,
                    contentType: doc.contentType,
                    byteSize: doc.byteSize,
                  }))
                : [],
              legacyAddress: profile.address ?? "",
              canEdit: canEditOwnContact(profile.status),
            }}
          />
          <Chip size="small" variant="outlined" label="Profile photo is not stored yet. Initials are shown instead." sx={{ alignSelf: "flex-start" }} />
        </>
      )}
    </Stack>
  );
}
