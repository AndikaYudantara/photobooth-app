/// <reference types="@electron-forge/plugin-vite/forge-vite-env" />
declare module "*.css";

interface CameraPropertyOption {
	hex: string;
	label: string;
}

interface CameraPropertyRange {
	min: number;
	max: number;
	step: number;
}

interface CameraProperty {
	code: string;
	label: string;
	group: "exposure" | "image" | "camera";
	type: number;
	writeMethod: "direct" | "incremental" | "unavailable";
	writable: boolean;
	control: "select" | "stepper-select" | "boolean" | "range" | "readonly";
	boolean: boolean;
	currentHex: string | null;
	currentValue: number | null;
	displayValue: string;
	options: CameraPropertyOption[];
	range: CameraPropertyRange | null;
}

interface CameraSettings {
	iso: number | null;
	isoChoices: number[];
	shutter: string | null;
	shutterAvailable: boolean;
	aperture: string | null;
	battery: number | null;
	properties: CameraProperty[];
}

interface CameraState {
	service: string;
	connected: boolean;
	message: string;
	lastFile: string;
	preview: string;
	directory: string;
	sessionName: string;
	timerSeconds: number;
	countdown: number;
	layoutId: string;
	filterId: string;
	shot: number;
	shots: number;
	finalPreview: string;
	settings: CameraSettings | null;
	focus: "released" | "held" | "unknown";
}

interface GalleryItem {
	path: string;
	name: string;
	session: string;
	createdAt: number;
	thumbnail: string;
}

interface PrinterState {
	printers: {
		name: string;
		displayName: string;
		status: "online" | "offline" | "unknown";
	}[];
	selectedName: string;
	safeMargin: number;
}

interface DrivePhotoStatus {
	status: "pending" | "ready" | "expired" | "unavailable";
	url?: string;
	expiresAt?: number;
}

interface DriveState {
	connected: boolean;
	email: string;
	error: string;
	currentPath: string;
	photo: DrivePhotoStatus;
}

interface QrisPaymentState {
	status: "pending" | "paid" | "expired" | "failed" | "refunded";
	amount?: number;
	reference?: string;
	qrContent?: string;
	environment?: "test" | "live";
}

interface PhotoboothPackage {
	id: string;
	name: string;
	price: number;
	captureLimit: number;
	printLimit: number;
	captureSeconds: number;
	deliverySeconds: number;
}

interface KioskSettings {
	packages: PhotoboothPackage[];
	paymentMode: "simulation" | "qris";
	pinConfigured: boolean;
	keyEnvironment: "test" | "live" | "missing";
}

interface KioskSession {
	phase: "capture" | "delivery" | "ended";
	captureLimit: number;
	printLimit: number;
	captureDeadline: number;
	deliveryDeadline: number | null;
	captures: number;
	prints: number;
	capturing: boolean;
	reviewing: boolean;
	printing: boolean;
	saving: boolean;
}

interface KioskState {
	stage: "select" | "payment" | "session";
	packages: PhotoboothPackage[];
	paymentMode: "simulation" | "qris";
	selected: PhotoboothPackage | null;
	session: KioskSession | null;
	error: string;
}

interface Window {
	camera: {
		getKioskSettings(): Promise<KioskSettings>;
		saveKioskSettings(settings: Pick<KioskSettings, "packages" | "paymentMode">): Promise<void>;
		setKioskPin(pin: string): Promise<void>;
		startKiosk(): Promise<void>;
		resolveKioskPayment(): Promise<void>;
		getKioskState(): Promise<KioskState>;
		selectKioskPackage(id: string): Promise<void>;
		cancelKioskSimulation(): Promise<void>;
		checkKioskPayment(regenerate?: boolean): Promise<QrisPaymentState>;
		simulateKioskPayment(): Promise<void>;
		startKioskDelivery(): Promise<void>;
		finishKioskSession(): Promise<void>;
		unlockKiosk(pin: string): Promise<void>;
		onKioskState(callback: (state: KioskState) => void): () => void;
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
		setProperty(code: string, valueHex: string): Promise<void>;
		openFolder(): Promise<string>;
		listGallery(): Promise<GalleryItem[]>;
		readGalleryPhoto(filePath: string): Promise<string>;
		showInFolder(filePath: string): Promise<void>;
		startSession(name: string): Promise<void>;
		setTimer(seconds: number): Promise<void>;
		setLayout(id: string, count?: number): Promise<void>;
		setFilter(id: string): Promise<void>;
		onCompose(
			callback: (
				id: number,
				payload: { layoutId: string; filterId: string; images: Uint8Array[] },
			) => void,
		): () => void;
		finishCompose(id: number, data?: Uint8Array, error?: string): Promise<void>;
		saveFinal(): Promise<CameraState>;
		saveAndPrint(): Promise<void>;
		retakeFinal(): Promise<CameraState>;
		getPrinters(): Promise<PrinterState>;
		refreshPrinters(): Promise<PrinterState>;
		selectPrinter(name: string): Promise<PrinterState>;
		setPrintSafeMargin(value: number): Promise<PrinterState>;
		openPrinterPreferences(): Promise<void>;
		printGalleryPhoto(filePath: string): Promise<void>;
		getDriveState(): Promise<DriveState>;
		connectDrive(): Promise<void>;
		retryDrive(): Promise<void>;
		getDrivePhoto(filePath: string): Promise<DrivePhotoStatus>;
		onDrive(callback: (state: DriveState) => void): () => void;
		onPrinters(callback: (state: PrinterState) => void): () => void;
		endSession(): Promise<void>;
		toggleGuest(sameMonitor: boolean): Promise<boolean>;
		isGuestOpen(): Promise<boolean>;
		openPaymentSimulation(sameMonitor: boolean): Promise<boolean>;
		openPayment(sameMonitor: boolean, amount: number): Promise<boolean>;
		checkPayment(regenerate?: boolean): Promise<QrisPaymentState>;
		archivePayment(): Promise<string>;
		isSimulatedPaymentComplete(): Promise<boolean>;
		simulatePayment(): Promise<void>;
		returnToAdmin(): Promise<void>;
		onGuest(callback: (open: boolean) => void): () => void;
		onState(callback: (state: Partial<CameraState>) => void): () => void;
	};
}
