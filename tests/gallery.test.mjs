import { test } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { isPathInsideDir, listFinalPhotoFiles } from "../src/gallery.mjs";

async function writeWithTime(filePath, mtimeSec) {
	await fs.mkdir(path.dirname(filePath), { recursive: true });
	await fs.writeFile(filePath, "fake-image");
	const date = new Date(mtimeSec * 1000);
	await fs.utimes(filePath, date, date);
}

test("lists all final photos across root and session folders when no session is active", async () => {
	const base = await fs.mkdtemp(path.join(os.tmpdir(), "photobooth-gallery-"));
	try {
		await writeWithTime(path.join(base, "raw_shot.jpg"), 100);
		await writeWithTime(path.join(base, "final", "final_root.jpg"), 200);
		await writeWithTime(path.join(base, "final", "notes.txt"), 250);
		await writeWithTime(
			path.join(base, "2026-11-23_Wedding", "raw_1.jpg"),
			300,
		);
		await writeWithTime(
			path.join(base, "2026-11-23_Wedding", "final", "final_wed_1.jpg"),
			400,
		);
		await writeWithTime(
			path.join(base, "2026-11-23_Party", "final", "final_party_1.png"),
			500,
		);

		const all = await listFinalPhotoFiles(base, "");
		assert.deepEqual(
			all.map((item) => ({ name: item.name, session: item.session })),
			[
				{ name: "final_party_1.png", session: "2026-11-23_Party" },
				{ name: "final_wed_1.jpg", session: "2026-11-23_Wedding" },
				{ name: "final_root.jpg", session: "" },
			],
		);
	} finally {
		await fs.rm(base, { recursive: true, force: true });
	}
});

test("lists only the active session's final photos when sessionDir is set", async () => {
	const base = await fs.mkdtemp(path.join(os.tmpdir(), "photobooth-gallery-"));
	try {
		const weddingDir = path.join(base, "2026-11-23_Wedding");
		await writeWithTime(path.join(base, "final", "final_root.jpg"), 100);
		await writeWithTime(path.join(weddingDir, "raw_1.jpg"), 200);
		await writeWithTime(
			path.join(weddingDir, "final", "final_wed_1.jpg"),
			300,
		);
		await writeWithTime(
			path.join(weddingDir, "final", "final_wed_2.jpg"),
			400,
		);
		await writeWithTime(
			path.join(base, "2026-11-23_Party", "final", "final_party_1.jpg"),
			500,
		);

		const scoped = await listFinalPhotoFiles(base, weddingDir);
		assert.deepEqual(
			scoped.map((item) => ({ name: item.name, session: item.session })),
			[
				{ name: "final_wed_2.jpg", session: "2026-11-23_Wedding" },
				{ name: "final_wed_1.jpg", session: "2026-11-23_Wedding" },
			],
		);
	} finally {
		await fs.rm(base, { recursive: true, force: true });
	}
});

test("returns an empty array when final directory does not exist and blocks path traversal", async () => {
	const base = await fs.mkdtemp(path.join(os.tmpdir(), "photobooth-gallery-"));
	try {
		assert.deepEqual(await listFinalPhotoFiles(base, path.join(base, "missing")), []);
		assert.equal(isPathInsideDir(base, path.join(base, "final", "a.jpg")), true);
		assert.equal(isPathInsideDir(base, path.join(base, "..", "secret.jpg")), false);
		assert.equal(isPathInsideDir(base, base), false);
	} finally {
		await fs.rm(base, { recursive: true, force: true });
	}
});
