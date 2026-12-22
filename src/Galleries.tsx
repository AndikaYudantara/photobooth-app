import { useEffect, useState } from "react";
import {
	ChevronLeft,
	ChevronRight,
	FolderOpen,
	Image as ImageIcon,
	Printer,
	RefreshCw,
	X,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useDrive } from "./useDrive";

function formatTimestamp(ms: number) {
	return new Date(ms).toLocaleString(undefined, {
		year: "numeric",
		month: "short",
		day: "numeric",
		hour: "2-digit",
		minute: "2-digit",
	});
}

function formatSessionLabel(folder: string) {
	if (!folder) return "General";
	// Strip leading YYYY-MM-DD_ prefix when displaying session folder badges
	return folder.replace(/^\d{4}-\d{2}-\d{2}_/, "");
}

export function Galleries({
	visible,
	sessionName,
	directory,
	lastFile,
	printerAvailable,
	onError,
	guest = false,
}: {
	visible: boolean;
	sessionName: string;
	directory: string;
	lastFile: string;
	printerAvailable: boolean;
	onError?: (message: string) => void;
	guest?: boolean;
}) {
	const [items, setItems] = useState<GalleryItem[]>([]);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState("");
	const [refreshTick, setRefreshTick] = useState(0);
	const [activeIndex, setActiveIndex] = useState<number | null>(null);
	const [fullSrc, setFullSrc] = useState("");
	const [printing, setPrinting] = useState(false);
	const drive = useDrive();
	const [drivePhoto, setDrivePhoto] = useState<{ path: string; photo: DrivePhotoStatus }>();

	useEffect(() => {
		if (!visible) return;
		let cancelled = false;
		setLoading(true);
		setError("");
		void window.camera
			.listGallery()
			.then((list) => {
				if (cancelled) return;
				setItems(list);
				setActiveIndex((current) =>
					current !== null && current < list.length ? current : null,
				);
			})
			.catch((cause) => {
				if (cancelled) return;
				const msg =
					cause instanceof Error
						? cause.message.replace(
								/^Error invoking remote method '[^']+': Error: /,
								"",
							)
						: String(cause);
				setError(msg);
				onError?.(msg);
			})
			.finally(() => {
				if (!cancelled) setLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [visible, sessionName, directory, lastFile, refreshTick]);

	const activeItem = activeIndex !== null ? items[activeIndex] : undefined;

	useEffect(() => {
		if (!activeItem) return;
		let cancelled = false;
		void window.camera.getDrivePhoto(activeItem.path).then((status) => {
			if (!cancelled) setDrivePhoto({ path: activeItem.path, photo: status });
		}).catch((cause) => {
			if (!cancelled) setError(cause instanceof Error ? cause.message : String(cause));
		});
		return () => { cancelled = true; };
	}, [activeItem, drive]);

	async function printPhoto(filePath: string) {
		setPrinting(true);
		setError("");
		try {
			await window.camera.printGalleryPhoto(filePath);
		} catch (cause) {
			const message =
				cause instanceof Error
					? cause.message.replace(
							/^Error invoking remote method '[^']+': Error: /,
							"",
						)
					: String(cause);
			setError(message);
			onError?.(message);
		} finally {
			setPrinting(false);
		}
	}

	useEffect(() => {
		if (!activeItem) {
			setFullSrc("");
			return;
		}
		let cancelled = false;
		setFullSrc(activeItem.thumbnail);
		void window.camera
			.readGalleryPhoto(activeItem.path)
			.then((src) => {
				if (!cancelled) setFullSrc(src);
			})
			.catch(() => undefined);
		return () => {
			cancelled = true;
		};
	}, [activeItem]);

	useEffect(() => {
		if (activeIndex === null) return;
		function onKey(event: KeyboardEvent) {
			if (event.key === "Escape") {
				setActiveIndex(null);
			} else if (event.key === "ArrowLeft") {
				setActiveIndex((idx) =>
					idx !== null && idx > 0 ? idx - 1 : idx,
				);
			} else if (event.key === "ArrowRight") {
				setActiveIndex((idx) =>
					idx !== null && idx < items.length - 1 ? idx + 1 : idx,
				);
			}
		}
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [activeIndex, items.length]);

	if (!visible) return null;

	return (
		<div className="galleries" aria-label="Final photos gallery">
			<div className="galleries-header">
				<div className="galleries-heading">
					<span className="galleries-scope">
						{sessionName ? `SESSION · ${sessionName}` : "ALL FINAL PHOTOS"}
					</span>
					<span className="galleries-count">
						{items.length} photo{items.length === 1 ? "" : "s"}
					</span>
				</div>
				<div className="galleries-tools">
					<button
						type="button"
						className="icon-button"
						title="Refresh gallery"
						aria-label="Refresh gallery"
						disabled={loading}
						onClick={() => setRefreshTick((value) => value + 1)}>
						<RefreshCw size={16} />
					</button>
					{!guest && (
						<button
							type="button"
							className="icon-button"
							title="Open photos folder"
							aria-label="Open photos folder"
							onClick={() => {
								void window.camera.openFolder().then((err) => {
									if (err) setError(err);
								});
							}}>
							<FolderOpen size={16} />
						</button>
					)}
				</div>
			</div>

			{error && (
				<div className="galleries-error" role="alert">
					{error}
				</div>
			)}

			{loading && items.length === 0 ? (
				<div className="galleries-empty">
					<div className="frame-icon">
						<ImageIcon size={32} strokeWidth={1.3} />
					</div>
					<h2>Loading gallery...</h2>
				</div>
			) : items.length === 0 ? (
				<div className="galleries-empty">
					<div className="frame-icon">
						<ImageIcon size={32} strokeWidth={1.3} />
					</div>
					<h2>No final photos yet</h2>
					<p>
						{sessionName
							? `Final photos saved during "${sessionName}" will appear here.`
							: "Saved final prints from all sessions will appear here."}
					</p>
				</div>
			) : (
				<div className="gallery-grid">
					{items.map((item, index) => (
						<button
							type="button"
							key={item.path}
							className="gallery-card"
							onClick={() => setActiveIndex(index)}>
							<div className="gallery-thumb">
								<img src={item.thumbnail} alt={item.name} loading="lazy" />
							</div>
							<div className="gallery-meta">
								<strong title={item.name}>{item.name}</strong>
								<span>
									{!sessionName && (
										<em>{formatSessionLabel(item.session)} · </em>
									)}
									{formatTimestamp(item.createdAt)}
								</span>
							</div>
						</button>
					))}
				</div>
			)}

			{activeItem && activeIndex !== null && (
				<div
					className="gallery-lightbox"
					role="dialog"
					aria-modal="true"
					aria-label={activeItem.name}
					onClick={(event) => {
						if (event.target === event.currentTarget) setActiveIndex(null);
					}}>
					<div className="gallery-lightbox-bar">
						<div className="gallery-lightbox-info">
							<strong>{activeItem.name}</strong>
							<span>
								{formatSessionLabel(activeItem.session)} ·{" "}
								{formatTimestamp(activeItem.createdAt)} · {activeIndex + 1} /{" "}
								{items.length}
							</span>
						</div>
						<div className="gallery-lightbox-actions">
							<button
								type="button"
								className="gallery-lightbox-btn"
								disabled={!printerAvailable || printing}
								title={
									printerAvailable
										? "Print photo"
										: "No available printer selected"
								}
								onClick={() => void printPhoto(activeItem.path)}>
								<Printer size={16} /> {printing ? "Printing..." : "Print"}
							</button>
							{!guest && (
								<button
									type="button"
									className="gallery-lightbox-btn"
									title="Show in folder"
									onClick={() =>
										void window.camera.showInFolder(activeItem.path)
									}>
									<FolderOpen size={16} /> Show in folder
								</button>
							)}
							<button
								type="button"
								className="gallery-lightbox-close"
								aria-label="Close preview"
								onClick={() => setActiveIndex(null)}>
								<X size={20} />
							</button>
						</div>
					</div>
					<div className="gallery-lightbox-stage">
						{error && (
							<div className="gallery-print-error" role="alert">
								{error}
							</div>
						)}
						<button
							type="button"
							className="gallery-nav prev"
							aria-label="Previous photo"
							disabled={activeIndex === 0}
							onClick={() => setActiveIndex((idx) => (idx ? idx - 1 : 0))}>
							<ChevronLeft size={26} />
						</button>
						<img src={fullSrc || activeItem.thumbnail} alt={activeItem.name} />
						{drive.connected && (
							<div className="gallery-drive">
								{drivePhoto?.path === activeItem.path && drivePhoto.photo.status === "ready" && drivePhoto.photo.url ? (
									<>
										<QRCodeSVG value={drivePhoto.photo.url} size={150} marginSize={4} />
										<span>Scan to download</span>
									</>
								) : <span>{drivePhoto?.path === activeItem.path && drivePhoto.photo.status === "expired" ? "Link expired" : "Waiting for Drive upload"}</span>}
							</div>
						)}
						<button
							type="button"
							className="gallery-nav next"
							aria-label="Next photo"
							disabled={activeIndex >= items.length - 1}
							onClick={() =>
								setActiveIndex((idx) =>
									idx !== null && idx < items.length - 1 ? idx + 1 : idx,
								)
							}>
							<ChevronRight size={26} />
						</button>
					</div>
				</div>
			)}
		</div>
	);
}
