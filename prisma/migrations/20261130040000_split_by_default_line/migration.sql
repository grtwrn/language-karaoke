-- How a song is cut into clips: single lines (the default) or stanzas.
ALTER TABLE "Goal" ADD COLUMN "splitBy" TEXT NOT NULL DEFAULT 'line';

-- Songs built as stanzas before the column existed keep saying so.
UPDATE "Goal" g SET "splitBy" = 'stanza'
WHERE g."lyricsSource" IS NOT NULL
  AND EXISTS (SELECT 1 FROM "Subtask" s WHERE s."goalId" = g."id" AND s."title" LIKE 'Stanza %');
