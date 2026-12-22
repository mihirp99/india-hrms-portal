import type { Metadata } from "next";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { requireModule } from "@/lib/auth/dal";
import { listDocumentsForUser } from "@/modules/documents/queries";
import { canManageDocuments } from "@/modules/documents/rules";
import { parseListFilter, parseSearch } from "@/modules/documents/schema";
import CompanyPoliciesTabs from "../CompanyPoliciesTabs";
import DocumentManager from "./DocumentManager";
import DocumentSearch from "./DocumentSearch";
import DocumentTabs from "./DocumentTabs";

export const metadata: Metadata = { title: "HR document library" };

export default async function DocumentsPage({ searchParams }: PageProps<"/modules/documents">) {
  const user = await requireModule("documents");
  const params = await searchParams;
  const rawFilter = Array.isArray(params.filter) ? params.filter[0] : params.filter;
  const rawSearch = Array.isArray(params.q) ? params.q[0] : params.q;
  let filter = parseListFilter(rawFilter);
  const search = parseSearch(rawSearch);
  const canManage = canManageDocuments(user.role);
  if (filter === "manage" && !canManage) filter = "all";

  const items = await listDocumentsForUser(user, { filter, search });

  return (
    <Stack spacing={3}>
      <CompanyPoliciesTabs />
      <Box>
        <Typography variant="h4" component="h1">
          HR document library
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 720 }}>
          {canManage
            ? "Upload forms and HR files, choose who can download each one, and hide a file when it is out of date."
            : "Download the forms and HR files you are allowed to see. If a file is missing, ask HR."}
        </Typography>
      </Box>
      <DocumentTabs active={filter} canManage={canManage} search={search} />
      <DocumentSearch filter={filter} search={search} />
      <DocumentManager items={items} canManage={canManage} filter={filter} />
    </Stack>
  );
}
