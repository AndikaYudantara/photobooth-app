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
import { existsSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { randomUUID } from "node:crypto";
import WebSocket from "ws";
import started from "electron-squirrel-startup";
import { downloadPendingImages, pendingImageCount } from "./pending-images.mjs";
import { captureWithRetry } from "./capture-retry.mjs";
import { createCaptureNamer, timestampName } from "./capture-names.mjs";
import { findFilter, findLayout } from "./print-options.mjs";
import { createSessionDirectory } from "./session-folder.mjs";
import { createPaymentSimulation } from "./payment-simulation.mjs";
import { createDoitPayment } from "./doit-payment.mjs";
import { createKioskConfig, validatePackages } from "./kiosk-config.mjs";
import {
	advancePhotoboxSession, beginPhotoboxCapture, finishPhotoboxCapture,
	discardPhotoboxReview, beginPhotoboxSave, finishPhotoboxSave,
	startPhotoboxDelivery, beginPhotoboxPrint, finishPhotoboxPrint,
	createPhotoboxSession,
} from "./photobox-session.mjs";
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
let doitPayment: ReturnType<typeof createDoitPayment>;
let paidGuest = false;
let openingPayment = false;
let startingSession = false;
let kioskConfig: ReturnType<typeof createKioskConfig>;
let kioskPayment: ReturnType<typeof createDoitPayment>;
let kioskRunning = false;
let kioskClosing = false;
let kioskBusy = false;
let kioskTimer: NodeJS.Timeout | undefined;
let kioskPackages: PhotoboothPackage[] = [];
let kioskMode: "simulation" | "qris" = "simulation";
let kioskOrder: { id: string; package: PhotoboothPackage } | null = null;
let kioskStage: KioskState["stage"] = "select";
let kioskSession: ReturnType<typeof createPhotoboxSession> | null = null;
let kioskError = "";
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
	if (busy || sequence || pendingFinal || startingSession)
		throw new Error("A camera operation is already in progress.");
	if (state.sessionName) throw new Error("End the current session first.");
	if (typeof name !== "string") throw new Error("Enter a session name.");
	startingSession = true;
	try {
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
	} finally {
		startingSession = false;
	}
}

function endSession() {
	if (busy || sequence || pendingFinal || startingSession)
		throw new Error("A camera operation is already in progress.");
	drive?.setCurrent("");
	update({
		sessionName: "",
		directory: "",
		lastFile: "",
		preview: "",
		message: "Session ended",
	});
	doitPayment?.end();
	if (paidGuest) guestWindow?.close();
}

const kioskOrderPath = () => path.join(app.getPath("userData"), "kiosk-order.json");

async function readKioskOrder() {
	try {
		const data: unknown = JSON.parse(await fs.readFile(kioskOrderPath(), "utf8"));
		if (!data || typeof data !== "object" || !("id" in data) ||
			typeof data.id !== "string" || !/^[0-9a-f-]{36}$/i.test(data.id) ||
			!("package" in data))
			throw new Error("Invalid saved kiosk checkout. Contact the operator.");
		const packages = validatePackages([data.package]) as PhotoboothPackage[];
		return { id: data.id, package: packages[0] };
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
		throw error;
	}
}

async function writeKioskOrder(order: { id: string; package: PhotoboothPackage }) {
	const file = kioskOrderPath();
	const temporary = `${file}.tmp`;
	await fs.writeFile(temporary, JSON.stringify(order), { mode: 0o600 });
	await fs.rename(temporary, file);
}

function kioskSnapshot(): KioskState {
	return {
		stage: kioskStage,
		packages: kioskPackages,
		paymentMode: kioskMode,
		selected: kioskOrder?.package ?? null,
		session: kioskSession as KioskSession | null,
		error: kioskError,
	};
}

function notifyKiosk() {
	if (kioskRunning && guestWindow && !guestWindow.isDestroyed())
		guestWindow.webContents.send("kiosk:state", kioskSnapshot());
}

function advanceKiosk() {
	if (kioskSession) kioskSession = advancePhotoboxSession(kioskSession, Date.now());
}

function kioskGuest(event: Electron.IpcMainInvokeEvent) {
	return kioskRunning && !!guestWindow && event.sender === guestWindow.webContents;
}

function requireKioskGuest(event: Electron.IpcMainInvokeEvent) {
	if (!kioskGuest(event)) throw new Error("Photobooth mode is not open.");
}

function requireKioskSession() {
	advanceKiosk();
	if (!kioskSession || kioskStage !== "session" || kioskSession.phase === "ended")
		throw new Error("An active paid session is required.");
	return kioskSession;
}

async function beginKioskSession(name: string, orderId: string | null) {
	if (!kioskRunning || !kioskOrder || kioskStage !== "payment" ||
		(kioskMode === "qris" && kioskOrder.id !== orderId))
		throw new Error("The selected checkout is no longer available.");
	createPhotoboxSession(kioskOrder.package, Date.now());
	await startSession(name);
	kioskSession = createPhotoboxSession(kioskOrder.package, Date.now());
	kioskStage = "session";
	kioskError = "";
	notifyKiosk();
}

async function finishKioskSession() {
	if (!kioskSession || kioskStage !== "session")
		throw new Error("No photobooth session is active.");
	if (busy || sequence || printing || savingFinal || startingSession || kioskBusy)
		throw new Error("Wait for the current camera or printing operation to finish.");
	kioskBusy = true;
	try {
		pendingFinal = undefined;
		update({ finalPreview: "" });
		if (state.sessionName) endSession();
		kioskPayment.end();
		if (kioskMode === "qris") await fs.unlink(kioskOrderPath());
		kioskOrder = null;
		kioskSession = null;
		kioskStage = "select";
		kioskError = "";
		notifyKiosk();
	} finally {
		kioskBusy = false;
	}
}

function startKioskTimer() {
	if (kioskTimer) clearInterval(kioskTimer);
	kioskTimer = setInterval(() => {
		if (!kioskRunning || !kioskSession) return;
		advanceKiosk();
		notifyKiosk();
		if (kioskSession.phase === "ended" && !kioskBusy && !busy && !sequence && !printing && !savingFinal) {
			void finishKioskSession().catch((error: unknown) => {
				kioskError = error instanceof Error ? error.message : String(error);
				notifyKiosk();
			});
		}
	}, 1000);
}

async function kioskCapture(action: () => Promise<CameraState>) {
	if (sequence) return action();
	kioskSession = beginPhotoboxCapture(requireKioskSession(), Date.now());
	notifyKiosk();
	try {
		return await action();
	} finally {
		if (kioskSession)
			kioskSession = finishPhotoboxCapture(kioskSession, Date.now(), !!pendingFinal);
		notifyKiosk();
	}
}

async function kioskSave() {
	kioskSession = beginPhotoboxSave(requireKioskSession(), Date.now());
	notifyKiosk();
	let saved = false;
	try {
		const result = await saveFinal();
		saved = true;
		return result;
	} finally {
		if (kioskSession) kioskSession = finishPhotoboxSave(kioskSession, Date.now(), saved);
		notifyKiosk();
	}
}

async function kioskPrint(action: () => Promise<void>) {
	kioskSession = beginPhotoboxPrint(requireKioskSession(), Date.now());
	notifyKiosk();
	let submitted = false;
	try {
		await action();
		submitted = true;
	} finally {
		if (kioskSession) kioskSession = finishPhotoboxPrint(kioskSession, Date.now(), submitted);
		notifyKiosk();
	}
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

function toggleGuestWindow(sameMonitor = false, simulation = false, payment = false) {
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
	paidGuest = payment;
	paymentSimulation = simulation
		? createPaymentSimulation(() => state, startSession)
		: undefined;
	guestWindow.setMenuBarVisibility(false);
	guestWindow.on("closed", () => {
		guestWindow = undefined;
		paymentSimulation = undefined;
		paidGuest = false;
		notifyGuest();
	});
	loadRenderer(guestWindow, payment ? "payment" : simulation ? "payment-simulation" : "guest");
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
			backgroundThrottling: false,
		},
	});
	window.setMenuBarVisibility(false);
	loadRenderer(window);
}

if (started) app.quit();
else {
	app.whenReady().then(() => {
		const envFile = app.isPackaged
			? path.join(app.getPath("userData"), ".env")
			: path.join(app.getAppPath(), ".env");
		if (existsSync(envFile)) process.loadEnvFile(envFile);
		doitPayment = createDoitPayment({
			file: path.join(app.getPath("userData"), "doit-payment.json"),
			apiKey: () => process.env.DOIT_API_KEY,
			getState: () => state,
			startSession,
			canStart: () => paidGuest && !!guestWindow && !guestWindow.isDestroyed(),
		});
		kioskConfig = createKioskConfig(path.join(app.getPath("userData"), "kiosk-settings.json"));
		kioskPayment = createDoitPayment({
			file: path.join(app.getPath("userData"), "kiosk-payment.json"),
			apiKey: () => process.env.DOIT_API_KEY,
			getState: () => state,
			startSession: beginKioskSession,
			canStart: () => kioskRunning && !!guestWindow && !guestWindow.isDestroyed(),
		});
		const requireAdmin = (event: Electron.IpcMainInvokeEvent) => {
			if (!window || window.isDestroyed() || event.sender !== window.webContents)
				throw new Error("This action is only available to the operator.");
		};
		const requirePaidGuest = (event: Electron.IpcMainInvokeEvent) => {
			if (paidGuest && event.sender === guestWindow?.webContents && !doitPayment.active)
				throw new Error("Payment is required before using the photobooth.");
		};
		ipcMain.handle("kiosk:settings", async (event) => {
			requireAdmin(event);
			const settings = await kioskConfig.get();
			const key = process.env.DOIT_API_KEY?.trim() ?? "";
			return { ...settings, keyEnvironment: key.startsWith("pb_test_") ? "test" : key.startsWith("pb_live_") ? "live" : "missing" };
		});
		ipcMain.handle("kiosk:save-settings", async (event, settings: unknown) => {
			requireAdmin(event);
			if (kioskRunning) throw new Error("Stop photobooth mode before changing settings.");
			await kioskConfig.save(settings);
		});
		ipcMain.handle("kiosk:set-pin", async (event, pin: unknown) => {
			requireAdmin(event);
			if (kioskRunning) throw new Error("Stop photobooth mode before changing the PIN.");
			await kioskConfig.setPin(pin);
		});
		ipcMain.handle("kiosk:resolve-payment", async (event) => {
			requireAdmin(event);
			if (kioskRunning) throw new Error("Stop photobooth mode first.");
			const order = await readKioskOrder();
			if (!order) throw new Error("There is no saved kiosk checkout.");
			const record = await kioskPayment.current();
			if (record && !record.consumed) {
				if (record.orderId !== order.id) throw new Error("Another payment is outstanding. Check the Doit portal.");
				await kioskPayment.archive();
			}
			await fs.unlink(kioskOrderPath());
		});
		ipcMain.handle("kiosk:start", async (event) => {
			requireAdmin(event);
			if (kioskBusy || openingPayment) throw new Error("Photobooth mode is already starting.");
			if (guestWindow && !guestWindow.isDestroyed()) throw new Error("Close the guest display first.");
			if (state.sessionName || busy || sequence || pendingFinal || printing || savingFinal || startingSession)
				throw new Error("End the current session and finish camera operations first.");
			kioskBusy = true;
			try {
				const settings = await kioskConfig.get();
				if (!settings.pinConfigured) throw new Error("Set an admin PIN first.");
				if (!settings.packages.length) throw new Error("Add at least one package first.");
				const pending = await readKioskOrder();
				if (pending && settings.paymentMode !== "qris")
					throw new Error("A real QRIS checkout is outstanding. Select QRIS mode or resolve it first.");
				if (settings.paymentMode === "qris") {
					if (state.service !== "ready" || !state.connected)
						throw new Error("Connect the Sony camera before starting real QRIS mode.");
					if (!/^pb_(test|live)_/.test(process.env.DOIT_API_KEY?.trim() ?? ""))
						throw new Error("Configure DOIT_API_KEY before starting real QRIS mode.");
				}
				if (settings.packages.some((item: PhotoboothPackage) => item.printLimit > 0) || (pending?.package.printLimit ?? 0) > 0) {
					const current = await refreshPrinters();
					const printer = current.printers.find((item) => item.name === current.selectedName);
					if (!printer || printer.status === "offline")
						throw new Error("Select an available printer before starting packages with prints.");
				}
				if (!window || window.isDestroyed()) throw new Error("The admin window is not available.");
				const bounds = screen.getDisplayMatching(window.getBounds()).bounds;
				kioskPackages = settings.packages;
				kioskMode = settings.paymentMode;
				kioskOrder = pending;
				kioskStage = pending ? "payment" : "select";
				kioskSession = null;
				kioskError = "";
				kioskClosing = false;
				guestWindow = new BrowserWindow({
					...bounds, kiosk: true, fullscreen: true, frame: false,
					backgroundColor: "#000000", autoHideMenuBar: true,
					webPreferences: {
						preload: path.join(__dirname, "preload.cjs"),
						contextIsolation: true, nodeIntegration: false, devTools: false,
					},
				});
				kioskRunning = true;
				guestWindow.on("close", (closeEvent) => { if (!kioskClosing) closeEvent.preventDefault(); });
				guestWindow.on("closed", () => {
					guestWindow = undefined;
					kioskRunning = false;
					if (kioskTimer) clearInterval(kioskTimer);
					notifyGuest();
				});
				window.hide();
				loadRenderer(guestWindow, "kiosk");
				startKioskTimer();
				notifyGuest();
			} finally {
				kioskBusy = false;
			}
		});
		ipcMain.handle("kiosk:state", (event) => {
			requireKioskGuest(event);
			advanceKiosk();
			return kioskSnapshot();
		});
		ipcMain.handle("kiosk:select", async (event, id: unknown) => {
			requireKioskGuest(event);
			if (kioskBusy || kioskStage !== "select") throw new Error("Finish the current checkout first.");
			const selected = kioskPackages.find((item) => item.id === id);
			if (!selected) throw new Error("Choose an available package.");
			kioskBusy = true;
			try {
				const order = { id: randomUUID(), package: selected };
				if (kioskMode === "qris") await writeKioskOrder(order);
				kioskOrder = order;
				kioskStage = "payment";
				kioskError = "";
				notifyKiosk();
			} finally {
				kioskBusy = false;
			}
		});
		ipcMain.handle("kiosk:check-payment", async (event, regenerate: unknown) => {
			requireKioskGuest(event);
			if (kioskMode !== "qris" || kioskStage !== "payment" || !kioskOrder)
				throw new Error("QRIS checkout is not active.");
			if (kioskBusy) throw new Error("Payment is already being checked. Please retry.");
			kioskBusy = true;
			try {
				const current = await kioskPayment.current();
				if (!current || current.orderId !== kioskOrder.id)
					await kioskPayment.prepare(kioskOrder.package.price, kioskOrder.id);
				return await kioskPayment.check(regenerate === true);
			} finally {
				kioskBusy = false;
			}
		});
		ipcMain.handle("kiosk:cancel-simulation", (event) => {
			requireKioskGuest(event);
			if (kioskMode !== "simulation" || kioskStage !== "payment" || kioskBusy)
				throw new Error("The simulation cannot be cancelled now.");
			kioskOrder = null;
			kioskStage = "select";
			notifyKiosk();
		});
		ipcMain.handle("kiosk:simulate-payment", async (event) => {
			requireKioskGuest(event);
			if (kioskMode !== "simulation" || kioskStage !== "payment" || !kioskOrder)
				throw new Error("Payment simulation is not active.");
			if (kioskBusy) throw new Error("Payment is already being processed.");
			kioskBusy = true;
			try {
				await beginKioskSession(`Photobox simulation ${kioskOrder.id}`, null);
			} finally {
				kioskBusy = false;
			}
		});
		ipcMain.handle("kiosk:delivery", (event) => {
			requireKioskGuest(event);
			kioskSession = startPhotoboxDelivery(requireKioskSession(), Date.now());
			notifyKiosk();
		});
		ipcMain.handle("kiosk:finish", async (event) => {
			requireKioskGuest(event);
			await finishKioskSession();
		});
		ipcMain.handle("kiosk:unlock", async (event, pin: unknown) => {
			requireKioskGuest(event);
			await kioskConfig.verifyPin(pin);
			if (kioskSession) await finishKioskSession();
			if (kioskBusy || busy || sequence || printing || savingFinal || startingSession)
				throw new Error("Wait for the current operation to finish.");
			if (!window || window.isDestroyed() || !guestWindow)
				throw new Error("The admin window is not available.");
			kioskClosing = true;
			guestWindow.close();
			window.show();
			window.focus();
		});
		ipcMain.handle("drive:state", () => driveState());
		ipcMain.handle("drive:connect", async (event) => {
			requireAdmin(event);
			if (!drive || !window) throw new Error(driveError || "Drive sync is not available.");
			const selected = await dialog.showOpenDialog(window, {
				title: "Select Google OAuth Desktop app credentials",
				properties: ["openFile"],
				filters: [{ name: "Google OAuth credentials", extensions: ["json"] }],
			});
			if (selected.canceled) return;
			await drive.connect(selected.filePaths[0]);
		});
		ipcMain.handle("drive:retry", (event) => {
			requireAdmin(event);
			if (!drive) throw new Error(driveError || "Drive sync is not available.");
			drive.kick();
		});
		ipcMain.handle("drive:photo", (event, filePath: unknown) => {
			if (typeof filePath !== "string" || !isImageFile(filePath) || !isPathInsideDir(captureDir(), filePath))
				throw new Error("Invalid photo path.");
			if (kioskGuest(event)) {
				if (requireKioskSession().phase !== "delivery" ||
					!isPathInsideDir(path.join(state.directory, "final"), filePath))
					throw new Error("This photo is not part of the current session.");
			}
			return drive?.photo(filePath) ?? { status: "unavailable" };
		});
		ipcMain.handle("camera:state", () => ({
			...state,
			directory: state.directory || captureDir(),
		}));
		ipcMain.handle("session:start", (event, name: unknown) => {
			requireAdmin(event);
			return startSession(name);
		});
		ipcMain.handle("session:end", (event) => {
			requireAdmin(event);
			return endSession();
		});
		ipcMain.handle("camera:command", (event, action: string) => {
			requirePaidGuest(event);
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
			if (kioskGuest(event)) {
				if (!["capture", "focus", "focus-release"].includes(action))
					throw new Error("This camera operation is unavailable in photobooth mode.");
				if (requireKioskSession().phase !== "capture")
					throw new Error("Capture time has ended.");
				if (action === "capture") return kioskCapture(runSequence);
			}
			return action === "capture"
				? runSequence()
				: command(
						action === "focus-release" ? "/focus/release" : `/${action}`,
					);
		});
		ipcMain.handle("camera:timer", (event, seconds: unknown) => {
			requireAdmin(event);
			if (![0, 3, 5, 10].includes(seconds as number))
				throw new Error("Unsupported timer value.");
			if (sequence) throw new Error("A photo sequence is in progress.");
			update({ timerSeconds: seconds as number });
		});
		ipcMain.handle("camera:layout", (event, id: unknown, count: unknown) => {
			if (kioskGuest(event) && requireKioskSession().phase !== "capture")
				throw new Error("Capture time has ended.");
			if (sequence) throw new Error("A photo sequence is in progress.");
			if (typeof id === "string" && id.startsWith("custom:")) {
				if (!Number.isInteger(count) || (count as number) < 1 || (count as number) > 12)
					throw new Error("Template needs between 1 and 12 photo slots.");
				customCount = count as number;
			} else if (!findLayout(id as string)) throw new Error("Unknown layout.");
			update({ layoutId: id as string });
		});
		ipcMain.handle("camera:filter", (event, id: unknown) => {
			if (kioskGuest(event) && requireKioskSession().phase !== "capture")
				throw new Error("Capture time has ended.");
			if (!findFilter(id as string)) throw new Error("Unknown filter.");
			update({ filterId: id as string });
		});
		ipcMain.handle(
			"compose:result",
			(event, id: number, data?: Uint8Array, error?: string) => {
				requireAdmin(event);
				const request = composeRequests.get(id);
				if (!request) return;
				composeRequests.delete(id);
				if (data) request.resolve(Buffer.from(data));
				else request.reject(new Error(error || "Image processing failed."));
			},
		);
		ipcMain.handle("camera:save-final", (event) => {
			if (printing) throw new Error("A print job is already in progress.");
			if (kioskGuest(event)) return kioskSave();
			return saveFinal();
		});
		ipcMain.handle("camera:save-and-print", (event) => {
			if (kioskGuest(event)) throw new Error("Print photos during the delivery phase.");
			return withPrinter(async (name) => {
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
			});
		});
		ipcMain.handle("camera:retake-final", (event) => {
			requirePaidGuest(event);
			if (kioskGuest(event)) {
				kioskSession = discardPhotoboxReview(requireKioskSession(), Date.now());
				return kioskCapture(retakeFinal);
			}
			return retakeFinal();
		});
		ipcMain.handle("printer:refresh", (event) => { requireAdmin(event); return refreshPrinters(); });
		ipcMain.handle("printer:select", (event, name: unknown) => {
			requireAdmin(event); return selectPrinter(name);
		});
		ipcMain.handle("printer:safe-margin", (event, value: unknown) => {
			requireAdmin(event); return setPrintSafeMargin(value);
		});
		ipcMain.handle("printer:preferences", async (event) => {
			requireAdmin(event);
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
			(event, code: unknown, valueHex: unknown) => {
				requireAdmin(event);
				return setCameraProperty(code, valueHex);
			},
		);
		ipcMain.handle("camera:restart", (event) => { requireAdmin(event); return startService(); });
		ipcMain.handle("camera:open-folder", async (event) => {
			requireAdmin(event);
			await fs.mkdir(state.directory || captureDir(), { recursive: true });
			return shell.openPath(state.directory || captureDir());
		});
		ipcMain.handle("gallery:list", async (event) => {
			if (kioskGuest(event) && requireKioskSession().phase !== "delivery")
				throw new Error("The gallery is available during delivery.");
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
		ipcMain.handle("gallery:read", async (event, filePath: unknown) => {
			if (
				typeof filePath !== "string" ||
				!isImageFile(filePath) ||
				!isPathInsideDir(captureDir(), filePath)
			) {
				throw new Error("Invalid photo path.");
			}
			if (kioskGuest(event) && (requireKioskSession().phase !== "delivery" ||
				!isPathInsideDir(path.join(state.directory, "final"), filePath)))
				throw new Error("This photo is not part of the current session.");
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
		ipcMain.handle("gallery:show-in-folder", (event, filePath: unknown) => {
			requireAdmin(event);
			if (
				typeof filePath !== "string" ||
				!isPathInsideDir(captureDir(), filePath)
			) {
				throw new Error("Invalid photo path.");
			}
			shell.showItemInFolder(filePath);
		});
		ipcMain.handle("gallery:print", (event, filePath: unknown) => {
			const print = () => withPrinter(async (name) => {
				if (
					typeof filePath !== "string" ||
					!isImageFile(filePath) ||
					!isPathInsideDir(captureDir(), filePath)
				)
					throw new Error("Invalid photo path.");
				if (kioskGuest(event) && !isPathInsideDir(path.join(state.directory, "final"), filePath))
					throw new Error("This photo is not part of the current session.");
				await printImage(await fs.readFile(filePath), name);
				update({ message: "Print job submitted." });
			});
			return kioskGuest(event) ? kioskPrint(print) : print();
		});
		ipcMain.handle("guest:toggle", (event, sameMonitor: unknown) => {
			requireAdmin(event);
			if (openingPayment) throw new Error("QRIS checkout is opening.");
			return toggleGuestWindow(sameMonitor === true);
		});
		ipcMain.handle("guest:is-open", () => !!guestWindow);
		ipcMain.handle("guest:open-payment", async (event, sameMonitor: unknown, amount: unknown) => {
			requireAdmin(event);
			if (guestWindow && !guestWindow.isDestroyed())
				throw new Error("Close the guest display before opening checkout.");
			if (typeof amount !== "number") throw new Error("Enter a positive whole-rupiah price.");
			if (openingPayment) throw new Error("QRIS checkout is already opening.");
			openingPayment = true;
			try {
				await doitPayment.prepare(amount);
				return toggleGuestWindow(sameMonitor === true, false, true);
			} finally {
				openingPayment = false;
			}
		});
		ipcMain.handle("payment:archive", (event) => {
			requireAdmin(event);
			if (guestWindow && !guestWindow.isDestroyed())
				throw new Error("Close the guest display first.");
			return doitPayment.archive();
		});
		ipcMain.handle("payment:check", (event, regenerate: unknown) => {
			if (!paidGuest || event.sender !== guestWindow?.webContents)
				throw new Error("QRIS checkout is not open.");
			return doitPayment.check(regenerate === true);
		});
		ipcMain.handle(
			"guest:open-payment-simulation",
			(event, sameMonitor: unknown) => {
				if (openingPayment) throw new Error("QRIS checkout is opening.");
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
			if (kioskRunning)
				throw new Error("Enter the admin PIN to leave photobooth mode.");
			if (paidGuest)
				throw new Error("Close the QRIS display from the operator window.");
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
