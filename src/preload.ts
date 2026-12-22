// oxlint-disable eslint-plugin-unicorn/no-empty-file
import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("camera", {
	getKioskSettings: () => ipcRenderer.invoke("kiosk:settings"),
	saveKioskSettings: (settings: Pick<KioskSettings, "packages" | "paymentMode">) =>
		ipcRenderer.invoke("kiosk:save-settings", settings),
	setKioskPin: (pin: string) => ipcRenderer.invoke("kiosk:set-pin", pin),
	startKiosk: () => ipcRenderer.invoke("kiosk:start"),
	resolveKioskPayment: () => ipcRenderer.invoke("kiosk:resolve-payment"),
	getKioskState: () => ipcRenderer.invoke("kiosk:state"),
	selectKioskPackage: (id: string) => ipcRenderer.invoke("kiosk:select", id),
	cancelKioskSimulation: () => ipcRenderer.invoke("kiosk:cancel-simulation"),
	checkKioskPayment: (regenerate = false) => ipcRenderer.invoke("kiosk:check-payment", regenerate),
	simulateKioskPayment: () => ipcRenderer.invoke("kiosk:simulate-payment"),
	startKioskDelivery: () => ipcRenderer.invoke("kiosk:delivery"),
	finishKioskSession: () => ipcRenderer.invoke("kiosk:finish"),
	unlockKiosk: (pin: string) => ipcRenderer.invoke("kiosk:unlock", pin),
	onKioskState: (callback: (state: KioskState) => void) => {
		const listener = (_event: Electron.IpcRendererEvent, state: KioskState) => callback(state);
		ipcRenderer.on("kiosk:state", listener);
		return () => ipcRenderer.removeListener("kiosk:state", listener);
	},
	getState: () => ipcRenderer.invoke("camera:state"),
	command: (
		action:
			| "connect"
			| "disconnect"
			| "capture"
			| "download"
			| "focus"
			| "focus-release",
	) => ipcRenderer.invoke("camera:command", action),
	setProperty: (code: string, valueHex: string) =>
		ipcRenderer.invoke("camera:property", code, valueHex),
	restart: () => ipcRenderer.invoke("camera:restart"),
	openFolder: () => ipcRenderer.invoke("camera:open-folder"),
	listGallery: () => ipcRenderer.invoke("gallery:list"),
	readGalleryPhoto: (filePath: string) =>
		ipcRenderer.invoke("gallery:read", filePath),
	showInFolder: (filePath: string) =>
		ipcRenderer.invoke("gallery:show-in-folder", filePath),
	startSession: (name: string) => ipcRenderer.invoke("session:start", name),
	setTimer: (seconds: number) => ipcRenderer.invoke("camera:timer", seconds),
	setLayout: (id: string, count?: number) =>
		ipcRenderer.invoke("camera:layout", id, count),
	setFilter: (id: string) => ipcRenderer.invoke("camera:filter", id),
	onCompose: (
		callback: (
			id: number,
			payload: { layoutId: string; filterId: string; images: Uint8Array[] },
		) => void,
	) => {
		const listener = (
			_event: Electron.IpcRendererEvent,
			id: number,
			payload: { layoutId: string; filterId: string; images: Uint8Array[] },
		) => callback(id, payload);
		ipcRenderer.on("compose:request", listener);
		return () => ipcRenderer.removeListener("compose:request", listener);
	},
	finishCompose: (id: number, data?: Uint8Array, error?: string) =>
		ipcRenderer.invoke("compose:result", id, data, error),
	saveFinal: () => ipcRenderer.invoke("camera:save-final"),
	saveAndPrint: () => ipcRenderer.invoke("camera:save-and-print"),
	retakeFinal: () => ipcRenderer.invoke("camera:retake-final"),
	getPrinters: () => ipcRenderer.invoke("printer:state"),
	refreshPrinters: () => ipcRenderer.invoke("printer:refresh"),
	selectPrinter: (name: string) => ipcRenderer.invoke("printer:select", name),
	setPrintSafeMargin: (value: number) =>
		ipcRenderer.invoke("printer:safe-margin", value),
	openPrinterPreferences: () => ipcRenderer.invoke("printer:preferences"),
	printGalleryPhoto: (filePath: string) =>
		ipcRenderer.invoke("gallery:print", filePath),
	getDriveState: () => ipcRenderer.invoke("drive:state"),
	connectDrive: () => ipcRenderer.invoke("drive:connect"),
	retryDrive: () => ipcRenderer.invoke("drive:retry"),
	getDrivePhoto: (filePath: string) =>
		ipcRenderer.invoke("drive:photo", filePath),
	onDrive: (callback: (state: DriveState) => void) => {
		const listener = (_event: Electron.IpcRendererEvent, state: DriveState) =>
			callback(state);
		ipcRenderer.on("drive:state", listener);
		return () => ipcRenderer.removeListener("drive:state", listener);
	},
	onPrinters: (callback: (state: PrinterState) => void) => {
		const listener = (_event: Electron.IpcRendererEvent, state: PrinterState) =>
			callback(state);
		ipcRenderer.on("printer:state", listener);
		return () => ipcRenderer.removeListener("printer:state", listener);
	},
	endSession: () => ipcRenderer.invoke("session:end"),
	toggleGuest: (sameMonitor: boolean) =>
		ipcRenderer.invoke("guest:toggle", sameMonitor),
	isGuestOpen: () => ipcRenderer.invoke("guest:is-open"),
	openPaymentSimulation: (sameMonitor: boolean) =>
		ipcRenderer.invoke("guest:open-payment-simulation", sameMonitor),
	openPayment: (sameMonitor: boolean, amount: number) =>
		ipcRenderer.invoke("guest:open-payment", sameMonitor, amount),
	checkPayment: (regenerate = false) => ipcRenderer.invoke("payment:check", regenerate),
	archivePayment: () => ipcRenderer.invoke("payment:archive"),
	isSimulatedPaymentComplete: () =>
		ipcRenderer.invoke("payment-simulation:state"),
	simulatePayment: () => ipcRenderer.invoke("payment-simulation:pay"),
	returnToAdmin: () => ipcRenderer.invoke("guest:return-to-admin"),
	onGuest: (callback: (open: boolean) => void) => {
		const listener = (_event: Electron.IpcRendererEvent, open: boolean) =>
			callback(open);
		ipcRenderer.on("guest:state", listener);
		return () => ipcRenderer.removeListener("guest:state", listener);
	},
	onState: (callback: (state: unknown) => void) => {
		const listener = (_event: Electron.IpcRendererEvent, state: unknown) =>
			callback(state);
		ipcRenderer.on("camera:state", listener);
		return () => ipcRenderer.removeListener("camera:state", listener);
	},
});
// See the Electron documentation for details on how to use preload scripts:
// https://www.electronjs.org/docs/latest/tutorial/process-model#preload-scripts
