-- CreateEnum
CREATE TYPE "RegularisationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateTable
CREATE TABLE "regularisation_requests" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "reason" TEXT NOT NULL,
    "punches" JSONB NOT NULL,
    "status" "RegularisationStatus" NOT NULL DEFAULT 'PENDING',
    "approval_request_id" UUID,
    "applied_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "decided_at" TIMESTAMPTZ(6),
    "cancelled_at" TIMESTAMPTZ(6),
    "cancel_reason" TEXT,

    CONSTRAINT "regularisation_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "regularisation_requests_approval_request_id_key" ON "regularisation_requests"("approval_request_id");

-- CreateIndex
CREATE INDEX "regularisation_requests_employee_id_status_idx" ON "regularisation_requests"("employee_id", "status");

-- CreateIndex
CREATE INDEX "regularisation_requests_status_date_idx" ON "regularisation_requests"("status", "date");

-- CreateIndex
CREATE INDEX "regularisation_requests_date_idx" ON "regularisation_requests"("date");

-- AddForeignKey
ALTER TABLE "regularisation_requests" ADD CONSTRAINT "regularisation_requests_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "regularisation_requests" ADD CONSTRAINT "regularisation_requests_approval_request_id_fkey" FOREIGN KEY ("approval_request_id") REFERENCES "approval_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "regularisation_requests" ADD CONSTRAINT "regularisation_requests_applied_by_id_fkey" FOREIGN KEY ("applied_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
