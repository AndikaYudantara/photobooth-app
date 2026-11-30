import { test } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { DriveSync } from "../src/drive-sync.ts";

async function waitFor(check) {
	const until = Date.now() + 5000;
	while (!check()) {
		if (Date.now() > until) throw new Error("Timed out waiting for Drive sync");
		await new Promise((resolve) => setTimeout(resolve, 10));
	}
}

function fakeAuth() {
	return {
		connected: true,
		email: "test@example.invalid",
		load: async () => {},
		token: async () => "test-token",
	};
}

test("backfills and retries a partially uploaded photo without creating duplicates", async () => {
	const temp = await fs.mkdtemp(path.join(os.tmpdir(), "photobooth-drive-test-"));
	const base = path.join(temp, "photos");
	const data = path.join(temp, "data");
	const photo = path.join(base, "event", "final", "one.jpg");
	await fs.mkdir(path.dirname(photo), { recursive: true });
	await fs.writeFile(photo, "image");
	const realFetch = globalThis.fetch;
	let uploaded = false;
	let permissions = false;
	let uploads = 0;
	let failSharing = true;
	globalThis.fetch = async (input, init = {}) => {
		const url = String(input);
		const method = init.method || "GET";
		const json = (value, status = 200) =>
			new Response(JSON.stringify(value), { status });
		if (url.includes("generateIds")) return json({ ids: ["file-one"] });
		if (url.endsWith("/files?fields=id")) return json({ id: "folder-one" });
		if (url.includes("/upload/")) {
			uploads += 1;
			uploaded = true;
			return json({ id: "file-one" });
		}
		if (url.includes("/permissions")) {
			if (method === "POST") {
				if (failSharing) return json({}, 503);
				permissions = true;
				return json({});
			}
			return json({ permissions: permissions ? [{ type: "anyone", role: "reader" }] : [] });
		}
		if (url.includes("/files/file-one")) {
			if (!uploaded) return json({}, 404);
			return json({ id: "file-one", webViewLink: "https://drive.google.com/file/d/file-one/view" });
		}
		throw new Error(`Unexpected request: ${method} ${url}`);
	};
	let ready = false;
	const sync = new DriveSync(base, data, fakeAuth(), () => {
		if (sync.photo(photo).status === "ready") ready = true;
	});
	try {
		await sync.initialize();
		await waitFor(() => sync.state.error.includes("503"));
		assert.equal(sync.photo(photo).status, "pending");
		failSharing = false;
		sync.kick();
		await waitFor(() => ready);
		assert.equal(uploads, 1);
		assert.equal(sync.photo(photo).url, "https://drive.google.com/file/d/file-one/view");
		assert.equal(permissions, true);
		await waitFor(() => !sync.running);
	} finally {
		sync.stop();
		globalThis.fetch = realFetch;
		await fs.rm(temp, { recursive: true, force: true });
	}
});

test("deletes expired Drive copies without reuploading existing local originals", async () => {
	const temp = await fs.mkdtemp(path.join(os.tmpdir(), "photobooth-drive-test-"));
	const base = path.join(temp, "photos");
	const data = path.join(temp, "data");
	const photo = path.join(base, "final", "old.jpg");
	await fs.mkdir(path.dirname(photo), { recursive: true });
	await fs.mkdir(data, { recursive: true });
	await fs.writeFile(photo, "image");
	await fs.writeFile(path.join(data, "drive-sync.json"), JSON.stringify({
		folderId: "folder-one",
		jobs: [{ path: photo, id: "file-old", startedAt: Date.now() - 31 * 86400000, url: "https://drive.google.com/file/d/file-old/view" }],
	}));
	const realFetch = globalThis.fetch;
	const requests = [];
	let failDelete = true;
	globalThis.fetch = async (input, init = {}) => {
		requests.push([String(input), init.method]);
		return new Response(null, { status: failDelete ? 503 : 204 });
	};
	let cleaned = false;
	const sync = new DriveSync(base, data, fakeAuth(), () => {
		if (!failDelete && requests.length > 1 && sync.photo(photo).status === "expired") cleaned = true;
	});
	try {
		await sync.initialize();
		await waitFor(() => sync.state.error.includes("503"));
		assert.equal(sync.photo(photo).status, "expired");
		failDelete = false;
		sync.kick();
		await waitFor(() => cleaned);
		assert.match(requests[0][0], /\/files\/file-old$/);
		assert.equal(requests[0][1], "DELETE");
		assert.equal(requests.length, 2);
		assert.equal(sync.photo(photo).status, "expired");
		assert.equal(await fs.readFile(photo, "utf8"), "image");
		await waitFor(() => !sync.running);
	} finally {
		sync.stop();
		globalThis.fetch = realFetch;
		await fs.rm(temp, { recursive: true, force: true });
	}
});

test("prioritizes a newly saved photo over remaining backfill", async () => {
	const temp = await fs.mkdtemp(path.join(os.tmpdir(), "photobooth-drive-test-"));
	const base = path.join(temp, "photos");
	const data = path.join(temp, "data");
	const dir = path.join(base, "final");
	await fs.mkdir(dir, { recursive: true });
	const older = path.join(dir, "older.jpg");
	const newer = path.join(dir, "newer.jpg");
	const current = path.join(dir, "current.jpg");
	await fs.writeFile(older, "old");
	await fs.writeFile(newer, "new");
	await fs.utimes(older, new Date(1000), new Date(1000));
	await fs.utimes(newer, new Date(2000), new Date(2000));
	const realFetch = globalThis.fetch;
	const uploaded = new Set();
	const order = [];
	let nextId = 0;
	let release;
	let firstUploadStarted = false;
	const gate = new Promise((resolve) => { release = resolve; });
	globalThis.fetch = async (input, init = {}) => {
		const url = String(input);
		const method = init.method || "GET";
		const json = (value, status = 200) => new Response(JSON.stringify(value), { status });
		if (url.includes("generateIds")) return json({ ids: [`file-${++nextId}`] });
		if (url.endsWith("/files?fields=id")) return json({ id: "folder-one" });
		if (url.includes("/upload/")) {
			const body = init.body.toString();
			const metadata = JSON.parse(body.match(/\r\n\r\n(\{[^\r]+\})\r\n/)[1]);
			order.push(metadata.name);
			if (order.length === 1) {
				firstUploadStarted = true;
				await gate;
			}
			uploaded.add(metadata.id);
			return json({ id: metadata.id });
		}
		if (url.includes("/permissions")) return json({ permissions: [{ type: "anyone", role: "reader" }] });
		const id = url.match(/\/files\/(file-\d+)/)?.[1];
		if (id) return uploaded.has(id) ? json({ webViewLink: `https://drive.google.com/file/d/${id}/view` }) : json({}, 404);
		throw new Error(`Unexpected request: ${method} ${url}`);
	};
	const sync = new DriveSync(base, data, fakeAuth(), () => {});
	try {
		await sync.initialize();
		await waitFor(() => firstUploadStarted);
		await fs.writeFile(current, "current");
		sync.setCurrent(current);
		release();
		await waitFor(() => order.length === 3 && !sync.running);
		assert.deepEqual(order, ["newer.jpg", "current.jpg", "older.jpg"]);
		assert.equal(sync.photo(current).status, "ready");
	} finally {
		release();
		sync.stop();
		globalThis.fetch = realFetch;
		await fs.rm(temp, { recursive: true, force: true });
	}
});
