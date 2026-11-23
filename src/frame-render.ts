import type { FrameDepth, OrnamentItem, TextItem } from "./templates";
import type { RectBox } from "./frame-presets";

export function depthShadowSpec(depth: FrameDepth = "deep") {
	if (depth === "none") {
		return { blur: 0, offsetX: 0, offsetY: 0, opacity: 0, insetSize: 0 };
	}
	if (depth === "soft") {
		return { blur: 18, offsetX: 5, offsetY: 7, opacity: 0.34, insetSize: 22 };
	}
	return { blur: 32, offsetX: 9, offsetY: 12, opacity: 0.5, insetSize: 38 };
}

/**
 * Checks whether an image already has meaningful transparency (e.g., PNG frame cutouts).
 */
export function hasTransparentPixels(
	image: HTMLImageElement | HTMLCanvasElement,
): boolean {
	const sampleW = 160;
	const sampleH = 120;
	const probe = document.createElement("canvas");
	probe.width = sampleW;
	probe.height = sampleH;
	const ctx = probe.getContext("2d");
	if (!ctx) return false;
	ctx.drawImage(image, 0, 0, sampleW, sampleH);
	const { data } = ctx.getImageData(0, 0, sampleW, sampleH);
	let transparent = 0;
	const total = sampleW * sampleH;
	for (let i = 3; i < data.length; i += 4) {
		if (data[i] < 245) transparent++;
	}
	return transparent / total > 0.01;
}

/**
 * Prepares a custom uploaded frame image for front-of-photo compositing.
 * Transparent PNG frames keep their native cutouts; opaque images get clean window
 * cutouts at each photo slot so photos behind the frame are always visible.
 */
export function prepareFrameSource(
	image: HTMLImageElement,
	width: number,
	height: number,
	slots: RectBox[],
): { source: HTMLImageElement | HTMLCanvasElement; opaqueCutout: boolean } {
	if (hasTransparentPixels(image)) {
		return { source: image, opaqueCutout: false };
	}
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext("2d");
	if (!ctx) return { source: image, opaqueCutout: false };
	ctx.drawImage(image, 0, 0, width, height);
	ctx.globalCompositeOperation = "destination-out";
	ctx.fillStyle = "#000000";
	for (const slot of slots) {
		ctx.fillRect(slot.x, slot.y, slot.w, slot.h);
	}
	ctx.globalCompositeOperation = "source-over";
	return { source: canvas, opaqueCutout: true };
}

/**
 * Renders a recessed 3D inner shadow inside a photo slot so the photo looks tucked
 * behind the physical mat / frame opening.
 */
export function drawRecessedSlotShadow(
	ctx: CanvasRenderingContext2D,
	slot: RectBox,
	depth: FrameDepth = "deep",
) {
	const spec = depthShadowSpec(depth);
	if (spec.insetSize <= 0) return;
	const { x, y, w, h } = slot;
	const inset = Math.min(spec.insetSize, Math.min(w, h) * 0.2);

	ctx.save();
	ctx.beginPath();
	ctx.rect(x, y, w, h);
	ctx.clip();

	// Top inner cast shadow (strongest, simulating overhead studio light)
	const topGrad = ctx.createLinearGradient(x, y, x, y + inset * 1.35);
	topGrad.addColorStop(0, `rgba(0, 0, 0, ${spec.opacity * 0.72})`);
	topGrad.addColorStop(0.45, `rgba(0, 0, 0, ${spec.opacity * 0.24})`);
	topGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
	ctx.fillStyle = topGrad;
	ctx.fillRect(x, y, w, inset * 1.35);

	// Left inner cast shadow
	const leftGrad = ctx.createLinearGradient(x, y, x + inset * 1.15, y);
	leftGrad.addColorStop(0, `rgba(0, 0, 0, ${spec.opacity * 0.58})`);
	leftGrad.addColorStop(0.5, `rgba(0, 0, 0, ${spec.opacity * 0.18})`);
	leftGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
	ctx.fillStyle = leftGrad;
	ctx.fillRect(x, y, inset * 1.15, h);

	// Subtle ambient occlusion along bottom & right inner edges
	const bottomGrad = ctx.createLinearGradient(
		x,
		y + h,
		x,
		y + h - inset * 0.65,
	);
	bottomGrad.addColorStop(0, `rgba(0, 0, 0, ${spec.opacity * 0.26})`);
	bottomGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
	ctx.fillStyle = bottomGrad;
	ctx.fillRect(x, y + h - inset * 0.65, w, inset * 0.65);

	const rightGrad = ctx.createLinearGradient(
		x + w,
		y,
		x + w - inset * 0.65,
		y,
	);
	rightGrad.addColorStop(0, `rgba(0, 0, 0, ${spec.opacity * 0.22})`);
	rightGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
	ctx.fillStyle = rightGrad;
	ctx.fillRect(x + w - inset * 0.65, y, inset * 0.65, h);

	ctx.restore();
}

export function drawFrameLayer(
	ctx: CanvasRenderingContext2D,
	source: CanvasImageSource,
	width: number,
	height: number,
	depth: FrameDepth = "deep",
) {
	const spec = depthShadowSpec(depth);
	ctx.save();
	if (spec.blur > 0) {
		ctx.shadowColor = `rgba(0, 0, 0, ${spec.opacity})`;
		ctx.shadowBlur = spec.blur;
		ctx.shadowOffsetX = spec.offsetX;
		ctx.shadowOffsetY = spec.offsetY;
	}
	ctx.drawImage(source, 0, 0, width, height);
	ctx.restore();
}

export function drawOrnamentItem(
	ctx: CanvasRenderingContext2D,
	item: OrnamentItem,
	image: CanvasImageSource,
	depth: FrameDepth = "deep",
) {
	ctx.save();
	ctx.translate(item.x, item.y);
	ctx.rotate(((item.rotation || 0) * Math.PI) / 180);
	ctx.globalAlpha = item.opacity ?? 1;
	if (depth !== "none") {
		ctx.shadowColor = "rgba(0, 0, 0, 0.22)";
		ctx.shadowBlur = depth === "deep" ? 14 : 8;
		ctx.shadowOffsetX = 3;
		ctx.shadowOffsetY = 5;
	}
	ctx.drawImage(image, 0, 0, item.w, item.h);
	ctx.restore();
}

export function wrapTextLines(
	measureWidth: (text: string) => number,
	text: string,
	maxWidth: number,
): string[] {
	const paragraphs = text.split(/\r?\n/);
	const lines: string[] = [];
	for (const paragraph of paragraphs) {
		if (!paragraph) {
			lines.push("");
			continue;
		}
		const words = paragraph.split(/\s+/);
		let current = words[0] ?? "";
		for (let i = 1; i < words.length; i++) {
			const candidate = `${current} ${words[i]}`;
			if (measureWidth(candidate) <= maxWidth) {
				current = candidate;
			} else {
				lines.push(current);
				current = words[i];
			}
		}
		lines.push(current);
	}
	return lines;
}

export function drawTextItem(ctx: CanvasRenderingContext2D, item: TextItem) {
	if (!item.text.trim()) return;
	const lineHeight = item.fontSize * 1.2;
	ctx.save();
	ctx.translate(item.x, item.y);
	ctx.rotate(((item.rotation || 0) * Math.PI) / 180);
	ctx.font = `${item.fontStyle} ${item.fontWeight} ${item.fontSize}px ${item.fontFamily}`;
	ctx.textBaseline = "top";
	ctx.textAlign = item.align;
	if ("letterSpacing" in ctx) {
		(ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing =
			`${item.letterSpacing || 0}px`;
	}

	const lines = wrapTextLines(
		(sample) => ctx.measureText(sample).width,
		item.text,
		Math.max(40, item.w),
	);

	if (item.backgroundColor) {
		const padX = Math.max(16, item.fontSize * 0.35);
		const padY = Math.max(10, item.fontSize * 0.2);
		const totalH = lines.length * lineHeight;
		ctx.fillStyle = item.backgroundColor;
		ctx.beginPath();
		ctx.roundRect(
			-padX * 0.25,
			-padY * 0.5,
			item.w + padX * 0.5,
			totalH + padY,
			Math.min(24, item.fontSize * 0.4),
		);
		ctx.fill();
	}

	if (item.shadow) {
		ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
		ctx.shadowBlur = Math.max(8, item.fontSize * 0.16);
		ctx.shadowOffsetX = 2;
		ctx.shadowOffsetY = 4;
	}

	const anchorX =
		item.align === "center"
			? item.w / 2
			: item.align === "right"
				? item.w
				: 0;

	for (let i = 0; i < lines.length; i++) {
		const y = i * lineHeight;
		if (item.strokeWidth && item.strokeWidth > 0 && item.strokeColor) {
			ctx.strokeStyle = item.strokeColor;
			ctx.lineWidth = item.strokeWidth * 2;
			ctx.lineJoin = "round";
			ctx.strokeText(lines[i], anchorX, y);
		}
		ctx.fillStyle = item.color;
		ctx.fillText(lines[i], anchorX, y);
	}
	ctx.restore();
}
