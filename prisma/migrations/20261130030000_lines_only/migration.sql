-- Songs are always cut into single lines now, so the choice is no longer stored.
ALTER TABLE "Goal" DROP COLUMN "splitBy";
