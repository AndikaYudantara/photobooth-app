import { test } from "node:test";
import assert from "node:assert/strict";
import {
	pendingImageCount,
	downloadPendingImages,
} from "../src/pending-images.mjs";

const properties = (current) => ({ properties: [{ code: "D215", current }] });

test("reads the little-endian pending count and rejects invalid data", () => {
	assert.equal(pendingImageCount(properties("0000")), 0);
	assert.equal(pendingImageCount(properties("0100")), 1);
	assert.equal(pendingImageCount(properties("0001")), 256);
	assert.throws(() => pendingImageCount(properties("00")));
	assert.throws(() => pendingImageCount({ properties: [] }));
});

test("downloads every pending file and stops without an extra download", async () => {
	const counts = ["0200", "0100", "0000"];
	const calls = [];
	const saved = [];
	await downloadPendingImages(
		async (endpoint, method) => {
			calls.push([endpoint, method]);
			return endpoint === "/properties"
				? properties(counts.shift())
				: { file: `photo${calls.length}.jpg` };
		},
		async (result) => saved.push(result.file),
	);
	assert.equal(saved.length, 2);
	assert.deepEqual(
		calls.map(([endpoint]) => endpoint),
		["/properties", "/download", "/properties", "/download", "/properties"],
	);
});

test("propagates a download error without retrying", async () => {
	let downloads = 0;
	await assert.rejects(
		downloadPendingImages(
			async (endpoint) => {
				if (endpoint === "/properties") return properties("0100");
				downloads += 1;
				throw new Error("Transfer failed");
			},
			async () => {},
		),
		/Transfer failed/,
	);
	assert.equal(downloads, 1);
});
