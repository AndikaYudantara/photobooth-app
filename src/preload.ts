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
	onState: (callback: (state: unknown) => void) => {
		const listener = (_event: Electron.IpcRendererEvent, state: unknown) =>
			callback(state);
		ipcRenderer.on("camera:state", listener);
		return () => ipcRenderer.removeListener("camera:state", listener);
	},
});
// See the Electron documentation for details on how to use preload scripts:
// https://www.electronjs.org/docs/latest/tutorial/process-model#preload-scripts
