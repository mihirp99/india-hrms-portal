import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { requireModule } from "@/lib/auth/dal";
import { ROLE_LABELS } from "@/lib/rbac/roles";
import { getModule, OWNER_LABELS } from "@/modules/registry";

type Props = PageProps<"/modules/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return { title: getModule(slug)?.name ?? "Module" };
}

/**
 * Generic placeholder for every module that has no page yet.
 * When you build a real module page, create src/app/(portal)/modules/<key>/page.tsx -
 * a more specific folder automatically wins over this generic [slug] page.
 */
export default async function ModulePlaceholderPage({ params }: Props) {
  const { slug } = await params;
  const mod = getModule(slug);
  if (!mod || !mod.hasScreen) notFound();

  await requireModule(mod.key);

  return (
    <Stack spacing={3} sx={{ maxWidth: 820 }}>
      <Box>
        <Typography variant="h4" component="h1">
          {mod.name}
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5 }}>
          {mod.description}
        </Typography>
      </Box>

      <Alert severity="info" variant="outlined">
        This module is not built yet. You can open this page because your role has access - that is the access control working.
      </Alert>

      <Card>
        <CardContent>
          <Stack spacing={1.5}>
            <Row label="Owner" value={OWNER_LABELS[mod.owner]} />
            <Row label="Phase" value={`Phase ${mod.phase}`} />
            <Row label="Status" value={mod.status === "in-progress" ? "In progress" : mod.status === "live" ? "Live" : "Planned"} />
            <Box sx={{ display: "flex", gap: 2, alignItems: "center", flexWrap: "wrap" }}>
              <Typography variant="body2" color="text.secondary" sx={{ width: 90 }}>
                Allowed roles
              </Typography>
              <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 1 }}>
                {mod.roles.map((r) => (
                  <Chip key={r} size="small" label={ROLE_LABELS[r]} />
                ))}
              </Stack>
            </Box>
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <Box sx={{ display: "flex", gap: 2 }}>
      <Typography variant="body2" color="text.secondary" sx={{ width: 90 }}>
        {label}
      </Typography>
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        {value}
      </Typography>
    </Box>
  );
}
