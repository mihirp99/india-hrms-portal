import type { Role } from "@/lib/rbac/roles";

export function canManageTickets(role: Role): boolean {
  return role === "IT_ADMIN" || role === "SUPER_ADMIN";
}

export function canSeeTicket(opts: { role: Role; viewerId: string; createdById: string }): boolean {
  return canManageTickets(opts.role) || opts.viewerId === opts.createdById;
}
