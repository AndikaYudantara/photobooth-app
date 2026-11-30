import { randomBytes } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import type { DriveAuth } from "./drive-auth";
import { listFinalPhotoFiles } from "./gallery.mjs";

type Job = {
	path: string;
	id?: string;
	startedAt?: number;
	url?: string;
	expired?: boolean;
};

type Manifest = { folderId?: string; jobs: Job[] };
type PhotoStatus = {
	status: "pending" | "ready" | "expired" | "unavailable";
	url?: string;
	expiresAt?: number;
};

const retention = 30 * 24 * 60 * 60 * 1000;
const api = "https://www.googleapis.com/drive/v3";

export class DriveSync {
	private manifest: Manifest = { jobs: [] };
	private running = false;
	private rerun = false;
	private connecting = false;
	private timer?: NodeJS.Timeout;
	private current = "";
	private error = "";
	private initialized = false;
	private stopped = false;
	private readonly base: string;
	private readonly dataDir: string;
	private readonly auth: DriveAuth;
	private readonly notify: () => void;

	constructor(
		base: string,
		dataDir: string,
		auth: DriveAuth,
		notify: () => void,
	) {
		this.base = base;
		this.dataDir = dataDir;
		this.auth = auth;
		this.notify = notify;
	}

	get state() {
		return {
			connected: this.auth.connected,
			email: this.auth.email,
			error: this.error,
			currentPath: this.current,
			photo: this.photo(this.current),
		};
	}

	photo(filePath: string): PhotoStatus {
		if (!this.auth.connected || !filePath) return { status: "unavailable" };
		const job = this.manifest.jobs.find((entry) => entry.path === filePath);
		if (!job) return { status: "pending" };
		if (job.expired) return { status: "expired" };
		if (job.url && job.startedAt) {
			if (Date.now() >= job.startedAt + retention) return { status: "expired" };
			return {
				status: "ready",
				url: job.url,
				expiresAt: job.startedAt + retention,
			};
		}
		return { status: "pending" };
	}

	async initialize() {
		await this.auth.load();
		try {
			const parsed: unknown = JSON.parse(
				await fs.readFile(path.join(this.dataDir, "drive-sync.json"), "utf8"),
			);
			if (
				!parsed ||
				typeof parsed !== "object" ||
				!("jobs" in parsed) ||
				!Array.isArray(parsed.jobs) ||
				!parsed.jobs.every(
					(job: unknown) =>
						job &&
						typeof job === "object" &&
						"path" in job &&
						typeof job.path === "string" &&
						(!("id" in job) || typeof job.id === "string") &&
						(!("startedAt" in job) || typeof job.startedAt === "number") &&
						(!("url" in job) || typeof job.url === "string") &&
						(!("expired" in job) || typeof job.expired === "boolean"),
				) ||
				("folderId" in parsed && typeof parsed.folderId !== "string")
			)
				throw new Error("The Drive sync record is invalid.");
			this.manifest = parsed as Manifest;
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
		}
		this.initialized = true;
		this.timer = setInterval(() => this.kick(), 60000);
		this.kick();
	}

	async connect(clientFile: string) {
		if (!this.initialized) throw new Error("Drive sync has not started.");
		if (this.connecting) throw new Error("Google sign-in is already in progress.");
		this.connecting = true;
		try {
			await this.auth.connect(clientFile);
			this.error = "";
			this.notify();
			this.kick();
		} finally {
			this.connecting = false;
		}
	}

	setCurrent(filePath: string) {
		this.current = filePath;
		this.notify();
		this.kick();
	}

	kick() {
		if (!this.initialized || !this.auth.connected || this.stopped) return;
		if (this.running) {
			this.rerun = true;
			return;
		}
		this.running = true;
		void this.run()
			.catch((error: unknown) => {
				this.error = error instanceof Error ? error.message : String(error);
				this.notify();
			})
			.finally(() => {
				this.running = false;
				if (this.rerun) {
					this.rerun = false;
					this.kick();
				}
			});
	}

	stop() {
		this.stopped = true;
		if (this.timer) clearInterval(this.timer);
	}

	private async save() {
		const file = path.join(this.dataDir, "drive-sync.json");
		const temp = `${file}.tmp`;
		await fs.mkdir(this.dataDir, { recursive: true });
		await fs.writeFile(temp, JSON.stringify(this.manifest));
		await fs.rename(temp, file);
	}

	private async request(url: string, init: RequestInit = {}, allow404 = false) {
		const token = await this.auth.token();
		const headers = new Headers(init.headers);
		headers.set("Authorization", `Bearer ${token}`);
		const response = await fetch(url, {
			...init,
			headers,
			signal: AbortSignal.timeout(60000),
		});
		if (!response.ok && !(allow404 && response.status === 404))
			throw new Error(`Google Drive request failed (${response.status}). Check the connection, Drive storage and sharing settings.`);
		return response;
	}

	private async json(url: string, init?: RequestInit) {
		const response = await this.request(url, init);
		const data: unknown = await response.json();
		if (!data || typeof data !== "object")
			throw new Error("Google Drive returned an invalid response.");
		return data;
	}

	private async createFolder() {
		if (this.manifest.folderId) return this.manifest.folderId;
		const result = await this.json(`${api}/files?fields=id`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				name: "Photobooth digital copies",
				mimeType: "application/vnd.google-apps.folder",
			}),
		});
		if (!("id" in result) || typeof result.id !== "string")
			throw new Error("Google Drive did not return a folder ID.");
		this.manifest.folderId = result.id;
		try {
			await this.save();
		} catch (error) {
			delete this.manifest.folderId;
			throw error;
		}
		return result.id;
	}

	private async upload(job: Job) {
		if (!job.id) {
			const ids = await this.json(`${api}/files/generateIds?count=1&space=drive`);
			if (!("ids" in ids) || !Array.isArray(ids.ids) || typeof ids.ids[0] !== "string")
				throw new Error("Google Drive did not return a file ID.");
			job.id = ids.ids[0];
			job.startedAt = Date.now();
			try {
				await this.save();
			} catch (error) {
				delete job.id;
				delete job.startedAt;
				throw error;
			}
		}
		const id = encodeURIComponent(job.id);
		const existing = await this.request(`${api}/files/${id}?fields=id,webViewLink`, {}, true);
		if (existing.status === 404) {
			const folder = await this.createFolder();
			const data = await fs.readFile(job.path);
			const boundary = `photobooth_${randomBytes(16).toString("hex")}`;
			const ext = path.extname(job.path).toLowerCase();
			const mime = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
			const metadata = JSON.stringify({
				id: job.id,
				name: path.basename(job.path),
				parents: [folder],
				mimeType: mime,
			});
			const body = Buffer.concat([
				Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: ${mime}\r\n\r\n`),
				data,
				Buffer.from(`\r\n--${boundary}--\r\n`),
			]);
			await this.request("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart", {
				method: "POST",
				headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
				body,
			});
		}
		const permissions = await this.json(`${api}/files/${id}/permissions?fields=permissions(type,role)`);
		if (!("permissions" in permissions) || !Array.isArray(permissions.permissions))
			throw new Error("Google Drive did not return file permissions.");
		if (!permissions.permissions.some((item: { type?: string; role?: string }) => item.type === "anyone" && item.role === "reader")) {
			await this.request(`${api}/files/${id}/permissions`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ type: "anyone", role: "reader", allowFileDiscovery: false }),
			});
		}
		const file = await this.json(`${api}/files/${id}?fields=webViewLink`);
		if (!("webViewLink" in file) || typeof file.webViewLink !== "string")
			throw new Error("Google Drive did not return a photo link.");
		job.url = file.webViewLink;
		try {
			await this.save();
		} catch (error) {
			delete job.url;
			throw error;
		}
		this.notify();
	}

	private async run() {
		this.error = "";
		const failures: string[] = [];
		for (const job of this.manifest.jobs) {
			if (!job.expired && job.id && job.startedAt && Date.now() >= job.startedAt + retention) {
				try {
					await this.request(`${api}/files/${encodeURIComponent(job.id)}`, { method: "DELETE" }, true);
					job.expired = true;
					delete job.url;
					await this.save();
					this.notify();
				} catch (error) {
					failures.push(`Cleanup ${path.basename(job.path)}: ${error instanceof Error ? error.message : String(error)}`);
					this.error = failures[0];
					this.notify();
					return;
				}
			}
		}
		const files = await listFinalPhotoFiles(this.base);
		const known = new Set(this.manifest.jobs.map((job) => job.path));
		for (const file of files) {
			if (!known.has(file.path)) {
				this.manifest.jobs.push({ path: file.path });
				known.add(file.path);
			}
		}
		await this.save();
		const ordered = this.manifest.jobs.filter((job) => !job.expired && !job.url).sort(
			(a, b) => Number(b.path === this.current) - Number(a.path === this.current),
		);
		while (ordered.length || (this.current && !known.has(this.current))) {
			if (this.current && !known.has(this.current)) {
				const job = { path: this.current };
				this.manifest.jobs.push(job);
				known.add(job.path);
				ordered.unshift(job);
				await this.save();
			}
			const currentIndex = ordered.findIndex((job) => job.path === this.current);
			if (currentIndex > 0) ordered.unshift(...ordered.splice(currentIndex, 1));
			const job = ordered.shift();
			if (!job) break;
			if (!job.expired && !job.url && (!job.startedAt || Date.now() < job.startedAt + retention)) {
				try {
					await this.upload(job);
				} catch (error) {
					failures.push(`Upload ${path.basename(job.path)}: ${error instanceof Error ? error.message : String(error)}`);
					if ((error as NodeJS.ErrnoException).code !== "ENOENT") break;
				}
			}
		}
		this.error = failures[0] || "";
		this.notify();
	}
}
