import type { Metadata } from "next";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { LinkButton } from "@/components/LinkButton";
import { requireModule, requireRole } from "@/lib/auth/dal";
import { createEmployeeAction } from "@/modules/employees/actions";
import { listFormOptions, listManagerOptions } from "@/modules/employees/queries";
import { EMPLOYEE_ROLES } from "@/modules/employees/rules";
import { isEncryptionConfigured } from "@/modules/employees/sensitive";
import EmployeeForm, { Section } from "../EmployeeForm";
import WelcomeEmailEditor from "../WelcomeEmailEditor";

export const metadata: Metadata = { title: "Add employee" };

export default async function NewEmployeePage() {
  await requireModule("employees");
  await requireRole(...EMPLOYEE_ROLES);
  const [options, managers] = await Promise.all([listFormOptions(), listManagerOptions()]);
  const missing = [options.departments.length === 0 && "department", options.designations.length === 0 && "designation", options.locations.length === 0 && "location"].filter(Boolean);

  return (
    <Stack spacing={3} sx={{ maxWidth: 920 }}>
      <Box>
        <LinkButton href="/modules/employees" variant="text" color="secondary" size="small" sx={{ ml: -1, mb: 1 }}>
          &larr; Back to employees
        </LinkButton>
        <Typography variant="h4" component="h1">
          Add employee
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5 }}>
          Create the employee record. The employee code (for example SCI-0001) is generated automatically. You can edit the welcome email before it is sent. A portal login can be created afterwards from the Portal access tab.
        </Typography>
      </Box>
      {missing.length > 0 && (
        <Alert severity="warning" variant="outlined" action={<LinkButton href="/modules/org-masters" color="inherit" size="small">Open masters</LinkButton>}>
          Add at least one {missing.join(", ")} under Organisation masters before you can save an employee.
        </Alert>
      )}
      <EmployeeForm
        mode="create"
        action={createEmployeeAction}
        departments={options.departments}
        designations={options.designations}
        locations={options.locations}
        managers={managers}
        encryptionConfigured={isEncryptionConfigured()}
        cancelHref="/modules/employees"
        extraSections={
          <Section id="welcome" step={5} title="Welcome email" description="Sent to the work email, and to the personal email if one is entered. You can edit the template before it goes out.">
            <WelcomeEmailEditor />
          </Section>
        }
      />
    </Stack>
  );
}
