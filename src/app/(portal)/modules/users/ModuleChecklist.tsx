"use client";

import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import FormGroup from "@mui/material/FormGroup";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { Role } from "@/lib/rbac/roles";
import { assignableModules, getModule, lockedModules } from "@/modules/registry";

export default function ModuleChecklist({ role, selected, onChange }: { role: Role; selected: readonly string[]; onChange: (keys: string[]) => void }) {
  const locked = new Set(lockedModules(role));
  const modules = [...assignableModules(role)];
  for (const key of locked) {
    if (!modules.some((module) => module.key === key)) {
      const mod = getModule(key);
      if (mod) modules.push(mod);
    }
  }

  function toggle(key: string, checked: boolean) {
    const next = new Set(selected);
    if (checked) next.add(key);
    else next.delete(key);
    for (const lockedKey of locked) next.add(lockedKey);
    onChange([...next]);
  }

  return (
    <FormGroup>
      <Typography variant="subtitle2" sx={{ mb: 0.25 }}>
        Modules this person can open
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        Tick the modules to assign. Unticked modules stay closed, even if the role would normally allow them.
      </Typography>
      <Stack direction="row" spacing={1} sx={{ mb: 1 }}>
        <Button size="small" color="secondary" onClick={() => onChange([...new Set([...modules.map((module) => module.key), ...locked])])}>
          Select all
        </Button>
        <Button size="small" color="secondary" onClick={() => onChange([...locked])}>
          Clear optional
        </Button>
      </Stack>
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
    </FormGroup>
  );
}
