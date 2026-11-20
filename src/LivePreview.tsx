import { useEffect, useRef, useState } from "react";
import { Camera, RefreshCw, Video } from "lucide-react";

export function LivePreview({ visible }: { visible: boolean }) {
	const video = useRef<HTMLVideoElement>(null);
	const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
	const [selected, setSelected] = useState("");
	const [status, setStatus] = useState("Looking for capture devices...");
	const [refresh, setRefresh] = useState(0);
	const [streamVersion, setStreamVersion] = useState(0);

	useEffect(() => {
		let cancelled = false;
		async function findDevices() {
			try {
				let available = (
					await navigator.mediaDevices.enumerateDevices()
				).filter((device) => device.kind === "videoinput");
				if (available.length && available.every((device) => !device.label)) {
					const permission = await navigator.mediaDevices.getUserMedia({
						video: true,
						audio: false,
					});
					permission.getTracks().forEach((track) => track.stop());
					available = (await navigator.mediaDevices.enumerateDevices()).filter(
						(device) => device.kind === "videoinput",
					);
				}
				if (cancelled) return;
				setDevices(available);
				setSelected((current) =>
					available.some((device) => device.deviceId === current)
						? current
						: available.find((device) => /mirabox/i.test(device.label))
								?.deviceId || "",
				);
				if (!available.length) setStatus("No video capture devices found.");
				else if (!available.some((device) => /mirabox/i.test(device.label)))
					setStatus("Select a video capture device.");
			} catch (error) {
				if (!cancelled)
					setStatus(
						error instanceof Error
							? `Video unavailable: ${error.message}`
							: "Video unavailable.",
					);
			}
		}
		void findDevices();
		const changed = () => {
			void findDevices();
		};
		navigator.mediaDevices?.addEventListener("devicechange", changed);
		return () => {
			cancelled = true;
			navigator.mediaDevices?.removeEventListener("devicechange", changed);
		};
	}, [refresh]);

	useEffect(() => {
		if (!selected) return;
		let cancelled = false;
		let stream: MediaStream | undefined;
		setStatus("Starting live preview...");
		async function start() {
			try {
				const acquired = await navigator.mediaDevices.getUserMedia({
					video: { deviceId: { exact: selected } },
					audio: false,
				});
				if (cancelled) {
					acquired.getTracks().forEach((track) => track.stop());
					return;
				}
				stream = acquired;
				const track = acquired.getVideoTracks()[0];
				track.addEventListener("ended", () => {
					if (!cancelled) setStatus("Capture device disconnected.");
				});
				if (video.current) {
					video.current.srcObject = acquired;
					await video.current.play();
				}
				if (!cancelled) setStatus("");
			} catch (error) {
				stream?.getTracks().forEach((track) => track.stop());
				if (!cancelled)
					setStatus(
						error instanceof Error
							? `Video unavailable: ${error.message}`
							: "Video unavailable.",
					);
			}
		}
		void start();
		return () => {
			cancelled = true;
			stream?.getTracks().forEach((track) => track.stop());
			if (video.current) video.current.srcObject = null;
		};
	}, [selected, streamVersion]);

	return (
		<div className="live-preview" hidden={!visible}>
			<div className="live-toolbar">
				<label htmlFor="preview-device">
					<Video size={15} /> VIDEO SOURCE
				</label>
				<select
					id="preview-device"
					value={selected}
					onChange={(event) => {
						setSelected(event.target.value);
						if (!event.target.value)
							setStatus("Select a video capture device.");
					}}>
					<option value="">Select a device</option>
					{devices.map((device, index) => (
						<option key={device.deviceId} value={device.deviceId}>
							{device.label || `Video device ${index + 1}`}
						</option>
					))}
				</select>
				<button
					className="icon-button"
					title="Refresh video preview"
					aria-label="Refresh video preview"
					onClick={() => {
						setRefresh((value) => value + 1);
						setStreamVersion((value) => value + 1);
					}}>
					<RefreshCw size={16} />
				</button>
			</div>
			<div className="photo-stage live-stage">
				<video
					ref={video}
					autoPlay
					muted
					playsInline
					aria-label="Live HDMI preview"
				/>
				{status && (
					<div className="live-status" role="status">
						<Camera size={28} strokeWidth={1.3} />
						<span>{status}</span>
					</div>
				)}
			</div>
		</div>
	);
}
