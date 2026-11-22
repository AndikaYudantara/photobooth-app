import { findFilter } from "./print-options.mjs";
import { resolveLayout } from "./templates";

async function loadImage(source: string) {
	const image = new Image();
	image.src = source;
	await image.decode();
	return image;
}

export async function composeLayout(
	layoutId: string,
	filterId: string,
	images: Uint8Array[],
): Promise<Uint8Array> {
	const layout = resolveLayout(layoutId);
	const filter = findFilter(filterId);
	if (!layout) throw new Error("The selected template no longer exists.");
	if (!filter) throw new Error("Unknown filter.");
	if (images.length !== layout.count)
		throw new Error(`Layout needs ${layout.count} photo(s).`);
	const canvas = document.createElement("canvas");
	canvas.width = layout.width;
	canvas.height = layout.height;
	const context = canvas.getContext("2d");
	if (!context) throw new Error("Canvas is unavailable.");
	context.fillStyle = layout.background ?? "#ffffff";
	context.fillRect(0, 0, canvas.width, canvas.height);
	const backgroundImage = layout.backgroundImage
		? await loadImage(layout.backgroundImage)
		: undefined;
	if (backgroundImage)
		context.drawImage(backgroundImage, 0, 0, canvas.width, canvas.height);
	for (const [index, cell] of layout.cells.entries()) {
		const bitmap = await createImageBitmap(
			new Blob([images[index] as Uint8Array<ArrayBuffer>], {
				type: "image/jpeg",
			}),
		);
		const scale = Math.max(cell.w / bitmap.width, cell.h / bitmap.height);
		const sw = cell.w / scale;
		const sh = cell.h / scale;
		context.filter = filter.css;
		context.drawImage(
			bitmap,
			(bitmap.width - sw) / 2,
			(bitmap.height - sh) / 2,
			sw,
			sh,
			cell.x,
			cell.y,
			cell.w,
			cell.h,
		);
		context.filter = "none";
		bitmap.close();
	}
	const blob = await new Promise<Blob | null>((resolve) =>
		canvas.toBlob(resolve, "image/jpeg", 0.93),
	);
	if (!blob) throw new Error("Final image could not be created.");
	return new Uint8Array(await blob.arrayBuffer());
}
