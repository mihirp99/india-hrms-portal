-- CreateEnum
CREATE TYPE "DocumentCategory" AS ENUM ('FORM', 'HANDBOOK', 'LETTER', 'OTHER');

-- CreateEnum
CREATE TYPE "DocumentVisibility" AS ENUM ('EVERYONE', 'ADMIN_HR', 'ADMIN_HR_FINANCE');

-- CreateTable
CREATE TABLE "hr_documents" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "category" "DocumentCategory" NOT NULL DEFAULT 'OTHER',
    "visibility" "DocumentVisibility" NOT NULL DEFAULT 'EVERYONE',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "original_file_name" TEXT NOT NULL,
    "stored_file_name" TEXT NOT NULL,
    "content_type" TEXT NOT NULL,
    "byte_size" INTEGER NOT NULL,
    "created_by_id" UUID NOT NULL,
    "updated_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "hr_documents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "hr_documents_is_active_visibility_idx" ON "hr_documents"("is_active", "visibility");

-- CreateIndex
CREATE INDEX "hr_documents_category_idx" ON "hr_documents"("category");

-- AddForeignKey
ALTER TABLE "hr_documents" ADD CONSTRAINT "hr_documents_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_documents" ADD CONSTRAINT "hr_documents_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
