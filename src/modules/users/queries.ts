import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { ROLES, type Role } from "@/lib/rbac/roles";
import type { AccountStatus } from "./rules";

export const USERS_PAGE_SIZE = 20;
const STATUSES: readonly AccountStatus[] = ["ACTIVE", "LOCKED", "DEACTIVATED", "DELETED"];

export interface UserFilters {
  q: string;
  role: Role | "";
  status: AccountStatus | "";
  page: number;
}

/** Reads and cleans the filters from the page URL (never trust the query string). */
export function parseUserFilters(params: Record<string, string | string[] | undefined>): UserFilters {
  const one = (key: string) => {
    const v = params[key];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  const role = one("role");
  const status = one("status");
  const page = Number.parseInt(one("page"), 10);
  return {
    q: one("q").trim().slice(0, 100),
    role: (ROLES as readonly string[]).includes(role) ? (role as Role) : "",
    status: (STATUSES as readonly string[]).includes(status) ? (status as AccountStatus) : "",
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

export async function listUsers(filters: UserFilters) {
  const where: Prisma.UserWhereInput = {
    ...(filters.role ? { role: filters.role } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.q
      ? { OR: [{ name: { contains: filters.q, mode: "insensitive" } }, { email: { contains: filters.q, mode: "insensitive" } }] }
      : {}),
  };

  const [total, rows, activeAdmins, allUsers] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({
      where,
      orderBy: [{ createdAt: "asc" }, { email: "asc" }],
      skip: (filters.page - 1) * USERS_PAGE_SIZE,
      take: USERS_PAGE_SIZE,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        lockedUntil: true,
        lastLoginAt: true,
        mustChangePassword: true,
        createdAt: true,
        moduleAccessRestricted: true,
        moduleAccess: { select: { moduleKey: true } },
      },
    }),
    db.user.count({ where: { role: "ADMIN", status: "ACTIVE" } }),
    db.user.count(),
  ]);

  const now = Date.now();
  const withLock = rows.map((u) => ({ ...u, lockedNow: !!u.lockedUntil && u.lockedUntil.getTime() > now }));

  return { rows: withLock, total, activeAdmins, allUsers, pages: Math.max(1, Math.ceil(total / USERS_PAGE_SIZE)) };
}
