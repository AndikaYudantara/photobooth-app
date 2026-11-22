import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
	Aperture,
	Camera,
	Check,
	CircleAlert,
	FolderOpen,
	Image,
	Power,
	RefreshCw,
	Download,
	Usb,
	Minus,
	Plus,
	Focus,
	Monitor,
	LayoutTemplate,
} from "lucide-react";
import "./index.css";
import { TemplateEditor } from "./TemplateEditor";
import { CUSTOM_PREFIX, loadTemplates, type Template } from "./templates";
import { LivePreview } from "./LivePreview";
import { composeLayout } from "./compose";
import { LAYOUTS } from "./print-options.mjs";

const initial: CameraState = {
	service: "starting",
	connected: false,
	message: "Starting camera service...",
	lastFile: "",
	preview: "",
	directory: "",
	sessionName: "",
	timerSeconds: 0,
	countdown: 0,
	layoutId: "landscape-1",
	filterId: "none",
	shot: 0,
	shots: 0,
	finalPreview: "",
	settings: null,
	focus: "released",
};

function App() {
	const [camera, setCamera] = useState(initial);
	const [busy, setBusy] = useState("");
	const [view, setView] = useState<"live" | "photo" | "template">("live");

	const [failed, setFailed] = useState(false);
	const [guestOpen, setGuestOpen] = useState(false);
	const [sameMonitor, setSameMonitor] = useState(false);
	const [sessionInput, setSessionInput] = useState("");
	const [templates, setTemplates] = useState<Template[]>(loadTemplates);

	useEffect(() => {
		if (view !== "template") setTemplates(loadTemplates());
	}, [view]);

	// Keep the main process in sync when the active custom template is edited or deleted.
	useEffect(() => {
		if (!camera.layoutId.startsWith(CUSTOM_PREFIX) || camera.shots > 0) return;
		const active = templates.find(
			(item) => CUSTOM_PREFIX + item.id === camera.layoutId,
		);
		void window.camera
			.setLayout(
				active ? camera.layoutId : "landscape-1",
				active?.slots.length,
			)
			.catch(() => undefined);
	}, [templates, camera.layoutId, camera.shots]);

	async function sessionAction(action: () => Promise<void>) {
		try {
			await action();
		} catch (error) {
			setFailed(true);
			setCamera((current) => ({
				...current,
				message:
					error instanceof Error
						? error.message.replace(
								/^Error invoking remote method '[^']+': Error: /,
								"",
							)
						: String(error),
			}));
		}
	}

	useEffect(() => {
		const unsubscribe = window.camera.onState((next) => {
			if (next.message !== undefined) setFailed(false);
			setCamera((current) => ({ ...current, ...next }));
		});
		void window.camera.isGuestOpen().then(setGuestOpen);
		const offGuest = window.camera.onGuest(setGuestOpen);
		const offCompose = window.camera.onCompose((id, payload) => {
			composeLayout(payload.layoutId, payload.filterId, payload.images)
				.then((data) => window.camera.finishCompose(id, data))
				.catch((error) =>
					window.camera.finishCompose(
						id,
						undefined,
						error instanceof Error ? error.message : String(error),
					),
				);
		});
		void window.camera
			.getState()
			.then((next) => setCamera((current) => ({ ...current, ...next })));
		return () => {
			unsubscribe();
			offGuest();
			offCompose();
		};
	}, []);

	async function run(
		action:
			| "connect"
			| "disconnect"
			| "capture"
			| "download"
			| "focus"
			| "focus-release",
	) {
		setBusy(action);
		try {
			await window.camera.command(action);
		} catch (error) {
			setFailed(true);
			setCamera((current) => ({
				...current,
				message:
					error instanceof Error
						? error.message.replace(
								/^Error invoking remote method '[^']+': Error: /,
								"",
							)
						: String(error),
			}));
		} finally {
			setBusy("");
		}
	}

	async function restart() {
		setBusy("restart");
		try {
			await window.camera.restart();
		} finally {
			setBusy("");
		}
	}

	async function changeSetting(
		kind: "iso" | "shutter",
		value: number | "faster" | "slower",
	) {
		setBusy("setting");
		try {
			await window.camera.setSetting(kind, value);
		} catch (error) {
			setFailed(true);
			setCamera((current) => ({
				...current,
				message:
					error instanceof Error
						? error.message.replace(
								/^Error invoking remote method '[^']+': Error: /,
								"",
							)
						: String(error),
			}));
		} finally {
			setBusy("");
		}
	}

	const ready = camera.service === "ready";
	return (
		<div className="app-shell">
			<header className="topbar">
				<div className="brand">
					<div className="brand-mark">
						<Aperture size={21} />
					</div>
					<div>
						<strong>photobooth</strong>
						<span>CAMERA WORKSPACE</span>
					</div>
				</div>
				<div className="header-right">
					<span className="header-label">STUDIO SESSION</span>
					<span className={`status-pill ${camera.connected ? "online" : ""}`}>
						<i />
						{camera.connected ? "Camera connected" : "Camera offline"}
					</span>
				</div>
			</header>
			<main className="workspace">
				<div className="page-heading">
					<div>
						<div className="eyebrow">
							<span /> CAPTURE STUDIO
						</div>
						<h1>Make a moment.</h1>
						<p>Your camera, your frame, your story.</p>
					</div>
					<div className="edition">
						PHOTOBOOTH <span> / </span> 01
					</div>
				</div>
				<div className="studio-grid">
					<section className="capture-area" aria-label="Camera preview">
						<div className="section-bar">
							<div
								className="preview-tabs"
								role="group"
								aria-label="Preview view">
								<button
									className={view === "live" ? "active" : ""}
									aria-pressed={view === "live"}
									onClick={() => setView("live")}>
									<Camera size={16} /> LIVE
								</button>
								<button
									className={view === "photo" ? "active" : ""}
									aria-pressed={view === "photo"}
									onClick={() => setView("photo")}>
									<Image size={16} /> LAST CAPTURE
								</button>
								<button
									className={view === "template" ? "active" : ""}
									aria-pressed={view === "template"}
									onClick={() => setView("template")}>
									<LayoutTemplate size={16} /> TEMPLATE EDITOR
								</button>
							</div>
						</div>
						{view === "template" && <TemplateEditor />}
						{camera.connected ? (
							<LivePreview visible={view === "live"} />
						) : (
							<div hidden={view !== "live"} className="photo-stage live-stage">
								<div className="live-status" role="status">
									<Camera size={28} strokeWidth={1.3} />
									<span>Connect the camera to enable live preview.</span>
								</div>
							</div>
						)}
						<div
							hidden={view !== "photo"}
							className={`photo-stage ${camera.preview ? "has-photo" : ""}`}>
							{camera.preview ? (
								<img src={camera.preview} alt="Latest captured photograph" />
							) : (
								<div className="empty-stage">
									<div className="frame-icon">
										<Camera size={35} strokeWidth={1.2} />
									</div>
									<h2>
										{camera.lastFile
											? "Photo saved"
											: "Your next shot starts here"}
									</h2>
									<p>
										{camera.lastFile
											? "This file format cannot be previewed here."
											: "Captured photos will appear in this space."}
									</p>
								</div>
							)}
							<div className="stage-corner top-left" />
							<div className="stage-corner top-right" />
							<div className="stage-corner bottom-left" />
							<div className="stage-corner bottom-right" />
						</div>
						<div className="photo-footer" hidden={view === "template"}>
							<div>
								<span className="footer-label">LAST CAPTURE</span>
								<strong>{camera.lastFile || "No photos yet"}</strong>
							</div>
							<button
								className="icon-button"
								title="Open photos folder"
								aria-label="Open photos folder"
								onClick={() => {
									void window.camera.openFolder().then((error) => {
										if (error)
											setCamera((current) => ({ ...current, message: error }));
									});
								}}>
								<FolderOpen size={19} />
							</button>
						</div>
						<div
							className="capture-actions"
							aria-label="Capture controls"
							hidden={view === "template"}>
							<div className="capture-buttons">
								<button
									className={`focus-button ${camera.focus !== "released" ? "active" : ""}`}
									disabled={!ready || !camera.connected || !!busy}
									aria-pressed={
										camera.focus === "unknown"
											? "mixed"
											: camera.focus === "held"
									}
									title={
										camera.focus === "released"
											? "Press and hold the half shutter to focus"
											: "Release the half shutter"
									}
									onClick={() =>
										void run(
											camera.focus === "released" ? "focus" : "focus-release",
										)
									}>
									<Focus size={17} />
									{busy === "focus"
										? "Focusing..."
										: busy === "focus-release"
											? "Releasing..."
											: camera.focus === "released"
												? "Focus"
												: "Release focus"}
								</button>
								<button
									className="capture-button"
									disabled={
										!ready || !camera.connected || (!!busy && camera.shots === 0)
									}
									onClick={() => void run("capture")}>
									<span className="shutter-icon">
										<span />
									</span>
									{camera.shots > 0
										? `Cancel (${camera.shot}/${camera.shots})`
										: busy === "capture"
											? "Capturing..."
											: "Take photo"}
								</button>
								<button
									className="download-button"
									disabled={!ready || !camera.connected || !!busy}
									onClick={() => void run("download")}>
									<Download size={15} />
									{busy === "download"
										? "Downloading..."
										: "Download pending image"}
								</button>
							</div>
							<div className="save-location">
								<FolderOpen size={16} />
								<div>
									<span>PHOTO DESTINATION</span>
									<strong title={camera.directory}>
										{camera.directory || "Pictures / Photobooth"}
									</strong>
								</div>
							</div>
						</div>
						<div className="guest-bar" hidden={view === "template"}>
							<label className="guest-same">
								<input
									type="checkbox"
									checked={sameMonitor}
									onChange={(event) => setSameMonitor(event.target.checked)}
								/>
								This monitor
							</label>
							<button
								className="secondary-button guest-toggle"
								aria-pressed={guestOpen}
								onClick={() =>
									void window.camera.toggleGuest(sameMonitor).then(setGuestOpen)
								}>
								<Monitor size={15} />{" "}
								{guestOpen ? "Close guest display" : "Open guest display"}
							</button>
						</div>
					</section>
					<aside className="controls">
						<div className="panel-heading">
							<div>
								<span className="eyebrow small">YOUR SETUP</span>
								<h2>Camera control</h2>
							</div>
							<div className="control-icon">
								<Usb size={19} />
							</div>
						</div>
						<div className="divider" />
						<div className="device">
							<div className="device-icon">
								<Camera size={22} />
							</div>
							<div className="device-copy">
								<strong>Sony camera</strong>
								<span>USB remote connection</span>
							</div>
							<span
								className={`device-indicator ${camera.connected ? "active" : ""}`}
							/>
						</div>
						<div className="connection-line">
							<span>CONNECTION</span>
							<strong>
								{camera.connected
									? "Connected"
									: ready
										? "Not connected"
										: camera.service === "starting"
											? "Starting"
											: "Unavailable"}
							</strong>
						</div>
						<button
							className="secondary-button"
							disabled={!!busy || !ready}
							onClick={() =>
								void run(camera.connected ? "disconnect" : "connect")
							}>
							<Power size={16} />{" "}
							{busy === "connect"
								? "Connecting..."
								: busy === "disconnect"
									? "Disconnecting..."
									: camera.connected
										? "Disconnect camera"
										: "Connect camera"}
						</button>
						{camera.service === "error" && (
							<button
								className="retry-button"
								disabled={!!busy}
								onClick={() => void restart()}>
								<RefreshCw size={15} /> Retry service
							</button>
						)}
						<div className="divider spacious" />
						<div className="settings-heading">
							<span className="eyebrow small">SESSION</span>
							<h3>{camera.sessionName || "No active session"}</h3>
						</div>
						{camera.sessionName ? (
							<button
								className="secondary-button"
								disabled={!!busy}
								onClick={() => void sessionAction(() => window.camera.endSession())}>
								End session
							</button>
						) : (
							<form
								className="session-form"
								onSubmit={(event) => {
									event.preventDefault();
									void sessionAction(async () => {
										await window.camera.startSession(sessionInput);
										setSessionInput("");
									});
								}}>
								<input
									type="text"
									value={sessionInput}
									maxLength={80}
									placeholder="Session name, e.g. Wedding"
									aria-label="Session name"
									onChange={(event) => setSessionInput(event.target.value)}
								/>
								<button
									className="secondary-button"
									type="submit"
									disabled={!!busy || !sessionInput.trim()}>
									Start session
								</button>
							</form>
						)}
						<div className="divider spacious" />
						<div className="settings-heading">
							<span className="eyebrow small">EXPOSURE</span>
							<h3>Camera settings</h3>
						</div>
						<div className="setting-row">
							<label htmlFor="camera-iso">ISO</label>
							<select
								id="camera-iso"
								value={camera.settings?.iso ?? ""}
								disabled={
									!ready ||
									!camera.connected ||
									!!busy ||
									!camera.settings?.isoChoices.length
								}
								onChange={(event) =>
									void changeSetting("iso", Number(event.target.value))
								}>
								{(camera.settings?.iso == null ||
									!camera.settings.isoChoices.includes(
										camera.settings.iso,
									)) && (
									<option value={camera.settings?.iso ?? ""}>
										{camera.settings?.iso == null
											? "Unavailable"
											: camera.settings.iso === 0xffffff
												? "Auto"
												: camera.settings.iso}
									</option>
								)}
								{camera.settings?.isoChoices
									.filter(
										(value) =>
											value === 0xffffff || (value >= 1 && value <= 99999),
									)
									.map((value) => (
										<option key={value} value={value}>
											{value === 0xffffff ? "Auto" : value}
										</option>
									))}
							</select>
						</div>
						<div className="setting-row">
							<span>Shutter speed</span>
							<div className="shutter-control">
								<button
									className="icon-button"
									title="Slower shutter"
									aria-label="Slower shutter"
									disabled={
										!ready ||
										!camera.connected ||
										!!busy ||
										!camera.settings?.shutterAvailable
									}
									onClick={() => void changeSetting("shutter", "slower")}>
									<Minus size={16} />
								</button>
								<output aria-label="Shutter speed">
									{camera.settings?.shutter || "Unavailable"}
								</output>
								<button
									className="icon-button"
									title="Faster shutter"
									aria-label="Faster shutter"
									disabled={
										!ready ||
										!camera.connected ||
										!!busy ||
										!camera.settings?.shutterAvailable
									}
									onClick={() => void changeSetting("shutter", "faster")}>
									<Plus size={16} />
								</button>
							</div>
						</div>
						<div className="setting-row">
							<label htmlFor="camera-layout">Print layout (4R)</label>
							<select
								id="camera-layout"
								value={camera.layoutId}
								disabled={camera.shots > 0}
								onChange={(event) => {
									const custom = templates.find(
										(item) => CUSTOM_PREFIX + item.id === event.target.value,
									);
									void sessionAction(() =>
										window.camera.setLayout(
											event.target.value,
											custom?.slots.length,
										),
									);
								}}>
								{templates.length > 0 && (
									<optgroup label="Custom templates">
										{templates.map((item) => (
											<option key={item.id} value={CUSTOM_PREFIX + item.id}>
												{item.name} ({item.slots.length})
											</option>
										))}
									</optgroup>
								)}
								{(["landscape", "portrait"] as const).map((orientation) => (
									<optgroup
										key={orientation}
										label={orientation === "landscape" ? "Landscape" : "Portrait"}>
										{LAYOUTS.filter((item) => item.orientation === orientation).map(
											(item) => (
												<option key={item.id} value={item.id}>
													{item.label}
												</option>
											),
										)}
									</optgroup>
								))}
							</select>
						</div>
						<div className="setting-row">
							<label htmlFor="camera-timer">Self-timer</label>
							<select
								id="camera-timer"
								value={camera.timerSeconds}
								disabled={camera.shots > 0}
								onChange={(event) =>
									void sessionAction(() =>
										window.camera.setTimer(Number(event.target.value)),
									)
								}>
								<option value={0}>Off</option>
								<option value={3}>3 seconds</option>
								<option value={5}>5 seconds</option>
								<option value={10}>10 seconds</option>
							</select>
						</div>
						<div className="setting-row">
							<span>Aperture</span>
							<output>{camera.settings?.aperture || "Unavailable"}</output>
						</div>
					</aside>
				</div>
				<div
					className={`notice ${camera.service === "error" || failed ? "error" : ""}`}
					role="status">
					{camera.service === "error" || failed ? (
						<CircleAlert size={16} />
					) : (
						<Check size={16} />
					)}
					<span>{camera.message}</span>
					<span className="notice-end">LOCAL SESSION</span>
				</div>
			</main>
			<footer className="app-footer">
				<span>MADE FOR THE MOMENT</span>
				<span>PHOTOBOOTH STUDIO &nbsp; / &nbsp; 2026</span>
			</footer>
		</div>
	);
}

const guestMode = location.hash === "#guest";

function GuestApp() {
	useEffect(() => {
		const close = (event: KeyboardEvent) => {
			if (event.key === "Escape") window.close();
		};
		window.addEventListener("keydown", close);
		return () => window.removeEventListener("keydown", close);
	}, []);
	return (
		<div className="guest-shell">
			<LivePreview visible guest />
		</div>
	);
}

createRoot(document.getElementById("root")!).render(
	guestMode ? <GuestApp /> : <App />,
);
