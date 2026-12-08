/*
  Warnings:

  - Added the required column `amountMinor` to the `PaymentAttempt` table without a default value. This is not possible if the table is not empty.
  - Added the required column `currency` to the `PaymentAttempt` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "PaymentAttempt" ADD COLUMN     "amountMinor" INTEGER NOT NULL,
ADD COLUMN     "currency" VARCHAR(3) NOT NULL;
