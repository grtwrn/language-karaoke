-- CreateEnum
CREATE TYPE "GoalStatus" AS ENUM ('PROCESSING', 'READY', 'FAILED');

-- AlterTable
ALTER TABLE "Goal" ADD COLUMN     "lyricsMatch" TEXT,
ADD COLUMN     "lyricsSource" TEXT,
ADD COLUMN     "status" "GoalStatus" NOT NULL DEFAULT 'READY',
ADD COLUMN     "statusMessage" TEXT;
