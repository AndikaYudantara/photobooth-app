import {
	app,
	BrowserWindow,
	dialog,
	ipcMain,
	nativeImage,
	screen,
	shell,
	type BrowserWindowConstructorOptions,
} from "electron";
import { spawn, execFile, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { promises as fs } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import WebSocket from "ws";
import started from "electron-squirrel-startup";
import { downloadPendingImages, pendingImageCount } from "./pending-images.mjs";
import { captureWithRetry } from "./capture-retry.mjs";
import { createCaptureNamer, timestampName } from "./capture-names.mjs";
import { findFilter, findLayout } from "./print-options.mjs";
import { createSessionDirectory } from "./session-folder.mjs";
import { createPaymentSimulation } from "./payment-simulation.mjs";
import { DriveSync } from "./drive-sync";
import { DriveAuth } from "./drive-auth";
import {
	parseCameraSettings,
	validatePropertyWrite,
} from "./camera-settings.mjs";
import {
	isImageFile,
	isPathInsideDir,
	listFinalPhotoFiles,
} from "./gallery.mjs";
import {
	choosePrinter,
	drawPrintWithBleed,
	openPrinterPreferences,
	printDocument,
	printerStatus,
	saveAndPrint,
	validateSafeMargin,
} from "./printers.mjs";

const execFileAsync = promisify(execFile);
const captureDir = () => path.join(app.getPath("pictures"), "Photobooth");
let window: BrowserWindow | undefined;
let guestWindow: BrowserWindow | undefined;
let paymentSimulation: ReturnType<typeof createPaymentSimulation> | undefined;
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
	sessionName: "",
	directory: "",
	timerSeconds: 0,
	countdown: 0,
	layoutId: "landscape-1",
	filterId: "none",
	shot: 0,
	shots: 0,
	finalPreview: "",
};
type Sequence = { cancelled: boolean; wake?: () => void };
let sequence: Sequence | undefined;
let lastJpeg = "";
let pendingFinal: Buffer | undefined;
const composeRequests = new Map<
	number,
	{ resolve: (data: Buffer) => void; reject: (error: Error) => void }
>();
let composeId = 0;
let customCount = 1;
let printerState: PrinterState = {
	printers: [],
	selectedName: "",
	safeMargin: 0,
};
let printerPreference = "";
let printing = false;
let savingFinal = false;
let printerReady: Promise<void> | undefined;
let drive: DriveSync | undefined;
let driveError = "";

function driveState(): DriveState {
	return drive?.state ?? {
		connected: false,
		email: "",
		error: driveError,
		currentPath: "",
		photo: { status: "unavailable" },
	};
}

function notifyDrive() {
	for (const target of [window, guestWindow])
		if (target && !target.isDestroyed())
			target.webContents.send("drive:state", driveState());
}

async function loadPrinterPreference() {
	try {
		const saved: unknown = JSON.parse(
			await fs.readFile(
				path.join(app.getPath("userData"), "printer.json"),
				"utf8",
			),
		);
		if (
			!saved ||
			typeof saved !== "object" ||
			!("name" in saved) ||
			typeof saved.name !== "string"
		)
			throw new Error("Invalid saved printer preference.");
		printerPreference = saved.name;
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
	}
	try {
		const saved: unknown = JSON.parse(
			await fs.readFile(
				path.join(app.getPath("userData"), "print-margin.json"),
				"utf8",
			),
		);
		printerState = { ...printerState, safeMargin: validateSafeMargin(saved) };
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
	}
}

async function readPrinters() {
	printerReady ??= loadPrinterPreference();
	await printerReady;
	if (!window || window.isDestroyed())
		throw new Error("Main window is not available.");
	const installed = await window.webContents.getPrintersAsync();
	const { stdout } = await execFileAsync(
		"powershell.exe",
		[
			"-NoProfile",
			"-NonInteractive",
			"-Command",
			"$ErrorActionPreference = 'Stop'; [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new(); ConvertTo-Json -InputObject @(Get-CimInstance Win32_Printer | Select-Object Name,Default,WorkOffline,PrinterStatus) -Compress",
		],
		{ windowsHide: true, timeout: 15000 },
	);
	const details: {
		Name: string;
		Default: boolean;
		WorkOffline: boolean;
		PrinterStatus: number;
	}[] = JSON.parse(stdout);
	const printers: PrinterState["printers"] = installed.map((printer) => {
		const detail = details.find(
			(item) => item.Name.toLowerCase() === printer.name.toLowerCase(),
		);
		return {
			name: printer.name,
			displayName: printer.displayName || printer.name,
			status: printerStatus(detail),
		};
	});
	const systemDefault = details.find((item) => item.Default)?.Name ?? "";
	printerState = {
		...printerState,
		printers,
		selectedName: choosePrinter(printers, printerPreference, systemDefault),
	};
	for (const target of [window, guestWindow])
		if (target && !target.isDestroyed())
			target.webContents.send("printer:state", printerState);
	return printerState;
}

async function refreshPrinters() {
	try {
		return await readPrinters();
	} catch (error) {
		printerState = { ...printerState, printers: [] };
		for (const target of [window, guestWindow])
			if (target && !target.isDestroyed())
				target.webContents.send("printer:state", printerState);
		throw error;
	}
}

async function selectPrinter(name: unknown) {
	if (
		typeof name !== "string" ||
		!printerState.printers.some((printer) => printer.name === name)
	)
		throw new Error("Select an installed printer.");
	await fs.writeFile(
		path.join(app.getPath("userData"), "printer.json"),
		JSON.stringify({ name }),
	);
	printerPreference = name;
	printerState = { ...printerState, selectedName: name };
	for (const target of [window, guestWindow])
		if (target && !target.isDestroyed())
			target.webContents.send("printer:state", printerState);
	return printerState;
}

async function setPrintSafeMargin(value: unknown) {
	printerReady ??= loadPrinterPreference();
	await printerReady;
	const safeMargin = validateSafeMargin(value);
	await fs.writeFile(
		path.join(app.getPath("userData"), "print-margin.json"),
		JSON.stringify(safeMargin),
	);
	printerState = { ...printerState, safeMargin };
	for (const target of [window, guestWindow])
		if (target && !target.isDestroyed())
			target.webContents.send("printer:state", printerState);
	return printerState;
}

async function printImage(data: Buffer, printerName: string) {
	const image = nativeImage.createFromBuffer(data);
	if (image.isEmpty())
		throw new Error("The photo could not be decoded for printing.");
	const { width, height } = image.getSize();
	const safeMargin = printerState.safeMargin;
	const printWindow = new BrowserWindow({
		show: false,
		webPreferences: { contextIsolation: true, nodeIntegration: false },
	});
	try {
		await printWindow.loadURL(
			`data:text/html;charset=utf-8,${encodeURIComponent(printDocument)}`,
		);
		const src = `data:image/png;base64,${image.toPNG().toString("base64")}`;
		await printWindow.webContents.executeJavaScript(
			`document.images[0].src = ${JSON.stringify(src)}; document.images[0].decode()`,
		);
		if (safeMargin > 0) {
			await printWindow.webContents.executeJavaScript(`
				(async () => {
					const image = document.images[0];
					const canvas = document.createElement("canvas");
					canvas.width = image.naturalWidth;
					canvas.height = image.naturalHeight;
					const context = canvas.getContext("2d");
					if (!context) throw new Error("Print canvas is unavailable.");
					(${drawPrintWithBleed.toString()})(context, image, ${safeMargin});
					image.src = canvas.toDataURL("image/png");
					await image.decode();
				})()
			`);
		}
		await new Promise<void>((resolve, reject) => {
			printWindow.webContents.print(
				{
					silent: true,
					deviceName: printerName,
					landscape: width > height,
					usePrinterDefaultPageSize: true,
					margins: { marginType: "none" },
				},
				(success, reason) =>
					success
						? resolve()
						: reject(new Error(reason || "The print job failed.")),
			);
		});
	} finally {
		if (!printWindow.isDestroyed()) printWindow.close();
	}
}

async function withPrinter(action: (name: string) => Promise<void>) {
	if (printing) throw new Error("A print job is already in progress.");
	printing = true;
	try {
		const current = await refreshPrinters();
		const printer = current.printers.find(
			(item) => item.name === current.selectedName,
		);
		if (!printer || printer.status === "offline")
			throw new Error(
				"The selected printer is unavailable. Check its connection and refresh printers.",
			);
		await action(printer.name);
	} finally {
		printing = false;
	}
}

function composeInRenderer(payload: {
	layoutId: string;
	filterId: string;
	images: Buffer[];
}) {
	return new Promise<Buffer>((resolve, reject) => {
		if (!window || window.isDestroyed())
			return reject(new Error("Main window is not available."));
		const id = ++composeId;
		const timeout = setTimeout(() => {
			composeRequests.delete(id);
			reject(new Error("Final image processing timed out."));
		}, 60000);
		composeRequests.set(id, {
			resolve: (data) => {
				clearTimeout(timeout);
				resolve(data);
			},
			reject: (error) => {
				clearTimeout(timeout);
				reject(error);
			},
		});
		window.webContents.send("compose:request", id, payload);
	});
}

async function runSequence() {
	if (sequence) {
		sequence.cancelled = true;
		sequence.wake?.();
		update({
			message: "Cancelling after the current camera operation finishes...",
		});
		return state;
	}
	if (busy) throw new Error("A camera operation is already in progress.");
	if (pendingFinal || savingFinal || printing)
		throw new Error(
			"Finish the current photo before starting another sequence.",
		);
	if (state.service !== "ready" || !state.connected)
		throw new Error("Camera is not connected.");
	const layout = state.layoutId.startsWith("custom:")
		? { id: state.layoutId, count: customCount }
		: findLayout(state.layoutId);
	const filter = findFilter(state.filterId);
	if (!layout || !filter) throw new Error("Unknown layout or filter.");
	const current: Sequence = { cancelled: false };
	drive?.setCurrent("");
	sequence = current;
	pendingFinal = undefined;
	const files: string[] = [];
	update({ finalPreview: "", shot: 1, shots: layout.count });
	try {
		for (let index = 0; index < layout.count && !current.cancelled; index++) {
			update({ shot: index + 1 });
			for (let left = state.timerSeconds; left > 0 && !current.cancelled; left--) {
				update({ countdown: left });
				await new Promise<void>((resolve) => {
					const timer = setTimeout(resolve, 1000);
					current.wake = () => {
						clearTimeout(timer);
						resolve();
					};
				});
				current.wake = undefined;
			}
			update({ countdown: 0 });
			if (current.cancelled) break;
			lastJpeg = "";
			const captured = await captureWithRetry({
				capture: () => command("/capture"),
				recover: async () => {
					const pending = pendingImageCount(await request("/properties"));
					if (!pending) return false;
					update({
						message: "Recovering a pending image from the last attempt...",
					});
					await command("/download");
					return true;
				},
				cancelled: () => current.cancelled,
				retrying: () =>
					update({
						message: "No photo received. Retrying the shutter; press Cancel to stop.",
					}),
				wait: async () => {
					if (current.cancelled) return;
					await new Promise<void>((resolve) => {
						const timer = setTimeout(resolve, 1000);
						current.wake = () => {
							clearTimeout(timer);
							resolve();
						};
					});
					current.wake = undefined;
				},
			});
			if (!captured || current.cancelled) break;
			if (!lastJpeg)
				throw new Error(
					"No JPEG was saved for this shot. Set the camera to RAW+JPEG or JPEG.",
				);
			files.push(lastJpeg);
		}
		if (current.cancelled) {
			update({ message: "Sequence cancelled" });
			return state;
		}
		update({ message: "Creating final image..." });
		const images = files.map((file) =>
			nativeImage
				.createFromPath(file)
				.resize({ width: 2400, quality: "good" })
				.toJPEG(92),
		);
		const data = await composeInRenderer({
			layoutId: layout.id,
			filterId: filter.id,
			images,
		});
		pendingFinal = data;
		update({
			finalPreview: `data:image/jpeg;base64,${data.toString("base64")}`,
			message: "Final image ready. Choose Save or Retake.",
		});
		return state;
	} catch (error) {
		update({ message: error instanceof Error ? error.message : String(error) });
		throw error;
	} finally {
		sequence = undefined;
		update({ countdown: 0, shot: 0, shots: 0 });
	}
}

function update(patch: Partial<typeof state>) {
	state = { ...state, ...patch };
	for (const target of [window, guestWindow])
		if (target && !target.isDestroyed())
			target.webContents.send("camera:state", state);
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

class CameraServiceError extends Error {
	constructor(message: string, readonly hresult?: string) {
		super(message);
	}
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
		throw new CameraServiceError(
			`${result.error || "Camera request failed"}${result.hresult ? ` (${result.hresult})` : ""}`,
			typeof result.hresult === "string"
				? result.hresult.toUpperCase().replace("0X", "0x")
				: undefined,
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
				? await createCaptureNamer(
						state.directory || captureDir(),
						new Date(),
					)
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
		if (endpoint === "/connect") {
			let settings: CameraSettings | null = null;
			try {
				settings = parseCameraSettings(await request("/properties"));
			} catch {
				settings = null;
			}
			update({ connected: true, settings, message: "Camera connected" });
		}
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
				if (jpeg) lastJpeg = file;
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
		let message = error instanceof Error ? error.message : String(error);
		if (
			endpoint === "/capture" &&
			error instanceof CameraServiceError &&
			error.hresult === "0x800700AA"
		)
			message += " The camera may have a pending image; use Download pending image before retrying.";
		if (shutterRequestStarted && state.connected) {
			const warning = `${message} Focus release is unconfirmed; use Release focus.`;
			update({ focus: "unknown", message: warning });
			throw error instanceof CameraServiceError
				? new CameraServiceError(warning, error.hresult)
				: new Error(warning);
		}
		update({ message });
		throw error;
	} finally {
		busy = false;
	}
}

async function saveFinal() {
	if (savingFinal) throw new Error("The final image is already being saved.");
	if (!pendingFinal) throw new Error("No final image is waiting to be saved.");
	savingFinal = true;
	try {
		const data = pendingFinal;
		const finalDir = path.join(state.directory || captureDir(), "final");
		await fs.mkdir(finalDir, { recursive: true });
		const name = `final_${timestampName(new Date())}.jpg`;
		await fs.writeFile(path.join(finalDir, name), data);
		drive?.setCurrent(path.join(finalDir, name));
		pendingFinal = undefined;
		const relativeName = path.join("final", name);
		update({
			finalPreview: "",
			lastFile: relativeName,
			preview: `data:image/jpeg;base64,${data.toString("base64")}`,
			message: `Final image saved: ${relativeName}`,
		});
		return state;
	} finally {
		savingFinal = false;
	}
}

async function retakeFinal() {
	if (savingFinal || printing)
		throw new Error("A photo is being saved or printed.");
	pendingFinal = undefined;
	update({ finalPreview: "", message: "Retaking photo..." });
	return runSequence();
}

async function startSession(name: unknown) {
	if (busy || sequence || pendingFinal)
		throw new Error("A camera operation is already in progress.");
	if (typeof name !== "string") throw new Error("Enter a session name.");
	const directory = await createSessionDirectory(
		captureDir(),
		name,
		new Date(),
	);
	drive?.setCurrent("");
	update({
		sessionName: name.trim(),
		directory,
		lastFile: "",
		preview: "",
		message: `Session started: ${path.basename(directory)}`,
	});
}

function endSession() {
	if (busy || sequence || pendingFinal)
		throw new Error("A camera operation is already in progress.");
	drive?.setCurrent("");
	update({
		sessionName: "",
		directory: "",
		lastFile: "",
		preview: "",
		message: "Session ended",
	});
}

async function setCameraProperty(code: unknown, valueHex: unknown) {
	if (busy || sequence)
		throw new Error("A camera operation is already in progress.");
	if (state.service !== "ready" || !state.connected || !state.settings)
		throw new Error("Camera settings are unavailable.");
	const validated = validatePropertyWrite(state.settings, code, valueHex);
	const endpoint = `/properties/${validated.code}/${validated.valueHex}`;
	busy = true;
	try {
		await request(endpoint, "POST", 60000);
		update({ message: `${validated.label} updated` });
	} catch (error) {
		const timedOut =
			error instanceof Error &&
			(error.name === "TimeoutError" || error.name === "AbortError");
		const failure = timedOut
			? new Error(
					`${validated.label} could not be set; the camera did not respond or rejected it in the current mode.`,
				)
			: error;
		update({
			message: failure instanceof Error ? failure.message : String(failure),
		});
		throw failure;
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

function loadRenderer(target: BrowserWindow, hash?: string) {
	if (MAIN_WINDOW_VITE_DEV_SERVER_URL)
		void target.loadURL(
			MAIN_WINDOW_VITE_DEV_SERVER_URL + (hash ? `#${hash}` : ""),
		);
	else
		void target.loadFile(
			path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`),
			hash ? { hash } : undefined,
		);
}

function notifyGuest() {
	if (window && !window.isDestroyed())
		window.webContents.send("guest:state", !!guestWindow);
}

function toggleGuestWindow(sameMonitor = false, simulation = false) {
	if (guestWindow && !guestWindow.isDestroyed()) {
		guestWindow.close();
		return false;
	}
	const displays = screen.getAllDisplays();
	const mainDisplay = window
		? screen.getDisplayMatching(window.getBounds())
		: screen.getPrimaryDisplay();
	const target = sameMonitor
		? mainDisplay
		: displays.find((d) => d.id !== mainDisplay.id);
	const options: BrowserWindowConstructorOptions = {
		backgroundColor: "#000000",
		autoHideMenuBar: true,
		webPreferences: {
			preload: path.join(__dirname, "preload.cjs"),
			contextIsolation: true,
			nodeIntegration: false,
		},
	};
	if (target) {
		Object.assign(options, {
			...target.bounds,
			frame: false,
			fullscreen: true,
		});
	} else Object.assign(options, { width: 1280, height: 720 });
	guestWindow = new BrowserWindow(options);
	paymentSimulation = simulation
		? createPaymentSimulation(() => state, startSession)
		: undefined;
	guestWindow.setMenuBarVisibility(false);
	guestWindow.on("closed", () => {
		guestWindow = undefined;
		paymentSimulation = undefined;
		notifyGuest();
	});
	loadRenderer(guestWindow, simulation ? "payment-simulation" : "guest");
	return true;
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
	loadRenderer(window);
}

if (started) app.quit();
else {
	app.whenReady().then(() => {
		ipcMain.handle("drive:state", () => driveState());
		ipcMain.handle("drive:connect", async () => {
			if (!drive || !window) throw new Error(driveError || "Drive sync is not available.");
			const selected = await dialog.showOpenDialog(window, {
				title: "Select Google OAuth Desktop app credentials",
				properties: ["openFile"],
				filters: [{ name: "Google OAuth credentials", extensions: ["json"] }],
			});
			if (selected.canceled) return;
			await drive.connect(selected.filePaths[0]);
		});
		ipcMain.handle("drive:retry", () => {
			if (!drive) throw new Error(driveError || "Drive sync is not available.");
			drive.kick();
		});
		ipcMain.handle("drive:photo", (_event, filePath: unknown) => {
			if (typeof filePath !== "string" || !isImageFile(filePath) || !isPathInsideDir(captureDir(), filePath))
				throw new Error("Invalid photo path.");
			return drive?.photo(filePath) ?? { status: "unavailable" };
		});
		ipcMain.handle("camera:state", () => ({
			...state,
			directory: state.directory || captureDir(),
		}));
		ipcMain.handle("session:start", (_event, name: unknown) =>
			startSession(name),
		);
		ipcMain.handle("session:end", () => endSession());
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
			return action === "capture"
				? runSequence()
				: command(
						action === "focus-release" ? "/focus/release" : `/${action}`,
					);
		});
		ipcMain.handle("camera:timer", (_event, seconds: unknown) => {
			if (![0, 3, 5, 10].includes(seconds as number))
				throw new Error("Unsupported timer value.");
			if (sequence) throw new Error("A photo sequence is in progress.");
			update({ timerSeconds: seconds as number });
		});
		ipcMain.handle("camera:layout", (_event, id: unknown, count: unknown) => {
			if (sequence) throw new Error("A photo sequence is in progress.");
			if (typeof id === "string" && id.startsWith("custom:")) {
				if (!Number.isInteger(count) || (count as number) < 1 || (count as number) > 12)
					throw new Error("Template needs between 1 and 12 photo slots.");
				customCount = count as number;
			} else if (!findLayout(id as string)) throw new Error("Unknown layout.");
			update({ layoutId: id as string });
		});
		ipcMain.handle("camera:filter", (_event, id: unknown) => {
			if (!findFilter(id as string)) throw new Error("Unknown filter.");
			update({ filterId: id as string });
		});
		ipcMain.handle(
			"compose:result",
			(_event, id: number, data?: Uint8Array, error?: string) => {
				const request = composeRequests.get(id);
				if (!request) return;
				composeRequests.delete(id);
				if (data) request.resolve(Buffer.from(data));
				else request.reject(new Error(error || "Image processing failed."));
			},
		);
		ipcMain.handle("camera:save-final", () => {
			if (printing) throw new Error("A print job is already in progress.");
			return saveFinal();
		});
		ipcMain.handle("camera:save-and-print", () =>
			withPrinter(async (name) => {
				if (!pendingFinal)
					throw new Error("No final image is waiting to be saved.");
				const data = pendingFinal;
				try {
					await saveAndPrint(
						() => saveFinal(),
						() => printImage(data, name),
					);
					update({ message: "Photo saved and print job submitted." });
				} catch (error) {
					if (!pendingFinal)
						update({
							message: error instanceof Error ? error.message : String(error),
						});
					throw error;
				}
			}),
		);
		ipcMain.handle("camera:retake-final", () => retakeFinal());
		ipcMain.handle("printer:refresh", () => refreshPrinters());
		ipcMain.handle("printer:select", (_event, name: unknown) =>
			selectPrinter(name),
		);
		ipcMain.handle("printer:safe-margin", (_event, value: unknown) =>
			setPrintSafeMargin(value),
		);
		ipcMain.handle("printer:preferences", async () => {
			const current = await refreshPrinters();
			await openPrinterPreferences(
				current.printers,
				current.selectedName,
				(file: string, args: string[]) =>
					execFileAsync(file, args, { windowsHide: false }),
			);
		});
		ipcMain.handle("printer:state", () => printerState);
		ipcMain.handle(
			"camera:property",
			(_event, code: unknown, valueHex: unknown) =>
				setCameraProperty(code, valueHex),
		);
		ipcMain.handle("camera:restart", () => startService());
		ipcMain.handle("camera:open-folder", async () => {
			await fs.mkdir(state.directory || captureDir(), { recursive: true });
			return shell.openPath(state.directory || captureDir());
		});
		ipcMain.handle("gallery:list", async () => {
			const files = await listFinalPhotoFiles(captureDir(), state.directory);
			const items = await Promise.all(
				files.map(async (entry) => {
					let thumbnail = "";
					try {
						const img = nativeImage.createFromPath(entry.path);
						if (!img.isEmpty()) {
							const resized =
								img.getSize().width > 480 ? img.resize({ width: 480 }) : img;
							thumbnail = `data:image/jpeg;base64,${resized.toJPEG(82).toString("base64")}`;
						}
					} catch {
						// Fallback below if nativeImage cannot decode the file.
					}
					if (!thumbnail) {
						const ext = path.extname(entry.name).toLowerCase();
						const mime =
							ext === ".png"
								? "image/png"
								: ext === ".webp"
									? "image/webp"
									: "image/jpeg";
						const raw = await fs.readFile(entry.path);
						thumbnail = `data:${mime};base64,${raw.toString("base64")}`;
					}
					return {
						path: entry.path,
						name: entry.name,
						session: entry.session,
						createdAt: entry.mtimeMs,
						thumbnail,
					};
				}),
			);
			return items;
		});
		ipcMain.handle("gallery:read", async (_event, filePath: unknown) => {
			if (
				typeof filePath !== "string" ||
				!isImageFile(filePath) ||
				!isPathInsideDir(captureDir(), filePath)
			) {
				throw new Error("Invalid photo path.");
			}
			const ext = path.extname(filePath).toLowerCase();
			const mime =
				ext === ".png"
					? "image/png"
					: ext === ".webp"
						? "image/webp"
						: "image/jpeg";
			const data = await fs.readFile(filePath);
			return `data:${mime};base64,${data.toString("base64")}`;
		});
		ipcMain.handle("gallery:show-in-folder", (_event, filePath: unknown) => {
			if (
				typeof filePath !== "string" ||
				!isPathInsideDir(captureDir(), filePath)
			) {
				throw new Error("Invalid photo path.");
			}
			shell.showItemInFolder(filePath);
		});
		ipcMain.handle("gallery:print", (_event, filePath: unknown) =>
			withPrinter(async (name) => {
				if (
					typeof filePath !== "string" ||
					!isImageFile(filePath) ||
					!isPathInsideDir(captureDir(), filePath)
				)
					throw new Error("Invalid photo path.");
				await printImage(await fs.readFile(filePath), name);
				update({ message: "Print job submitted." });
			}),
		);
		ipcMain.handle("guest:toggle", (_event, sameMonitor: unknown) =>
			toggleGuestWindow(sameMonitor === true),
		);
		ipcMain.handle("guest:is-open", () => !!guestWindow);
		ipcMain.handle(
			"guest:open-payment-simulation",
			(event, sameMonitor: unknown) => {
				if (
					!window ||
					window.isDestroyed() ||
					event.sender !== window.webContents
				)
					throw new Error("Open the simulation from the admin window.");
				if (guestWindow && !guestWindow.isDestroyed())
					throw new Error(
						"Close the guest display before starting the simulation.",
					);
				return toggleGuestWindow(sameMonitor === true, true);
			},
		);
		ipcMain.handle("payment-simulation:state", (event) => {
			if (
				!guestWindow ||
				guestWindow.isDestroyed() ||
				event.sender !== guestWindow.webContents ||
				!paymentSimulation
			)
				throw new Error("The payment simulation is not open.");
			return paymentSimulation.paid;
		});
		ipcMain.handle("payment-simulation:pay", async (event) => {
			if (
				!guestWindow ||
				guestWindow.isDestroyed() ||
				event.sender !== guestWindow.webContents ||
				!paymentSimulation
			)
				throw new Error("The payment simulation is not open.");
			await paymentSimulation.pay();
		});
		ipcMain.handle("guest:return-to-admin", (event) => {
			if (
				!guestWindow ||
				guestWindow.isDestroyed() ||
				event.sender !== guestWindow.webContents
			)
				throw new Error("The guest display is not open.");
			if (!window || window.isDestroyed())
				throw new Error("The admin window is not available.");
			guestWindow.close();
			if (window.isMinimized()) window.restore();
			window.show();
			window.focus();
		});
		createWindow();
		const driveDataDir = app.getPath("userData");
		drive = new DriveSync(captureDir(), driveDataDir, new DriveAuth(path.join(driveDataDir, "drive-credentials")), notifyDrive);
		void drive.initialize().then(notifyDrive).catch((error: unknown) => {
			driveError = error instanceof Error ? error.message : String(error);
			drive = undefined;
			notifyDrive();
		});
		window?.on("closed", () => guestWindow?.close());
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
		drive?.stop();
		void shutdown().finally(() => app.quit());
	});
}
