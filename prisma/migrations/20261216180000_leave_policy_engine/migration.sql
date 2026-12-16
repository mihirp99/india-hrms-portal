-- Leave policy engine (SolidCAM Leave and Attendance Policy). ADDITIVE: new enum, new enum value, new columns with
-- defaults that keep every existing leave type behaving as before, one new foreign key. The single ALTER COLUMN only
-- WIDENS leave_balance_entries.days from DECIMAL(6,1) to DECIMAL(7,3) (needed for 1.25 and 0.625 accruals): no value is
-- changed or lost. No data is written.

-- CreateEnum
CREATE TYPE "LeaveAccrualMode" AS ENUM ('UPFRONT', 'MONTHLY', 'EVENT');

-- AlterEnum
ALTER TYPE "LeaveEntryKind" ADD VALUE 'ACCRUAL';

-- AlterTable
ALTER TABLE "leave_balance_entries" ALTER COLUMN "days" SET DATA TYPE DECIMAL(7,3);

-- AlterTable
ALTER TABLE "leave_requests" ADD COLUMN     "applied_by_id" UUID,
ADD COLUMN     "event_date" DATE,
ADD COLUMN     "expected_delivery_date" DATE,
ADD COLUMN     "override_reason" TEXT,
ADD COLUMN     "proof_declared" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "relationship" TEXT;

-- AlterTable
ALTER TABLE "leave_types" ADD COLUMN     "accrual_mode" "LeaveAccrualMode" NOT NULL DEFAULT 'UPFRONT',
ADD COLUMN     "accrual_per_month" DECIMAL(6,3) NOT NULL DEFAULT 0,
ADD COLUMN     "advance_days_allowed" DECIMAL(5,1) NOT NULL DEFAULT 0,
ADD COLUMN     "allow_backdated" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "allow_clubbing" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "applicable_employment_types" "EmploymentType"[] DEFAULT ARRAY[]::"EmploymentType"[],
ADD COLUMN     "blocked_during_notice" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "earliest_start_days_before_event" INTEGER,
ADD COLUMN     "entitlement_days_per_event" DECIMAL(6,1),
ADD COLUMN     "lifetime_limit_count" INTEGER,
ADD COLUMN     "max_accumulation" DECIMAL(5,1),
ADD COLUMN     "prerequisite_type_code" TEXT,
ADD COLUMN     "pro_rata_first_year" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "proof_note" TEXT,
ADD COLUMN     "required_fields" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "valid_within_days_of_event" INTEGER;

-- AddForeignKey
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_applied_by_id_fkey" FOREIGN KEY ("applied_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

