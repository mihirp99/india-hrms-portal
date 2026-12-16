import "server-only";
import { db } from "@/lib/db";
import type { MasterKind } from "./schema";

export interface MasterRow {
  id: string;
  name: string;
  code: string | null;
  address: string | null;
  isActive: boolean;
  employeeCount: number;
}

const count = { _count: { select: { employees: true } } } as const;

export async function listMasters(kind: MasterKind): Promise<MasterRow[]> {
  if (kind === "department") {
    const rows = await db.department.findMany({ orderBy: { name: "asc" }, include: count });
    return rows.map((r) => ({ id: r.id, name: r.name, code: r.code, address: null, isActive: r.isActive, employeeCount: r._count.employees }));
  }
  if (kind === "designation") {
    const rows = await db.designation.findMany({ orderBy: { name: "asc" }, include: count });
    return rows.map((r) => ({ id: r.id, name: r.name, code: r.code, address: null, isActive: r.isActive, employeeCount: r._count.employees }));
  }
  const rows = await db.location.findMany({ orderBy: { name: "asc" }, include: count });
  return rows.map((r) => ({ id: r.id, name: r.name, code: null, address: r.address, isActive: r.isActive, employeeCount: r._count.employees }));
}

export async function masterCounts(): Promise<Record<MasterKind, number>> {
  const [department, designation, location] = await Promise.all([db.department.count(), db.designation.count(), db.location.count()]);
  return { department, designation, location };
}
