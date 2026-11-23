import { findLayout } from "./print-options.mjs";

export type Slot = { id: string; x: number; y: number; w: number; h: number };

export type FrameDepth = "none" | "soft" | "deep";

export type OrnamentItem = {
	id: string;
	presetId?: string;
	src?: string;
	x: number;
	y: number;
	w: number;
	h: number;
	rotation: number;
	opacity?: number;
};

export type TextItem = {
	id: string;
	text: string;
	x: number;
	y: number;
	w: number;
	fontSize: number;
	fontFamily: string;
	fontWeight: "normal" | "bold";
	fontStyle: "normal" | "italic";
	color: string;
	align: "left" | "center" | "right";
	letterSpacing: number;
	rotation: number;
	strokeColor?: string;
	strokeWidth?: number;
	shadow?: boolean;
	backgroundColor?: string;
};

export type Template = {
	id: string;
	name: string;
	orientation: "landscape" | "portrait";
	background: string;
	frameImage?: string;
	/** Legacy field kept for backward compatibility with previously saved templates. */
	backgroundImage?: string;
	framePresetId?: string;
	frameDepth?: FrameDepth;
	slots: Slot[];
	ornaments?: OrnamentItem[];
	texts?: TextItem[];
};

export type ResolvedLayout = {
	id: string;
	label: string;
	orientation: string;
	width: number;
	height: number;
	count: number;
	cells: { x: number; y: number; w: number; h: number }[];
	background?: string;
	backgroundImage?: string;
	frameImage?: string;
	framePresetId?: string;
	frameDepth?: FrameDepth;
	ornaments?: OrnamentItem[];
	texts?: TextItem[];
};

export const FONT_OPTIONS = [
	{ label: "DM Sans", value: '"DM Sans", sans-serif' },
	{ label: "DM Serif Display", value: '"DM Serif Display", Georgia, serif' },
	{ label: "Playfair Display", value: '"Playfair Display", Georgia, serif' },
	{ label: "Cormorant Garamond", value: '"Cormorant Garamond", Georgia, serif' },
	{
		label: "Great Vibes (Script)",
		value: '"Great Vibes", "Brush Script MT", cursive',
	},
	{ label: "Pacifico (Brush)", value: '"Pacifico", cursive' },
	{ label: "Montserrat", value: '"Montserrat", sans-serif' },
	{ label: "Bebas Neue (Display)", value: '"Bebas Neue", Impact, sans-serif' },
	{
		label: "Courier Prime (Film)",
		value: '"Courier Prime", "Courier New", monospace',
	},
] as const;

export const STORAGE_KEY = "photobooth.templates";
export const CUSTOM_PREFIX = "custom:";

export const sizeOf = (orientation: Template["orientation"]) =>
	orientation === "landscape"
		? { width: 1800, height: 1200 }
		: { width: 1200, height: 1800 };

export function normalizeTemplate(template: Template): Template {
	const frameImage = template.frameImage ?? template.backgroundImage;
	return {
		...template,
		frameImage,
		backgroundImage: undefined,
		framePresetId: template.framePresetId ?? (frameImage ? "none" : "clean-mat"),
		frameDepth: template.frameDepth ?? "deep",
		ornaments: Array.isArray(template.ornaments) ? template.ornaments : [],
		texts: Array.isArray(template.texts) ? template.texts : [],
	};
}

export function loadTemplates(): Template[] {
	try {
		const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
		return Array.isArray(parsed) ? parsed.map(normalizeTemplate) : [];
	} catch {
		return [];
	}
}

export function templateToLayout(template: Template): ResolvedLayout {
	const normalized = normalizeTemplate(template);
	return {
		id: CUSTOM_PREFIX + normalized.id,
		label: normalized.name,
		orientation: normalized.orientation,
		...sizeOf(normalized.orientation),
		count: normalized.slots.length,
		cells: normalized.slots.map(({ x, y, w, h }) => ({ x, y, w, h })),
		background: normalized.background,
		frameImage: normalized.frameImage,
		framePresetId: normalized.framePresetId,
		frameDepth: normalized.frameDepth,
		ornaments: normalized.ornaments,
		texts: normalized.texts,
	};
}

export function resolveLayout(id: string): ResolvedLayout | undefined {
	if (id.startsWith(CUSTOM_PREFIX)) {
		const template = loadTemplates().find(
			(item) => CUSTOM_PREFIX + item.id === id,
		);
		return template && template.slots.length > 0
			? templateToLayout(template)
			: undefined;
	}
	return findLayout(id);
}
