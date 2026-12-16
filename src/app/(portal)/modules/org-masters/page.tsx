import type { Metadata } from "next";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { requireModule } from "@/lib/auth/dal";
import { listMasters, masterCounts } from "@/modules/org-masters/queries";
import { MASTER_KINDS, type MasterKind } from "@/modules/org-masters/schema";
import MasterManager from "./MasterManager";
import MasterTabs from "./MasterTabs";

export const metadata: Metadata = { title: "Organisation masters" };

export default async function OrgMastersPage({ searchParams }: PageProps<"/modules/org-masters">) {
  await requireModule("org-masters");
  const params = await searchParams;
  const tabParam = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  const tab: MasterKind = (MASTER_KINDS as readonly string[]).includes(tabParam ?? "") ? (tabParam as MasterKind) : "department";

  const [items, counts] = await Promise.all([listMasters(tab), masterCounts()]);

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h4" component="h1">
          Organisation masters
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 680 }}>
          The departments, designations and office locations that employees are assigned to. Deactivate an entry to stop offering it; delete is only possible while no employee uses it.
        </Typography>
      </Box>
      {MASTER_KINDS.some((k) => counts[k] === 0) && (
        <Alert severity="info" variant="outlined">
          Add at least one department, one designation and one location before you add employees.
        </Alert>
      )}
      <MasterTabs active={tab} counts={counts} />
      <MasterManager key={tab} kind={tab} items={items} />
    </Stack>
  );
}
