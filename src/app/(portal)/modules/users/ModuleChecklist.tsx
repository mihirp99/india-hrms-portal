"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import FormGroup from "@mui/material/FormGroup";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, type Role } from "@/lib/rbac/roles";
import { assignableModules, getModule, lockedModules, modulesForRole } from "@/modules/registry";

export default function ModuleChecklist({ role, selected, onChange, readOnly = false }: { role: Role; selected: readonly string[]; onChange?: (keys: string[]) => void; readOnly?: boolean }) {
  const locked = new Set(lockedModules(role));
  const modules = [...assignableModules(role)];
  for (const key of locked) {
    if (!modules.some((module) => module.key === key)) {
      const mod = getModule(key);
      if (mod) modules.push(mod);
    }
  }

  const planned = modulesForRole(role, { hasScreen: true, phase: 2 });

  function toggle(key: string, checked: boolean) {
    const next = new Set(selected);
    if (checked) next.add(key);
    else next.delete(key);
    for (const lockedKey of locked) next.add(lockedKey);
    onChange?.([...next]);
  }

  return (
    <FormGroup>
      <Typography variant="subtitle2" sx={{ mb: 0.25 }}>
        Modules this person can open
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
        {ROLE_LABELS[role]}: {ROLE_DESCRIPTIONS[role]}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        {readOnly
          ? "This account receives the standard modules for the chosen role. A Super Admin can change those modules later."
          : "Tick the modules to assign. Unticked modules stay closed, even if the role would normally allow them."}
      </Typography>
      {!readOnly && (
        <Stack direction="row" spacing={1} sx={{ mb: 1 }}>
          <Button size="small" color="secondary" onClick={() => onChange?.([...new Set([...modules.map((module) => module.key), ...locked])])}>
            Select all
          </Button>
          <Button size="small" color="secondary" onClick={() => onChange?.([...locked])}>
            Clear optional
          </Button>
        </Stack>
      )}
      {readOnly ? (
        <Stack direction="row" component="ul" aria-label={`Modules for ${ROLE_LABELS[role]}`} sx={{ flexWrap: "wrap", gap: 0.75, listStyle: "none", p: 0, m: 0 }}>
          {modules.map((module) => (
            <li key={module.key}>
              <Chip size="small" variant="outlined" label={module.name} />
            </li>
          ))}
        </Stack>
      ) : (
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, columnGap: 2 }}>
          {modules.map((module) => {
            const fixed = locked.has(module.key);
            return (
              <FormControlLabel
                key={module.key}
                control={<Checkbox name="modules" value={module.key} checked={fixed || selected.includes(module.key)} disabled={fixed} onChange={(event) => toggle(module.key, event.target.checked)} />}
                label={fixed ? `${module.name} (always on)` : module.name}
              />
            );
          })}
        </Box>
      )}
      {planned.length > 0 && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Also assigned when released: {planned.map((module) => module.name).join(", ")}.
        </Typography>
      )}
    </FormGroup>
  );
}
