export const printDocument =
	"<!doctype html><html><head><style>@page{margin:0}html,body{margin:0;width:100%;height:100%}img{display:block;width:100%;height:100%;object-fit:contain}</style></head><body><img></body></html>";

export function validateSafeMargin(value) {
	if (!Number.isInteger(value) || value < 0 || value > 5)
		throw new Error("Print safe margin must be a whole percentage from 0 to 5.");
	return value;
}

export function drawPrintWithBleed(context, image, safeMargin) {
	const width = image.naturalWidth;
	const height = image.naturalHeight;
	const scale = 1 - (2 * safeMargin) / 100;
	const x = (width * (1 - scale)) / 2;
	const y = (height * (1 - scale)) / 2;
	const w = width * scale;
	const h = height * scale;

	context.drawImage(image, 0, 0, 1, 1, 0, 0, x, y);
	context.drawImage(image, width - 1, 0, 1, 1, x + w, 0, x, y);
	context.drawImage(image, 0, height - 1, 1, 1, 0, y + h, x, y);
	context.drawImage(image, width - 1, height - 1, 1, 1, x + w, y + h, x, y);
	context.drawImage(image, 0, 0, width, 1, x, 0, w, y);
	context.drawImage(image, 0, height - 1, width, 1, x, y + h, w, y);
	context.drawImage(image, 0, 0, 1, height, 0, y, x, h);
	context.drawImage(image, width - 1, 0, 1, height, x + w, y, x, h);
	context.drawImage(image, 0, 0, width, height, x, y, w, h);
}

export function printerStatus(info) {
	if (!info) return "unknown";
	if (info.WorkOffline || info.PrinterStatus === 7) return "offline";
	if (
		info.PrinterStatus === 3 ||
		info.PrinterStatus === 4 ||
		info.PrinterStatus === 5
	)
		return "online";
	return "unknown";
}

export function choosePrinter(printers, preferred, systemDefault) {
	if (preferred) return preferred;
	return (
		printers.find(
			(printer) =>
				printer.name.toLowerCase() === systemDefault.toLowerCase() &&
				printer.status !== "offline",
		)?.name ??
		printers.find((printer) => printer.status !== "offline")?.name ??
		""
	);
}

export async function openPrinterPreferences(printers, name, execute) {
	if (
		typeof name !== "string" ||
		!printers.some((printer) => printer.name === name)
	)
		throw new Error("Select an installed printer before opening its preferences.");
	await execute("rundll32.exe", [
		"printui.dll,PrintUIEntry",
		"/e",
		"/n",
		name,
	]);
}

export async function saveAndPrint(save, print) {
	await save();
	try {
		await print();
	} catch (error) {
		throw new Error(
			`Photo saved, but printing failed: ${error instanceof Error ? error.message : String(error)}`,
		);
	}
}
