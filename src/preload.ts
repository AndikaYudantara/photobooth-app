// oxlint-disable eslint-plugin-unicorn/no-empty-file
import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("camera", {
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
	setSetting: (kind: "iso" | "shutter", value: number | "faster" | "slower") =>
		ipcRenderer.invoke("camera:setting", kind, value),
	restart: () => ipcRenderer.invoke("camera:restart"),
	openFolder: () => ipcRenderer.invoke("camera:open-folder"),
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
	retakeFinal: () => ipcRenderer.invoke("camera:retake-final"),
	endSession: () => ipcRenderer.invoke("session:end"),
	toggleGuest: (sameMonitor: boolean) =>
		ipcRenderer.invoke("guest:toggle", sameMonitor),
	isGuestOpen: () => ipcRenderer.invoke("guest:is-open"),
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
