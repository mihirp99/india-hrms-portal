-- CreateEnum
CREATE TYPE "SpouseRelation" AS ENUM ('HUSBAND', 'WIFE');

-- CreateEnum
CREATE TYPE "ProfileDocumentKind" AS ENUM ('PAN', 'AADHAAR', 'UAN');

-- CreateTable
CREATE TABLE "employee_profile_details" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "father_name" TEXT,
    "mother_name" TEXT,
    "has_spouse" BOOLEAN,
    "spouse_name" TEXT,
    "spouse_relation" "SpouseRelation",
    "emergency_contact_relation" TEXT,
    "emergency_contact_address" TEXT,
    "permanent_line1" TEXT,
    "permanent_line2" TEXT,
    "permanent_country" TEXT,
    "permanent_state" TEXT,
    "permanent_city" TEXT,
    "permanent_pin" TEXT,
    "current_same_as_permanent" BOOLEAN NOT NULL DEFAULT false,
    "current_line1" TEXT,
    "current_line2" TEXT,
    "current_country" TEXT,
    "current_state" TEXT,
    "current_city" TEXT,
    "current_pin" TEXT,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "employee_profile_details_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_profile_documents" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "kind" "ProfileDocumentKind" NOT NULL,
    "original_name" TEXT NOT NULL,
    "stored_name" TEXT NOT NULL,
    "content_type" TEXT NOT NULL,
    "byte_size" INTEGER NOT NULL,
    "uploaded_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "employee_profile_documents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "employee_profile_details_employee_id_key" ON "employee_profile_details"("employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "employee_profile_documents_stored_name_key" ON "employee_profile_documents"("stored_name");

-- CreateIndex
CREATE INDEX "employee_profile_documents_employee_id_idx" ON "employee_profile_documents"("employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "employee_profile_documents_employee_id_kind_key" ON "employee_profile_documents"("employee_id", "kind");

-- AddForeignKey
ALTER TABLE "employee_profile_details" ADD CONSTRAINT "employee_profile_details_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_profile_documents" ADD CONSTRAINT "employee_profile_documents_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_profile_documents" ADD CONSTRAINT "employee_profile_documents_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
