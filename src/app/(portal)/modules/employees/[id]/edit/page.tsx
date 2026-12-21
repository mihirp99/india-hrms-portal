import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { LinkButton } from "@/components/LinkButton";
import { requireModule, requireRole } from "@/lib/auth/dal";
import { updateEmployeeAction } from "@/modules/employees/actions";
import { getEmployee, listFormOptions } from "@/modules/employees/queries";
import { EMPLOYEE_ROLES, fullName } from "@/modules/employees/rules";
import { dbDateToIso, idSchema } from "@/modules/employees/schema";
import { isEncryptionConfigured, storedFields } from "@/modules/employees/sensitive";
import EmployeeForm from "../../EmployeeForm";

export const metadata: Metadata = { title: "Edit employee" };

export default async function EditEmployeePage({ params }: PageProps<"/modules/employees/[id]/edit">) {
  await requireModule("employees");
  await requireRole(...EMPLOYEE_ROLES);
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();
  const employee = await getEmployee(id);
  if (!employee) notFound();

  const options = await listFormOptions({ departmentId: employee.departmentId, designationId: employee.designationId, locationId: employee.locationId });

  return (
    <Stack spacing={3} sx={{ maxWidth: 920 }}>
      <Box>
        <LinkButton href={`/modules/employees/${employee.id}`} variant="text" color="secondary" size="small" sx={{ ml: -1, mb: 1 }}>
          &larr; Back to {fullName(employee)}
        </LinkButton>
        <Typography variant="h4" component="h1">
          Edit {fullName(employee)}
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5 }}>
          Employee code {employee.employeeCode}. Status and leaving date are changed with &quot;Change status&quot; on the employee page.
        </Typography>
      </Box>
      <EmployeeForm
        mode="edit"
        action={updateEmployeeAction.bind(null, employee.id)}
        initial={{
          firstName: employee.firstName,
          lastName: employee.lastName,
          workEmail: employee.workEmail,
          personalEmail: employee.personalEmail ?? "",
          phone: employee.phone ?? "",
          dateOfBirth: dbDateToIso(employee.dateOfBirth),
          gender: employee.gender ?? "",
          dateOfJoining: dbDateToIso(employee.dateOfJoining),
          employmentType: employee.employmentType,
          workMode: employee.workMode ?? "",
          departmentId: employee.departmentId,
          designationId: employee.designationId,
          locationId: employee.locationId,
          emergencyContactName: employee.emergencyContactName ?? "",
          emergencyContactPhone: employee.emergencyContactPhone ?? "",
          address: employee.address ?? "",
        }}
        departments={options.departments}
        designations={options.designations}
        locations={options.locations}
        managers={[]}
        encryptionConfigured={isEncryptionConfigured()}
        storedSensitive={storedFields(employee.sensitive)}
        cancelHref={`/modules/employees/${employee.id}`}
      />
    </Stack>
  );
}
