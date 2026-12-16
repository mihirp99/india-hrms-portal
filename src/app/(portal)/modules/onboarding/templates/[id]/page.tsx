import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Stack from "@mui/material/Stack";
import Box from "@mui/material/Box";
import { LinkButton } from "@/components/LinkButton";
import { requireModule } from "@/lib/auth/dal";
import { getTemplate } from "@/modules/onboarding/queries";
import { canEditTemplates, canManageOnboarding } from "@/modules/onboarding/rules";
import { idSchema } from "@/modules/onboarding/schema";
import TemplateEditor from "./TemplateEditor";

export async function generateMetadata({ params }: PageProps<"/modules/onboarding/templates/[id]">): Promise<Metadata> {
  const { id } = await params;
  if (!idSchema.safeParse(id).success) return { title: "Template" };
  const template = await getTemplate(id).catch(() => null);
  return { title: template ? `Template - ${template.name}` : "Template" };
}

export default async function TemplatePage({ params }: PageProps<"/modules/onboarding/templates/[id]">) {
  const user = await requireModule("onboarding");
  if (!canManageOnboarding(user.role)) throw new Error("Not allowed.");
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();
  const template = await getTemplate(id);
  if (!template) notFound();

  return (
    <Stack spacing={3} sx={{ maxWidth: 900 }}>
      <Box>
        <LinkButton href="/modules/onboarding/templates" variant="text" color="secondary" size="small" sx={{ ml: -1 }}>
          &larr; Back to templates
        </LinkButton>
      </Box>
      <TemplateEditor template={template} canEdit={canEditTemplates(user.role)} />
    </Stack>
  );
}
