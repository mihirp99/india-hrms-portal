"use client";

import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import FormGroup from "@mui/material/FormGroup";
import Typography from "@mui/material/Typography";
import type { Role } from "@/lib/rbac/roles";
import { assignableModules, lockedModules } from "@/modules/registry";

export default function ModuleChecklist({ role, selected, onChange }: { role: Role; selected: readonly string[]; onChange: (keys: string[]) => void }) {
  const locked = new Set(lockedModules(role));
  const modules = assignableModules(role);

  function toggle(key: string, checked: boolean) {
    const next = new Set(selected);
    if (checked) next.add(key);
    else next.delete(key);
    for (const lockedKey of locked) next.add(lockedKey);
    onChange([...next]);
  }

  return (
    <FormGroup>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
        Tick the modules this person can open. Unticked modules stay closed.
      </Typography>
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
