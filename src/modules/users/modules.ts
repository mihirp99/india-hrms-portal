import type { Role } from "@/lib/rbac/roles";
import { assignableModules, canAccessModule, lockedModules } from "@/modules/registry";

/** Keys that may be stored for this role. Unknown keys and modules the role cannot open are dropped. */
export function sanitizeModuleKeys(role: Role, keys: readonly string[]): string[] {
  const allowed = new Set([...assignableModules(role).map((module) => module.key), ...lockedModules(role)]);
  const chosen = new Set<string>();
  for (const key of keys) {
    if (allowed.has(key) && canAccessModule(role, key)) chosen.add(key);
  }
  for (const key of lockedModules(role)) chosen.add(key);
  return [...chosen];
}

export function defaultModuleKeys(role: Role): string[] {
  return sanitizeModuleKeys(
    role,
    assignableModules(role).map((module) => module.key),
  );
}
