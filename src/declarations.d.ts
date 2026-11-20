/// <reference types="@electron-forge/plugin-vite/forge-vite-env" />
declare module "*.css";

interface CameraSettings {
	iso: number | null;
	isoChoices: number[];
	shutter: string | null;
	shutterAvailable: boolean;
	aperture: string | null;
}

interface CameraState {
	service: string;
	connected: boolean;
	message: string;
	lastFile: string;
	preview: string;
	directory: string;
	settings: CameraSettings | null;
	focus: "released" | "held" | "unknown";
}

interface Window {
	camera: {
		getState(): Promise<CameraState>;
		command(
			action:
				| "connect"
				| "disconnect"
				| "capture"
				| "download"
				| "focus"
				| "focus-release",
		): Promise<CameraState>;
		restart(): Promise<void>;
		setSetting(
			kind: "iso" | "shutter",
			value: number | "faster" | "slower",
		): Promise<void>;
		openFolder(): Promise<string>;
		onState(callback: (state: Partial<CameraState>) => void): () => void;
	};
}
