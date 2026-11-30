import { useEffect, useState } from "react";

const initial: DriveState = {
	connected: false,
	email: "",
	error: "",
	currentPath: "",
	photo: { status: "unavailable" },
};

export function useDrive() {
	const [drive, setDrive] = useState(initial);
	useEffect(() => {
		let received = false;
		let cancelled = false;
		const unsubscribe = window.camera.onDrive((state) => {
			received = true;
			setDrive(state);
		});
		void window.camera.getDriveState().then((state) => {
			if (!received && !cancelled) setDrive(state);
		}).catch((error: unknown) => {
			if (!received && !cancelled) setDrive({ ...initial, error: error instanceof Error ? error.message : String(error) });
		});
		return () => {
			cancelled = true;
			unsubscribe();
		};
	}, []);
	return drive;
}
