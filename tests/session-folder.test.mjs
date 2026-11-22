import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
	createSessionDirectory,
	sanitizeSessionName,
} from "../src/session-folder.mjs";

test("sanitizes unsafe folder names and rejects empty ones", () => {
	assert.equal(sanitizeSessionName('  Wedding: A/B?  '), "Wedding A B");
	assert.equal(sanitizeSessionName("con"), "con_");
	assert.throws(() => sanitizeSessionName(" ..  "));
});

test("creates a new folder for every session, even with the same name", async () => {
	const base = await mkdtemp(path.join(tmpdir(), "sessions-"));
	try {
		const date = new Date(2026, 10, 22);
		const first = await createSessionDirectory(base, "Party", date);
		const second = await createSessionDirectory(base, "Party", date);
		assert.equal(path.basename(first), "2026-11-22_Party");
		assert.equal(path.basename(second), "2026-11-22_Party_2");
		assert.deepEqual((await readdir(base)).sort(), [
			"2026-11-22_Party",
			"2026-11-22_Party_2",
		]);
	} finally {
		await rm(base, { recursive: true, force: true });
	}
});
