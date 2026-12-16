import type { Role } from "@/lib/rbac/roles";
import type { StepSpec } from "./rules";

/**
 * APPROVER RESOLVER - answers "who has to approve a request of this type from this person?".
 *
 *   const steps = await resolveApprovers("leave", requesterId);
 *   await createApproval({ typeKey: "leave", ..., steps });
 *
 * DEFAULT: one step, approved by anyone with the HR role.
 *
 * EXTENSION POINT (reporting manager): when the Employee master (module `employees`) exists, it will register
 * a resolver here that returns the requester's reporting manager first and HR second, for example
 *
 *   registerApproverResolver("leave", async ({ requesterId }) => {
 *     const manager = await findReportingManager(requesterId); // added by the Employee master
 *     return manager ? [{ approverUserId: manager.userId }, { approverRole: "HR" }] : [{ approverRole: "HR" }];
 *   });
 *
 * Until then every type uses the default. Nothing else in the engine changes when that happens.
 */

export interface ResolverContext {
  typeKey: string;
  requesterId: string;
}

export type ApproverResolver = (context: ResolverContext) => Promise<StepSpec[]> | StepSpec[];

export const DEFAULT_APPROVER_ROLE: Role = "HR";

export const defaultResolver: ApproverResolver = () => [{ approverRole: DEFAULT_APPROVER_ROLE }];

const globalForResolvers = globalThis as unknown as { __hrmsApproverResolvers?: Map<string, ApproverResolver> };
const resolvers: Map<string, ApproverResolver> = (globalForResolvers.__hrmsApproverResolvers ??= new Map());

export function registerApproverResolver(typeKey: string, resolver: ApproverResolver): void {
  resolvers.set(typeKey, resolver);
}

export async function resolveApprovers(typeKey: string, requesterId: string): Promise<StepSpec[]> {
  const resolver = resolvers.get(typeKey) ?? defaultResolver;
  return resolver({ typeKey, requesterId });
}

/** For tests only. */
export function clearApproverResolversForTests(): void {
  resolvers.clear();
}
