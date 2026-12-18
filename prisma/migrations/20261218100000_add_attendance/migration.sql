-- CreateEnum
CREATE TYPE "AttendanceScheduleKind" AS ENUM ('STANDARD', 'ROTATIONAL');

-- CreateEnum
CREATE TYPE "AttendanceDayStatus" AS ENUM ('OPEN', 'PRESENT', 'HALF_DAY', 'ABSENT', 'ON_LEAVE', 'WEEKLY_OFF', 'HOLIDAY');

-- CreateEnum
CREATE TYPE "AttendancePunchKind" AS ENUM ('CHECK_IN', 'CHECK_OUT', 'BREAK_START', 'BREAK_END');

-- CreateEnum
CREATE TYPE "AttendancePunchSource" AS ENUM ('SELF', 'ADMIN', 'SYSTEM', 'REGULARISATION');

-- CreateTable
CREATE TABLE "employee_attendance_profiles" (
    "employee_id" UUID NOT NULL,
    "schedule_kind" "AttendanceScheduleKind" NOT NULL DEFAULT 'STANDARD',
    "expected_minutes_per_day" INTEGER NOT NULL DEFAULT 540,
    "updated_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "employee_attendance_profiles_pkey" PRIMARY KEY ("employee_id")
);

-- CreateTable
CREATE TABLE "attendance_days" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "status" "AttendanceDayStatus" NOT NULL DEFAULT 'OPEN',
    "check_in_at" TIMESTAMPTZ(6),
    "check_out_at" TIMESTAMPTZ(6),
    "break_minutes" INTEGER NOT NULL DEFAULT 0,
    "worked_minutes" INTEGER NOT NULL DEFAULT 0,
    "expected_minutes" INTEGER,
    "deficit_minutes" INTEGER NOT NULL DEFAULT 0,
    "day_leave_charge" DECIMAL(4,1) NOT NULL DEFAULT 0,
    "note" TEXT,
    "finalized_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "attendance_days_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_punches" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "day_id" UUID NOT NULL,
    "kind" "AttendancePunchKind" NOT NULL,
    "punched_at" TIMESTAMPTZ(6) NOT NULL,
    "source" "AttendancePunchSource" NOT NULL DEFAULT 'SELF',
    "note" TEXT,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_punches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_cycle_settlements" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "cycle_key" TEXT NOT NULL,
    "deficit_minutes" INTEGER NOT NULL,
    "leave_days_charged" DECIMAL(5,1) NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "note" TEXT,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_cycle_settlements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "attendance_days_date_idx" ON "attendance_days"("date");

-- CreateIndex
CREATE INDEX "attendance_days_status_idx" ON "attendance_days"("status");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_days_employee_id_date_key" ON "attendance_days"("employee_id", "date");

-- CreateIndex
CREATE INDEX "attendance_punches_employee_id_punched_at_idx" ON "attendance_punches"("employee_id", "punched_at");

-- CreateIndex
CREATE INDEX "attendance_punches_day_id_idx" ON "attendance_punches"("day_id");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_cycle_settlements_idempotency_key_key" ON "attendance_cycle_settlements"("idempotency_key");

-- CreateIndex
CREATE INDEX "attendance_cycle_settlements_cycle_key_idx" ON "attendance_cycle_settlements"("cycle_key");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_cycle_settlements_employee_id_cycle_key_key" ON "attendance_cycle_settlements"("employee_id", "cycle_key");

-- AddForeignKey
ALTER TABLE "employee_attendance_profiles" ADD CONSTRAINT "employee_attendance_profiles_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_attendance_profiles" ADD CONSTRAINT "employee_attendance_profiles_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_days" ADD CONSTRAINT "attendance_days_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_punches" ADD CONSTRAINT "attendance_punches_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_punches" ADD CONSTRAINT "attendance_punches_day_id_fkey" FOREIGN KEY ("day_id") REFERENCES "attendance_days"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_punches" ADD CONSTRAINT "attendance_punches_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_cycle_settlements" ADD CONSTRAINT "attendance_cycle_settlements_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_cycle_settlements" ADD CONSTRAINT "attendance_cycle_settlements_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
