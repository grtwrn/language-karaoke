import { test } from "node:test";
import assert from "node:assert/strict";
import { friendlyError } from "./pipeline";

test("friendlyError explains tool failures in plain words", () => {
  assert.equal(
    friendlyError(new Error("yt-dlp exited with 1: ERROR: [youtube] abc: Sign in to confirm you’re not a bot. This helps protect our community.")),
    "YouTube blocked the audio download from the server, so this video could not be transcribed.",
  );
  assert.equal(friendlyError(new Error("yt-dlp exited with 1: ERROR: [youtube] aaaaaaaaaaa: This video is unavailable")), "This video is private or unavailable.");
  assert.equal(friendlyError(new Error("yt-dlp exited with 1: ERROR: [youtube] abc: Requested format is not available here")), "Requested format is not available here");
  assert.equal(friendlyError(new Error("No lyrics were found for this video.")), "No lyrics were found for this video.");
  assert.equal(friendlyError("x".repeat(400)).length, 301);
});
