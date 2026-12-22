import type { Metadata } from "next";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { requireModule } from "@/lib/auth/dal";
import { listPoliciesForUser } from "@/modules/policies/queries";
import { canManagePolicies } from "@/modules/policies/rules";
import { parseListFilter } from "@/modules/policies/schema";
import CompanyPoliciesTabs from "../CompanyPoliciesTabs";
import CreatePolicyButton from "./CreatePolicyButton";
import PolicyList from "./PolicyList";
import PolicyTabs from "./PolicyTabs";

export const metadata: Metadata = { title: "Policies & acknowledgment" };

export default async function PoliciesPage({ searchParams }: PageProps<"/modules/policies">) {
  const user = await requireModule("policies");
  const params = await searchParams;
  const rawFilter = Array.isArray(params.filter) ? params.filter[0] : params.filter;
  let filter = parseListFilter(rawFilter);
  const canManage = canManagePolicies(user.role);
  if (filter === "manage" && !canManage) filter = "all";

  const [items, needsItems] = await Promise.all([
    listPoliciesForUser(user, filter),
    filter === "needs" ? Promise.resolve([]) : listPoliciesForUser(user, "needs"),
  ]);
  const needsCount = filter === "needs" ? items.length : needsItems.length;

  return (
    <Stack spacing={3}>
      <CompanyPoliciesTabs />
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 2 }}>
        <Box>
          <Typography variant="h4" component="h1">
            Policies & acknowledgment
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 720 }}>
            {canManage
              ? "Publish company policy PDFs and track who has acknowledged the latest version. Everyone with an active login must acknowledge each published version."
              : "Read each published policy PDF and acknowledge that you have read it. A new version means you need to acknowledge again."}
          </Typography>
        </Box>
        {canManage && <CreatePolicyButton />}
      </Box>

      <PolicyTabs active={filter} canManage={canManage} needsCount={needsCount} />
      <PolicyList items={items} filter={filter} canManage={canManage} />
    </Stack>
  );
}
