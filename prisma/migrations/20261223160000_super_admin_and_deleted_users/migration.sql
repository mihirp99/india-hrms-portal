-- Super Admin role, and a soft-delete status that keeps the user row.
ALTER TYPE "Role" ADD VALUE 'SUPER_ADMIN';
ALTER TYPE "UserStatus" ADD VALUE 'DELETED';
