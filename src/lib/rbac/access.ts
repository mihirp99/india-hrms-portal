import type { CurrentUser } from "@/lib/auth/dal";
import { canOpenModule, modulesForRole } from "@/modules/registry";

/** True when this signed-in user may open the module, including their personal module checklist. */
export function userCanOpen(user: Pick<CurrentUser, "role" | "assignedModules">, key: string): boolean {
  return canOpenModule(user.role, key, user.assignedModules);
}

/** Phase 1 screens this person can open. Used by dashboards so closed modules are not offered. */
export function openModuleKeys(user: Pick<CurrentUser, "role" | "assignedModules">): string[] {
  return modulesForRole(user.role, { hasScreen: true, phase: 1 })
    .filter((module) => userCanOpen(user, module.key))
    .map((module) => module.key);
}
