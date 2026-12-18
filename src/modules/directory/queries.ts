import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { DIRECTORY_PAGE_SIZE, searchTerms, type DirectoryFilters } from "./filters";

/**
 * Directory reads. Only colleagues who have not exited, and only the fields the directory is allowed to show:
 * name, code, department, designation, location and work email. No phone, personal email, address, birth date,
 * or sensitive identity and bank fields.
 */

function whereOf(filters: DirectoryFilters): Prisma.EmployeeWhereInput {
  const terms = searchTerms(filters.q);
  return {
    status: { not: "EXITED" },
    ...(filters.departmentId ? { departmentId: filters.departmentId } : {}),
    ...(terms.length
      ? {
          AND: terms.map((term) => ({
            OR: [
              { firstName: { contains: term, mode: "insensitive" as const } },
              { lastName: { contains: term, mode: "insensitive" as const } },
              { employeeCode: { contains: term, mode: "insensitive" as const } },
              { workEmail: { contains: term, mode: "insensitive" as const } },
              { department: { name: { contains: term, mode: "insensitive" as const } } },
            ],
          })),
        }
      : {}),
  };
}

export async function listDirectory(filters: DirectoryFilters) {
  const where = whereOf(filters);
  const [total, rows] = await Promise.all([
    db.employee.count({ where }),
    db.employee.findMany({
      where,
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }, { employeeCode: "asc" }],
      skip: (filters.page - 1) * DIRECTORY_PAGE_SIZE,
      take: DIRECTORY_PAGE_SIZE,
      select: {
        id: true,
        employeeCode: true,
        firstName: true,
        lastName: true,
        workEmail: true,
        department: { select: { name: true } },
        designation: { select: { name: true } },
        location: { select: { name: true } },
      },
    }),
  ]);
  return {
    total,
    pages: Math.max(1, Math.ceil(total / DIRECTORY_PAGE_SIZE)),
    rows: rows.map((e) => ({
      id: e.id,
      employeeCode: e.employeeCode,
      name: `${e.firstName} ${e.lastName}`.trim(),
      workEmail: e.workEmail,
      department: e.department.name,
      designation: e.designation.name,
      location: e.location.name,
    })),
  };
}

export async function listDirectoryDepartments() {
  const rows = await db.department.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
  return rows;
}
