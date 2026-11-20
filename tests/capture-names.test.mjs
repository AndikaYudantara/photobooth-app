import { test } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createCaptureNamer, timestampName } from "../src/capture-names.mjs";

test("formats local capture time with milliseconds", () => {
	assert.equal(
		timestampName(new Date(2026, 10, 20, 9, 8, 7, 6)),
		"2026-11-20_09-08-07-006",
	);
});

test("keeps RAW and JPEG together without overwriting existing images", async () => {
	const directory = await fs.mkdtemp(
		path.join(os.tmpdir(), "photobooth-names-"),
	);
	try {
		const timestamp = "2026-11-20_09-08-07-006";
		await fs.writeFile(path.join(directory, `${timestamp}.jpg`), "existing");
		const name = await createCaptureNamer(
			directory,
			new Date(2026, 10, 20, 9, 8, 7, 6),
		);
		const raw = path.join(directory, "raw.arw");
		const jpeg = path.join(directory, "jpeg.jpg");
		await fs.writeFile(raw, "raw");
		await fs.writeFile(jpeg, "jpeg");
		assert.equal(path.basename(await name(raw)), `${timestamp}_1.arw`);
		assert.equal(path.basename(await name(jpeg)), `${timestamp}_1.jpg`);
		assert.equal(
			await fs.readFile(path.join(directory, `${timestamp}.jpg`), "utf8"),
			"existing",
		);
		assert.equal(
			await fs.readFile(path.join(directory, `${timestamp}_1.arw`), "utf8"),
			"raw",
		);
		assert.equal(
			await fs.readFile(path.join(directory, `${timestamp}_1.jpg`), "utf8"),
			"jpeg",
		);
		await assert.rejects(fs.access(raw));
		await assert.rejects(fs.access(jpeg));
	} finally {
		await fs.rm(directory, { recursive: true, force: true });
	}
});
