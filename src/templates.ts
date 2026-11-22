import { findLayout } from "./print-options.mjs";

export type Slot = { id: string; x: number; y: number; w: number; h: number };
export type Template = {
	id: string;
	name: string;
	orientation: "landscape" | "portrait";
	background: string;
	backgroundImage?: string;
	slots: Slot[];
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
};

export const STORAGE_KEY = "photobooth.templates";
export const CUSTOM_PREFIX = "custom:";

export const sizeOf = (orientation: Template["orientation"]) =>
	orientation === "landscape"
		? { width: 1800, height: 1200 }
		: { width: 1200, height: 1800 };

export function loadTemplates(): Template[] {
	try {
		const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
		return Array.isArray(parsed) ? parsed : [];
	} catch {
		return [];
	}
}

export function templateToLayout(template: Template): ResolvedLayout {
	return {
		id: CUSTOM_PREFIX + template.id,
		label: template.name,
		orientation: template.orientation,
		...sizeOf(template.orientation),
		count: template.slots.length,
		cells: template.slots.map(({ x, y, w, h }) => ({ x, y, w, h })),
		background: template.background,
		backgroundImage: template.backgroundImage,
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
