import "server-only";
import { db } from "@/lib/db";
import { dbDateToIso } from "@/modules/employees/schema";

/** The signed-in person's own employee record. Never loads sensitive PAN, Aadhaar, bank or UAN columns. */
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
    },
  });
  if (!e) return null;
  return {
    id: e.id,
    employeeCode: e.employeeCode,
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
  };
}

export type OwnProfile = NonNullable<Awaited<ReturnType<typeof getOwnProfile>>>;
