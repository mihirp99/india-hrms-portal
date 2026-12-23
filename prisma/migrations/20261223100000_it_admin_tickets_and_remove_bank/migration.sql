-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'IT_ADMIN';

-- AlterTable
ALTER TABLE "users" ADD COLUMN "module_access_restricted" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "user_module_access" (
    "user_id" UUID NOT NULL,
    "module_key" TEXT NOT NULL,

    CONSTRAINT "user_module_access_pkey" PRIMARY KEY ("user_id","module_key")
);

-- AddForeignKey
ALTER TABLE "user_module_access" ADD CONSTRAINT "user_module_access_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE "onboardings" ADD COLUMN "profile_notified_at" TIMESTAMPTZ(6),
ADD COLUMN "policies_notified_at" TIMESTAMPTZ(6);

-- CreateEnum
CREATE TYPE "SupportTicketKind" AS ENUM ('REQUEST', 'PROBLEM');

-- CreateEnum
CREATE TYPE "SupportTicketStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateTable
CREATE TABLE "support_tickets" (
    "id" UUID NOT NULL,
    "ticket_no" SERIAL NOT NULL,
    "kind" "SupportTicketKind" NOT NULL,
    "title" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "status" "SupportTicketStatus" NOT NULL DEFAULT 'OPEN',
    "created_by_id" UUID NOT NULL,
    "closed_by_id" UUID,
    "close_note" TEXT,
    "closed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "support_tickets_ticket_no_key" ON "support_tickets"("ticket_no");

-- CreateIndex
CREATE INDEX "support_tickets_status_created_at_idx" ON "support_tickets"("status", "created_at");

-- CreateIndex
CREATE INDEX "support_tickets_created_by_id_created_at_idx" ON "support_tickets"("created_by_id", "created_at");

-- AddForeignKey
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_closed_by_id_fkey" FOREIGN KEY ("closed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Bank details are removed from the portal. Dropping the columns deletes any stored values.
ALTER TABLE "employee_sensitive" DROP COLUMN IF EXISTS "bank_account_number_enc",
DROP COLUMN IF EXISTS "bank_ifsc_enc",
DROP COLUMN IF EXISTS "bank_name_enc";

-- Existing Day-1 templates and open tasks that asked for bank details now ask only for statutory details.
UPDATE "onboarding_template_items"
SET
  "title" = 'Collect statutory details',
  "description" = 'PAN, Aadhaar (last 4 digits) and UAN, entered in the Employee master under Sensitive details.'
WHERE "title" = 'Collect bank and statutory details';

UPDATE "onboarding_tasks"
SET
  "title" = 'Collect statutory details',
  "description" = 'PAN, Aadhaar (last 4 digits) and UAN, entered in the Employee master under Sensitive details.'
WHERE "title" = 'Collect bank and statutory details';
