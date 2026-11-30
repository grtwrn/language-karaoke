-- Whether a song's clips are whole stanzas or single lines.
ALTER TABLE "Goal" ADD COLUMN "splitBy" TEXT NOT NULL DEFAULT 'stanza';
