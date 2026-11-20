import { app, BrowserWindow, ipcMain, shell } from "electron";
import { spawn, execFile, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { promises as fs } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import WebSocket from "ws";
import started from "electron-squirrel-startup";
import { downloadPendingImages } from "./pending-images.mjs";
import { createCaptureNamer } from "./capture-names.mjs";
import { parseCameraSettings } from "./camera-settings.mjs";

const execFileAsync = promisify(execFile);
const captureDir = () => path.join(app.getPath("pictures"), "Photobooth");
let window: BrowserWindow | undefined;
let child: ChildProcess | undefined;
let socket: WebSocket | undefined;
let port = 0;
let stopping = false;
let busy = false;
let reconnectTimer: NodeJS.Timeout | undefined;
let state = {
	service: "starting",
	connected: false,
	message: "Starting camera service...",
	lastFile: "",
	preview: "",
	settings: null as CameraSettings | null,
	focus: "released" as CameraState["focus"],
};

function update(patch: Partial<typeof state>) {
	state = { ...state, ...patch };
	if (window && !window.isDestroyed())
		window.webContents.send("camera:state", state);
}

async function listenerOwned() {
	if (!child?.pid || child.exitCode !== null || !port) return false;
	const { stdout } = await execFileAsync("netstat.exe", ["-ano", "-p", "tcp"], {
		windowsHide: true,
	});
	return stdout.split(/\r?\n/).some((line) => {
		const fields = line.trim().split(/\s+/);
		return (
			fields[0] === "TCP" &&
			fields[1] === `127.0.0.1:${port}` &&
			fields[3] === "LISTENING" &&
			Number(fields[4]) === child?.pid
		);
	});
}

async function request(endpoint: string, method = "GET", timeout = 10000) {
	if (!(await listenerOwned()))
		throw new Error("Camera service ownership could not be verified.");
	const response = await fetch(`http://127.0.0.1:${port}${endpoint}`, {
		method,
		headers: { "X-Photobooth-Request": "1" },
		signal: AbortSignal.timeout(timeout),
	});
	const result = (await response.json()) as Record<string, unknown>;
	if (!response.ok)
		throw new Error(
			`${result.error || "Camera request failed"}${result.hresult ? ` (${result.hresult})` : ""}`,
		);
	return result;
}

async function choosePort() {
	const server = createServer();
	await new Promise<void>((resolve, reject) => {
		server.once("error", reject);
		server.listen(0, "127.0.0.1", resolve);
	});
	const address = server.address();
	if (!address || typeof address === "string")
		throw new Error("Unable to allocate a service port.");
	const selected = address.port;
	await new Promise<void>((resolve, reject) =>
		server.close((error) => (error ? reject(error) : resolve())),
	);
	return selected;
}

async function subscribe() {
	if (stopping) return;
	if (!(await listenerOwned())) {
		update({
			service: "error",
			connected: false,
			message: "Camera service ownership could not be verified.",
		});
		return;
	}
	const current = new WebSocket(`ws://127.0.0.1:${port}/events`, {
		headers: { "X-Photobooth-Request": "1" },
	});
	socket = current;
	current.on("message", (data) => {
		try {
			const event = JSON.parse(data.toString());
			if (event.type === "status" && typeof event.connected === "boolean") {
				update({
					connected: event.connected,
					...(!event.connected
						? { settings: null, focus: "released" as const }
						: {}),
					message: event.connected ? "Camera connected" : "Camera disconnected",
				});
			} else if (event.type === "properties" && state.connected) {
				update({ settings: parseCameraSettings(event.data) });
			} else if (event.type === "poll_error") {
				update({
					settings: null,
					message:
						typeof event.error?.error === "string"
							? event.error.error
							: "Camera polling failed",
				});
			}
		} catch (error) {
			update({ settings: null });
			console.error("Invalid camera event:", error);
		}
	});
	current.on("error", (error) =>
		console.error("Camera event stream:", error.message),
	);
	current.on("close", () => {
		if (socket === current) socket = undefined;
		if (!stopping && child && child.exitCode === null) {
			update({
				settings: null,
				message: "Camera status stream disconnected. Reconnecting...",
			});
			reconnectTimer = setTimeout(() => {
				void subscribe().catch((error) => update({ message: String(error) }));
			}, 3000);
		}
	});
}

async function startService() {
	if (child && child.exitCode === null) return;
	stopping = false;
	update({
		service: "starting",
		connected: false,
		settings: null,
		focus: "released",
		message: "Starting camera service...",
	});
	const cameraFolder = app.isPackaged
		? path.join(process.resourcesPath, "camera")
		: path.join(app.getAppPath(), "camera");
	const executable = path.join(cameraFolder, "PhotoboothCamera.exe");
	let launched: ChildProcess | undefined;
	try {
		await fs.access(executable);
		await fs.mkdir(captureDir(), { recursive: true });
		port = await choosePort();
		if (stopping) return;
		const process = spawn(
			executable,
			["--port", String(port), "--capture-dir", captureDir()],
			{ cwd: cameraFolder, shell: false, windowsHide: true },
		);
		launched = process;
		child = process;
		process.stdout?.on("data", (data) =>
			console.log("[camera]", data.toString()),
		);
		process.stderr?.on("data", (data) =>
			console.error("[camera]", data.toString()),
		);
		process.on("error", (error) =>
			update({
				service: "error",
				connected: false,
				message: `Camera service failed: ${error.message}`,
			}),
		);
		process.on("exit", (code) => {
			if (child === process) child = undefined;
			socket?.close();
			if (!stopping)
				update({
					service: "error",
					connected: false,
					settings: null,
					focus: "released",
					message: `Camera service exited (${code ?? "unknown"}).`,
				});
		});
		const deadline = Date.now() + 10000;
		while (
			Date.now() < deadline &&
			child === process &&
			process.exitCode === null
		) {
			if (await listenerOwned()) {
				const status = await request("/status");
				update({
					service: "ready",
					connected: status.connected === true,
					message:
						status.connected === true
							? "Camera connected"
							: "Camera disconnected",
				});
				await subscribe();
				return;
			}
			await new Promise((resolve) => setTimeout(resolve, 250));
		}
		if (child === process && process.exitCode === null) process.kill();
		throw new Error(
			"Camera service did not start or its listener could not be verified.",
		);
	} catch (error) {
		if (launched && child === launched) {
			child = undefined;
			if (launched.pid && launched.exitCode === null) launched.kill();
		}
		if (stopping) return;
		update({
			service: "error",
			connected: false,
			message:
				error instanceof Error && "code" in error && error.code === "ENOENT"
					? "Camera service not found. Add PhotoboothCamera.exe to the camera folder."
					: String(error),
		});
	}
}

async function command(endpoint: string) {
	if (busy) throw new Error("A camera operation is already in progress.");
	if (state.service !== "ready")
		throw new Error("Camera service is not ready.");
	busy = true;
	let shutterRequestStarted = false;
	try {
		const nameCapture =
			endpoint === "/capture" || endpoint === "/download"
				? await createCaptureNamer(captureDir(), new Date())
				: undefined;
		shutterRequestStarted = ["/focus", "/focus/release", "/capture"].includes(
			endpoint,
		);
		const result = await request(endpoint, "POST", 45000);
		if (endpoint === "/focus") {
			if (result.focused !== true || result.halfPressed !== true)
				throw new Error("Focus hold could not be confirmed.");
			update({ focus: "held", message: "Focus locked. Half shutter held." });
		}
		if (endpoint === "/focus/release") {
			if (result.halfPressed !== false)
				throw new Error("Focus release could not be confirmed.");
			update({ focus: "released", message: "Focus released" });
		}
		if (endpoint === "/capture") update({ focus: "released" });
		shutterRequestStarted = false;
		if (endpoint === "/connect")
			update({ connected: true, message: "Camera connected" });
		if (endpoint === "/disconnect")
			update({
				connected: false,
				settings: null,
				focus: "released",
				message: "Camera disconnected",
			});
		if (endpoint === "/capture" || endpoint === "/download") {
			let saved = 0;
			let jpegSaved = false;
			const save = async (image: Record<string, unknown>) => {
				if (typeof image.file !== "string")
					throw new Error("Service did not return a file path.");
				const source = path.resolve(image.file);
				const relative = path.relative(captureDir(), source);
				if (!relative || relative.startsWith("..") || path.isAbsolute(relative))
					throw new Error(
						"Service returned a path outside the capture directory.",
					);
				let file: string;
				try {
					file = await nameCapture!(source);
				} catch (error) {
					throw new Error(
						`Image saved as ${path.basename(source)}, but it could not be renamed: ${error instanceof Error ? error.message : String(error)}`,
					);
				}
				const jpeg = /\.jpe?g$/i.test(file);
				if (jpeg) {
					const preview = `data:image/jpeg;base64,${(await fs.readFile(file)).toString("base64")}`;
					update({ lastFile: path.basename(file), preview });
					jpegSaved = true;
				} else if (!jpegSaved) {
					update({ lastFile: path.basename(file), preview: "" });
				}
				saved += 1;
			};
			await save(result);
			update({ message: "Downloading remaining images..." });
			try {
				await downloadPendingImages(request, save);
			} catch (error) {
				throw new Error(
					`${saved} image(s) saved, but remaining images could not be downloaded: ${error instanceof Error ? error.message : String(error)}. Use Download pending image to recover them before taking another photo.`,
				);
			}
			update({
				message: saved === 1 ? "Photo saved" : `${saved} images saved`,
			});
		}
		return state;
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		if (shutterRequestStarted && state.connected) {
			const warning = `${message} Focus release is unconfirmed; use Release focus.`;
			update({ focus: "unknown", message: warning });
			throw new Error(warning);
		}
		update({ message });
		throw error;
	} finally {
		busy = false;
	}
}

async function setCameraSetting(kind: unknown, value: unknown) {
	if (busy) throw new Error("A camera operation is already in progress.");
	if (state.service !== "ready" || !state.connected || !state.settings)
		throw new Error("Camera settings are unavailable.");
	let endpoint: string;
	if (
		kind === "iso" &&
		typeof value === "number" &&
		Number.isInteger(value) &&
		state.settings.isoChoices.includes(value) &&
		(value === 0xffffff || (value >= 1 && value <= 99999))
	) {
		endpoint = `/iso/${value === 0xffffff ? "auto" : value}`;
	} else if (
		kind === "shutter" &&
		(value === "faster" || value === "slower") &&
		state.settings.shutterAvailable
	) {
		endpoint = `/shutter/${value}`;
	} else throw new Error("Unsupported camera setting.");
	busy = true;
	try {
		await request(endpoint, "POST", 250000);
		update({ message: "Camera setting updated" });
	} catch (error) {
		update({ message: error instanceof Error ? error.message : String(error) });
		throw error;
	} finally {
		try {
			if (state.connected)
				update({ settings: parseCameraSettings(await request("/properties")) });
		} catch {
			update({ settings: null });
		}
		busy = false;
	}
}

async function shutdown() {
	stopping = true;
	if (reconnectTimer) clearTimeout(reconnectTimer);
	socket?.close();
	const process = child;
	if (!process || process.exitCode !== null) return;
	const exited = new Promise<void>((resolve) =>
		process.once("exit", () => resolve()),
	);
	try {
		await request("/shutdown", "POST", 45000);
	} catch (error) {
		console.error("Camera shutdown:", error);
	}
	await Promise.race([
		exited,
		new Promise<void>((resolve) => setTimeout(resolve, 5000)),
	]);
	if (process.exitCode === null) process.kill();
}

function createWindow() {
	window = new BrowserWindow({
		width: 1280,
		height: 820,
		minWidth: 760,
		minHeight: 600,
		backgroundColor: "#f4f3ef",
		webPreferences: {
			preload: path.join(__dirname, "preload.cjs"),
			contextIsolation: true,
			nodeIntegration: false,
		},
	});
	window.setMenuBarVisibility(false);
	if (MAIN_WINDOW_VITE_DEV_SERVER_URL)
		void window.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
	else
		void window.loadFile(
			path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`),
		);
}

if (started) app.quit();
else {
	app.whenReady().then(() => {
		ipcMain.handle("camera:state", () => ({
			...state,
			directory: captureDir(),
		}));
		ipcMain.handle("camera:command", (_event, action: string) => {
			if (
				![
					"connect",
					"disconnect",
					"capture",
					"download",
					"focus",
					"focus-release",
				].includes(action)
			)
				throw new Error("Unknown camera operation.");
			return command(
				action === "focus-release" ? "/focus/release" : `/${action}`,
			);
		});
		ipcMain.handle("camera:setting", (_event, kind: unknown, value: unknown) =>
			setCameraSetting(kind, value),
		);
		ipcMain.handle("camera:restart", () => startService());
		ipcMain.handle("camera:open-folder", async () => {
			await fs.mkdir(captureDir(), { recursive: true });
			return shell.openPath(captureDir());
		});
		createWindow();
		void startService();
		app.on("activate", () => {
			if (BrowserWindow.getAllWindows().length === 0) createWindow();
		});
	});
	app.on("window-all-closed", () => app.quit());
	let quitting = false;
	app.on("before-quit", (event) => {
		if (quitting) return;
		event.preventDefault();
		quitting = true;
		void shutdown().finally(() => app.quit());
	});
}
