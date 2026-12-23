import type { CurrentUser } from "@/lib/auth/dal";
import { canOpenModule } from "@/modules/registry";

/** True when this signed-in user may open the module, including their personal module checklist. */
export function userCanOpen(user: Pick<CurrentUser, "role" | "assignedModules">, key: string): boolean {
  return canOpenModule(user.role, key, user.assignedModules);
}
