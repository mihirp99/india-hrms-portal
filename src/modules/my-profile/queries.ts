import "server-only";
import { db } from "@/lib/db";
import { dbDateToIso } from "@/modules/employees/schema";
import { readSensitiveView } from "@/modules/employees/sensitive";
import { formatAddress } from "./rules";

const detailSelect = {
  fatherName: true,
  motherName: true,
  hasSpouse: true,
  spouseName: true,
  spouseRelation: true,
  emergencyContactRelation: true,
  emergencyContactAddress: true,
  permanentLine1: true,
  permanentLine2: true,
  permanentCountry: true,
  permanentState: true,
  permanentCity: true,
  permanentPin: true,
  currentSameAsPermanent: true,
  currentLine1: true,
  currentLine2: true,
  currentCountry: true,
  currentState: true,
  currentCity: true,
  currentPin: true,
} as const;

const documentSelect = {
  id: true,
  kind: true,
  originalName: true,
  contentType: true,
  byteSize: true,
  updatedAt: true,
} as const;

function emptyDetails() {
  return {
    fatherName: null,
    motherName: null,
    hasSpouse: null as boolean | null,
    spouseName: null,
    spouseRelation: null as "HUSBAND" | "WIFE" | null,
    emergencyContactRelation: null,
    emergencyContactAddress: null,
    permanentLine1: null,
    permanentLine2: null,
    permanentCountry: null,
    permanentState: null,
    permanentCity: null,
    permanentPin: null,
    currentSameAsPermanent: false,
    currentLine1: null,
    currentLine2: null,
    currentCountry: null,
    currentState: null,
    currentCity: null,
    currentPin: null,
  };
}

/** Profile details for one employee. Never returns a plain PAN, Aadhaar or UAN. */
export async function getProfileDetails(employeeId: string) {
  const [details, documents, sensitive] = await Promise.all([
    db.employeeProfileDetails.findUnique({ where: { employeeId }, select: detailSelect }),
    db.employeeProfileDocument.findMany({ where: { employeeId }, select: documentSelect, orderBy: { kind: "asc" } }),
    readSensitiveView(employeeId),
  ]);
  const row = details ?? emptyDetails();
  const permanent = {
    line1: row.permanentLine1,
    line2: row.permanentLine2,
    country: row.permanentCountry,
    state: row.permanentState,
    city: row.permanentCity,
    pin: row.permanentPin,
  };
  const current = {
    line1: row.currentLine1,
    line2: row.currentLine2,
    country: row.currentCountry,
    state: row.currentState,
    city: row.currentCity,
    pin: row.currentPin,
  };
  return {
    ...row,
    permanentText: formatAddress(permanent),
    currentText: formatAddress(current),
    documents,
    masks: sensitive.state === "ok" ? sensitive.masks : {},
    sensitiveState: sensitive.state,
    sensitiveMessage: sensitive.state === "unavailable" ? sensitive.message : null,
  };
}

export type ProfileDetails = Awaited<ReturnType<typeof getProfileDetails>>;

/** The signed-in person's own employee record. Statutory numbers are returned only as masks. */
export async function getOwnProfile(userId: string) {
  const e = await db.employee.findUnique({
    where: { userId },
    select: {
      id: true,
      employeeCode: true,
      firstName: true,
      lastName: true,
      workEmail: true,
      personalEmail: true,
      phone: true,
      dateOfBirth: true,
      gender: true,
      dateOfJoining: true,
      dateOfLeaving: true,
      employmentType: true,
      status: true,
      workMode: true,
      address: true,
      emergencyContactName: true,
      emergencyContactPhone: true,
      department: { select: { name: true } },
      designation: { select: { name: true } },
      location: { select: { name: true } },
      reportingManager: { select: { firstName: true, lastName: true, employeeCode: true } },
      onboarding: { select: { status: true } },
    },
  });
  if (!e) return null;
  const details = await getProfileDetails(e.id);
  return {
    id: e.id,
    employeeCode: e.employeeCode,
    firstName: e.firstName,
    lastName: e.lastName,
    name: `${e.firstName} ${e.lastName}`.trim(),
    workEmail: e.workEmail,
    personalEmail: e.personalEmail,
    phone: e.phone,
    dateOfBirth: e.dateOfBirth ? dbDateToIso(e.dateOfBirth) : null,
    gender: e.gender,
    dateOfJoining: dbDateToIso(e.dateOfJoining),
    dateOfLeaving: e.dateOfLeaving ? dbDateToIso(e.dateOfLeaving) : null,
    employmentType: e.employmentType,
    status: e.status,
    workMode: e.workMode,
    address: e.address,
    emergencyContactName: e.emergencyContactName,
    emergencyContactPhone: e.emergencyContactPhone,
    department: e.department.name,
    designation: e.designation.name,
    location: e.location.name,
    reportingManager: e.reportingManager ? `${e.reportingManager.firstName} ${e.reportingManager.lastName}`.trim() : null,
    onboardingOpen: e.onboarding?.status === "NOT_STARTED" || e.onboarding?.status === "IN_PROGRESS",
    details,
  };
}

export type OwnProfile = NonNullable<Awaited<ReturnType<typeof getOwnProfile>>>;

export async function getProfileDocumentForFile(id: string) {
  return db.employeeProfileDocument.findUnique({
    where: { id },
    select: { id: true, employeeId: true, kind: true, originalName: true, storedName: true, contentType: true },
  });
}

export async function viewerEmployeeId(userId: string): Promise<string | null> {
  const row = await db.employee.findUnique({ where: { userId }, select: { id: true } });
  return row?.id ?? null;
}
