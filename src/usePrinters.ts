import { useEffect, useState } from "react";

export function usePrinters() {
	const [printers, setPrinters] = useState<PrinterState>({
		printers: [],
		selectedName: "",
		safeMargin: 0,
	});

	useEffect(() => {
		let active = true;
		let receivedUpdate = false;
		const unsubscribe = window.camera.onPrinters((next) => {
			receivedUpdate = true;
			if (active) setPrinters(next);
		});
		void window.camera.getPrinters().then((next) => {
			if (active && !receivedUpdate) setPrinters(next);
		});
		return () => {
			active = false;
			unsubscribe();
		};
	}, []);

	const selected = printers.printers.find(
		(printer) => printer.name === printers.selectedName,
	);
	return { printers, available: !!selected && selected.status !== "offline" };
}
