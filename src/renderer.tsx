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
} from "lucide-react";
import "./index.css";
import { LivePreview } from "./LivePreview";

const initial: CameraState = {
	service: "starting",
	connected: false,
	message: "Starting camera service...",
	lastFile: "",
	preview: "",
	directory: "",
	settings: null,
	focus: "released",
};

function App() {
	const [camera, setCamera] = useState(initial);
	const [busy, setBusy] = useState("");
	const [view, setView] = useState<"live" | "photo">("live");

	useEffect(() => {
		const unsubscribe = window.camera.onState((next) =>
			setCamera((current) => ({ ...current, ...next })),
		);
		void window.camera
			.getState()
			.then((next) => setCamera((current) => ({ ...current, ...next })));
		return unsubscribe;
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
							</div>
						</div>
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
						<div className="photo-footer">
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
						<div className="capture-actions" aria-label="Capture controls">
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
									disabled={!ready || !camera.connected || !!busy}
									onClick={() => void run("capture")}>
									<span className="shutter-icon">
										<span />
									</span>
									{busy === "capture" ? "Capturing..." : "Take photo"}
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
							<span>Aperture</span>
							<output>{camera.settings?.aperture || "Unavailable"}</output>
						</div>
					</aside>
				</div>
				<div
					className={`notice ${camera.service === "error" ? "error" : ""}`}
					role="status">
					{camera.service === "error" ? (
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

createRoot(document.getElementById("root")!).render(<App />);
