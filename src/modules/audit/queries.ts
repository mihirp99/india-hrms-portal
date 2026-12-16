import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { categoryPrefixes, istDayRange, type AuditFilters } from "./filters";

export const AUDIT_PAGE_SIZE = 50;

export async function listAuditEvents(filters: AuditFilters) {
  const prefixes = categoryPrefixes(filters.category);
  const range = istDayRange(filters.from, filters.to);

  const where: Prisma.AuditLogWhereInput = {
    ...(prefixes.length ? { OR: prefixes.map((p) => ({ action: { startsWith: p } })) } : {}),
    ...(filters.user
      ? { user: { is: { OR: [{ email: { contains: filters.user, mode: "insensitive" } }, { name: { contains: filters.user, mode: "insensitive" } }] } } }
      : {}),
    ...(range.gte || range.lt ? { createdAt: range } : {}),
  };

  const [total, rows] = await Promise.all([
    db.auditLog.count({ where }),
    db.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (filters.page - 1) * AUDIT_PAGE_SIZE,
      take: AUDIT_PAGE_SIZE,
      select: {
        id: true,
        action: true,
        entity: true,
        entityId: true,
        detail: true,
        ip: true,
        createdAt: true,
        user: { select: { name: true, email: true } },
      },
    }),
  ]);

  return { total, rows, pages: Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE)) };
}
