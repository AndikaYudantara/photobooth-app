import { useEffect, useMemo, useRef, useState } from "react";
import {
	Group,
	Image as KonvaImage,
	Layer,
	Rect,
	Stage,
	Text,
	Transformer,
} from "react-konva";
import type Konva from "konva";
import {
	AlignCenter,
	AlignLeft,
	AlignRight,
	Bold,
	Copy,
	Frame,
	ImagePlus,
	Italic,
	Layers,
	Plus,
	Save,
	Sparkles,
	Sticker,
	Trash2,
	Type,
	Upload,
	X,
} from "lucide-react";
import {
	FRAME_PRESETS,
	STARTER_PRESETS,
	buildFrameDataUrl,
	type FramePreset,
	type StarterPreset,
} from "./frame-presets";
import { depthShadowSpec, prepareFrameSource } from "./frame-render";
import {
	ORNAMENT_CATEGORIES,
	ORNAMENT_PRESETS,
	resolveOrnamentSrc,
	type OrnamentCategory,
	type OrnamentPreset,
} from "./ornaments";
import { LAYOUTS } from "./print-options.mjs";
import {
	FONT_OPTIONS,
	STORAGE_KEY,
	loadTemplates,
	normalizeTemplate,
	sizeOf,
	type FrameDepth,
	type OrnamentItem,
	type Slot,
	type Template,
	type TextItem,
} from "./templates";

const MIN_SIZE = 80;
const MIN_ORNAMENT = 40;
const SNAP = 10;

const TEXT_SWATCHES = [
	"#252923",
	"#ffffff",
	"#c99f47",
	"#d66b50",
	"#b85b79",
	"#3f4f3c",
	"#182338",
	"#69f3ff",
];

type EditorTab = "presets" | "frames" | "ornaments" | "text";
type Selection =
	| { kind: "slot"; id: string }
	| { kind: "ornament"; id: string }
	| { kind: "text"; id: string }
	| null;

const uid = () => Math.random().toString(36).slice(2, 10);

const imageCache = new Map<string, HTMLImageElement>();

function useLoadedImage(src?: string | null): HTMLImageElement | null {
	const [image, setImage] = useState<HTMLImageElement | null>(() =>
		src ? (imageCache.get(src) ?? null) : null,
	);
	useEffect(() => {
		if (!src) {
			setImage(null);
			return;
		}
		const cached = imageCache.get(src);
		if (cached && cached.complete) {
			setImage(cached);
			return;
		}
		let active = true;
		const img = new window.Image();
		img.onload = () => {
			imageCache.set(src, img);
			if (active) setImage(img);
		};
		img.src = src;
		return () => {
			active = false;
		};
	}, [src]);
	return image;
}

function fromLayout(layoutId: string): Template {
	const layout = LAYOUTS.find((item) => item.id === layoutId) ?? LAYOUTS[0];
	return normalizeTemplate({
		id: uid(),
		name: `Custom ${layout.label}`,
		orientation: layout.orientation as Template["orientation"],
		background: "#ffffff",
		framePresetId: "clean-mat",
		frameDepth: "deep",
		slots: layout.cells.map((cell) => ({ id: uid(), ...cell })),
		ornaments: [],
		texts: [],
	});
}

function fromStarterPreset(preset: StarterPreset): Template {
	return normalizeTemplate({
		id: uid(),
		name: preset.name,
		orientation: preset.orientation,
		background: preset.background,
		framePresetId: preset.framePresetId,
		frameDepth: preset.frameDepth,
		slots: preset.slots.map((slot) => ({ id: uid(), ...slot })),
		ornaments: preset.ornaments.map((item) => ({ id: uid(), ...item })),
		texts: preset.texts.map((item) => ({ id: uid(), ...item })),
	});
}

function OrnamentCanvasNode({
	item,
	depth,
	scale,
	canvasWidth,
	canvasHeight,
	registerNode,
	onSelect,
	onChange,
}: {
	item: OrnamentItem;
	depth: FrameDepth;
	scale: number;
	canvasWidth: number;
	canvasHeight: number;
	registerNode: (key: string, node: Konva.Node | null) => void;
	onSelect: () => void;
	onChange: (patch: Partial<OrnamentItem>) => void;
}) {
	const src = resolveOrnamentSrc(item);
	const img = useLoadedImage(src);
	if (!img) return null;
	return (
		<KonvaImage
			ref={(node) => registerNode(`ornament:${item.id}`, node)}
			image={img}
			x={item.x}
			y={item.y}
			width={item.w}
			height={item.h}
			rotation={item.rotation}
			opacity={item.opacity ?? 1}
			shadowColor="rgba(0, 0, 0, 0.28)"
			shadowBlur={depth === "deep" ? 14 : depth === "soft" ? 8 : 0}
			shadowOffsetX={depth === "none" ? 0 : 3}
			shadowOffsetY={depth === "none" ? 0 : 5}
			shadowEnabled={depth !== "none"}
			draggable
			onMouseDown={onSelect}
			onTouchStart={onSelect}
			dragBoundFunc={(pos) => ({
				x: Math.min(
					Math.max(pos.x, -item.w * 0.5 * scale),
					(canvasWidth - item.w * 0.2) * scale,
				),
				y: Math.min(
					Math.max(pos.y, -item.h * 0.5 * scale),
					(canvasHeight - item.h * 0.2) * scale,
				),
			})}
			onDragEnd={(event) =>
				onChange({
					x: Math.round(event.target.x()),
					y: Math.round(event.target.y()),
				})
			}
			onTransformEnd={(event) => {
				const node = event.target;
				const w = Math.max(MIN_ORNAMENT, Math.round(node.width() * node.scaleX()));
				const h = Math.max(MIN_ORNAMENT, Math.round(node.height() * node.scaleY()));
				node.scaleX(1);
				node.scaleY(1);
				onChange({
					x: Math.round(node.x()),
					y: Math.round(node.y()),
					w,
					h,
					rotation: Math.round(node.rotation()),
				});
			}}
		/>
	);
}

function TextCanvasNode({
	item,
	registerNode,
	onSelect,
	onDoubleClick,
	onChange,
}: {
	item: TextItem;
	registerNode: (key: string, node: Konva.Node | null) => void;
	onSelect: () => void;
	onDoubleClick: () => void;
	onChange: (patch: Partial<TextItem>) => void;
}) {
	const fontStyleStr =
		item.fontWeight === "bold" && item.fontStyle === "italic"
			? "bold italic"
			: item.fontWeight === "bold"
				? "bold"
				: item.fontStyle === "italic"
					? "italic"
					: "normal";

	const lineCount = Math.max(1, item.text.split(/\r?\n/).length);
	const approxHeight = lineCount * item.fontSize * 1.2;
	const padX = Math.max(16, item.fontSize * 0.35);
	const padY = Math.max(10, item.fontSize * 0.2);

	return (
		<Group
			ref={(node) => registerNode(`text:${item.id}`, node)}
			x={item.x}
			y={item.y}
			width={item.w}
			height={approxHeight}
			rotation={item.rotation}
			draggable
			onMouseDown={onSelect}
			onTouchStart={onSelect}
			onDblClick={onDoubleClick}
			onDblTap={onDoubleClick}
			onDragEnd={(event) =>
				onChange({
					x: Math.round(event.target.x()),
					y: Math.round(event.target.y()),
				})
			}
			onTransformEnd={(event) => {
				const node = event.target;
				const sx = node.scaleX();
				const sy = node.scaleY();
				node.scaleX(1);
				node.scaleY(1);
				const nextW = Math.max(100, Math.round(item.w * sx));
				const nextFont =
					Math.abs(sy - 1) > 0.02
						? Math.max(16, Math.min(240, Math.round(item.fontSize * sy)))
						: item.fontSize;
				onChange({
					x: Math.round(node.x()),
					y: Math.round(node.y()),
					w: nextW,
					fontSize: nextFont,
					rotation: Math.round(node.rotation()),
				});
			}}>
			{item.backgroundColor && (
				<Rect
					x={-padX * 0.25}
					y={-padY * 0.5}
					width={item.w + padX * 0.5}
					height={approxHeight + padY}
					cornerRadius={Math.min(24, item.fontSize * 0.4)}
					fill={item.backgroundColor}
				/>
			)}
			<Text
				x={0}
				y={0}
				width={item.w}
				text={item.text || "Double-click or double-tap to edit"}
				fontSize={item.fontSize}
				fontFamily={item.fontFamily}
				fontStyle={fontStyleStr}
				fill={item.color}
				align={item.align}
				lineHeight={1.2}
				letterSpacing={item.letterSpacing}
				stroke={
					item.strokeWidth && item.strokeWidth > 0 ? item.strokeColor : undefined
				}
				strokeWidth={
					item.strokeWidth && item.strokeWidth > 0 ? item.strokeWidth : 0
				}
				fillAfterStrokeEnabled
				shadowColor="rgba(0, 0, 0, 0.45)"
				shadowBlur={item.shadow ? Math.max(8, item.fontSize * 0.16) : 0}
				shadowOffsetX={item.shadow ? 2 : 0}
				shadowOffsetY={item.shadow ? 4 : 0}
				shadowEnabled={!!item.shadow}
			/>
		</Group>
	);
}

function FramePresetThumb({
	preset,
	active,
	onClick,
}: {
	preset: FramePreset;
	active: boolean;
	onClick: () => void;
}) {
	const previewHref = useMemo(
		() =>
			buildFrameDataUrl(
				preset.id,
				360,
				240,
				[
					{ x: 24, y: 24, w: 148, h: 192 },
					{ x: 188, y: 24, w: 148, h: 192 },
				],
				preset.defaultBackground,
				preset.defaultDepth,
			),
		[preset],
	);
	return (
		<button
			type="button"
			className={`frame-preset-card ${active ? "active" : ""}`}
			onClick={onClick}
			title={preset.description}>
			<div
				className="frame-preset-thumb"
				style={{ background: preset.defaultBackground }}>
				<svg viewBox="0 0 360 240">
					<rect width="360" height="240" fill={preset.defaultBackground} />
					<rect x="24" y="24" width="148" height="192" fill="#9fb09a" />
					<rect x="188" y="24" width="148" height="192" fill="#b4c2af" />
					{previewHref && (
						<image
							href={previewHref}
							width="360"
							height="240"
							preserveAspectRatio="none"
						/>
					)}
				</svg>
			</div>
			<span>{preset.name}</span>
		</button>
	);
}

function StarterPresetCard({
	preset,
	onClick,
}: {
	preset: StarterPreset;
	onClick: () => void;
}) {
	const { width, height } = sizeOf(preset.orientation);
	const previewHref = useMemo(
		() =>
			buildFrameDataUrl(
				preset.framePresetId,
				width,
				height,
				preset.slots,
				preset.background,
				preset.frameDepth,
			),
		[preset, width, height],
	);
	return (
		<button
			type="button"
			className="starter-preset-card"
			onClick={onClick}>
			<div className="starter-preset-preview">
				<svg
					viewBox={`0 0 ${width} ${height}`}
					style={{ aspectRatio: `${width} / ${height}` }}>
					<rect width={width} height={height} fill={preset.background} />
					{preset.slots.map((slot, idx) => (
						<rect
							key={idx}
							x={slot.x}
							y={slot.y}
							width={slot.w}
							height={slot.h}
							fill="#a4b49f"
						/>
					))}
					{previewHref && (
						<image
							href={previewHref}
							width={width}
							height={height}
							preserveAspectRatio="none"
						/>
					)}
					{preset.ornaments.map((orn, idx) => {
						const src = resolveOrnamentSrc({ id: String(idx), ...orn });
						if (!src) return null;
						return (
							<image
								key={idx}
								href={src}
								x={orn.x}
								y={orn.y}
								width={orn.w}
								height={orn.h}
								opacity={orn.opacity ?? 1}
							/>
						);
					})}
				</svg>
			</div>
			<strong>{preset.name}</strong>
			<small>{preset.tag}</small>
		</button>
	);
}

export function TemplateEditor() {
	const [saved, setSaved] = useState<Template[]>(loadTemplates);
	const [template, setTemplate] = useState<Template>(() =>
		fromStarterPreset(STARTER_PRESETS[0]),
	);
	const [activeTab, setActiveTab] = useState<EditorTab>("presets");
	const [ornamentCategory, setOrnamentCategory] = useState<
		"all" | OrnamentCategory
	>("all");
	const [selection, setSelection] = useState<Selection>(null);
	const [notice, setNotice] = useState("");
	const [touchscreen, setTouchscreen] = useState(
		() => window.matchMedia("(any-pointer: coarse)").matches,
	);
	const holder = useRef<HTMLDivElement>(null);
	const textInputRef = useRef<HTMLTextAreaElement>(null);
	const layerRef = useRef<Konva.Layer>(null);
	const [available, setAvailable] = useState({ width: 560, height: 420 });
	const transformer = useRef<Konva.Transformer>(null);
	const nodes = useRef(new Map<string, Konva.Node>());

	const size = sizeOf(template.orientation);
	const depth: FrameDepth = template.frameDepth ?? "deep";
	const ornaments = template.ornaments ?? [];
	const texts = template.texts ?? [];
	const scale = Math.min(
		available.width / size.width,
		available.height / size.height,
	);

	const registerNode = (key: string, node: Konva.Node | null) => {
		if (node) nodes.current.set(key, node);
		else nodes.current.delete(key);
	};

	useEffect(() => {
		const media = window.matchMedia("(any-pointer: coarse)");
		const update = () => setTouchscreen(media.matches);
		media.addEventListener("change", update);
		return () => media.removeEventListener("change", update);
	}, []);

	useEffect(() => {
		const element = holder.current;
		if (!element) return;
		const observer = new ResizeObserver(([entry]) =>
			setAvailable({
				width: Math.max(entry.contentRect.width - 16, 200),
				height: Math.max(entry.contentRect.height - 16, 200),
			}),
		);
		observer.observe(element);
		return () => observer.disconnect();
	}, []);

	// Ensure newly selected web fonts redraw Konva canvas cleanly once loaded
	useEffect(() => {
		if (!document.fonts) return;
		const families = Array.from(new Set(texts.map((item) => item.fontFamily)));
		if (families.length === 0) return;
		void Promise.all(
			families.map((family) =>
				document.fonts.load(`36px ${family}`).catch(() => undefined),
			),
		).then(() => {
			layerRef.current?.batchDraw();
		});
	}, [texts]);

	const selectedKey = selection ? `${selection.kind}:${selection.id}` : "";
	useEffect(() => {
		const node = selectedKey ? nodes.current.get(selectedKey) : undefined;
		transformer.current?.nodes(node ? [node] : []);
		transformer.current?.getLayer()?.batchDraw();
	}, [selectedKey, template.slots, ornaments, texts]);

	useEffect(() => {
		function onKey(event: KeyboardEvent) {
			const target = event.target as HTMLElement;
			if (["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName)) return;
			if (event.key === "Delete" || event.key === "Backspace") removeSelected();
		}
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	});

	// Built-in SVG frame preset overlay (with transparent cutouts for slots)
	const presetFrameUrl = useMemo(
		() =>
			template.framePresetId && template.framePresetId !== "none"
				? buildFrameDataUrl(
						template.framePresetId,
						size.width,
						size.height,
						template.slots,
						template.background,
						depth,
					)
				: null,
		[
			template.framePresetId,
			size.width,
			size.height,
			template.slots,
			template.background,
			depth,
		],
	);
	const presetFrameImage = useLoadedImage(presetFrameUrl);

	// Custom uploaded frame PNG (processed so opaque images still reveal photos behind)
	const customFrameBitmap = useLoadedImage(
		template.frameImage ?? template.backgroundImage,
	);
	const preparedCustomFrame = useMemo(() => {
		if (!customFrameBitmap) return null;
		return prepareFrameSource(
			customFrameBitmap,
			size.width,
			size.height,
			template.slots,
		);
	}, [customFrameBitmap, size.width, size.height, template.slots]);

	const customTransparentOverlay =
		preparedCustomFrame !== null && !preparedCustomFrame.opaqueCutout;

	async function uploadFramePng(file: File | undefined) {
		if (!file) return;
		if (file.type !== "image/png") {
			setNotice("Frame image must be a PNG file (transparent cutouts supported).");
			return;
		}
		try {
			const bitmap = await createImageBitmap(file);
			const canvas = document.createElement("canvas");
			canvas.width = size.width;
			canvas.height = size.height;
			canvas.getContext("2d")?.drawImage(bitmap, 0, 0, size.width, size.height);
			const note =
				Math.abs(bitmap.width / bitmap.height - size.width / size.height) > 0.01
					? ` Image ratio differs from ${size.width}x${size.height}; it was stretched to fit.`
					: "";
			bitmap.close();
			setTemplate((current) => ({
				...current,
				frameImage: canvas.toDataURL("image/png"),
				backgroundImage: undefined,
				framePresetId: "none",
			}));
			setNotice(`Frame PNG loaded in front of photos.${note}`);
		} catch {
			setNotice("That PNG could not be read.");
		}
	}

	async function uploadCustomOrnament(file: File | undefined) {
		if (!file) return;
		if (!file.type.startsWith("image/")) {
			setNotice("Please choose an image file (PNG recommended).");
			return;
		}
		try {
			const bitmap = await createImageBitmap(file);
			const maxDim = 480;
			const ratio = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
			const cw = Math.max(40, Math.round(bitmap.width * ratio));
			const ch = Math.max(40, Math.round(bitmap.height * ratio));
			const canvas = document.createElement("canvas");
			canvas.width = cw;
			canvas.height = ch;
			canvas.getContext("2d")?.drawImage(bitmap, 0, 0, cw, ch);
			bitmap.close();
			const src = canvas.toDataURL("image/png");
			const displayScale = Math.min(1, 260 / Math.max(cw, ch));
			const w = Math.round(cw * displayScale);
			const h = Math.round(ch * displayScale);
			const next: OrnamentItem = {
				id: uid(),
				src,
				x: Math.round((size.width - w) / 2),
				y: Math.round((size.height - h) / 2),
				w,
				h,
				rotation: 0,
				opacity: 1,
			};
			setTemplate((current) => ({
				...current,
				ornaments: [...(current.ornaments ?? []), next],
			}));
			setSelection({ kind: "ornament", id: next.id });
			setNotice("Custom ornament added.");
		} catch {
			setNotice("That ornament image could not be read.");
		}
	}

	const selectedSlot = useMemo(
		() =>
			selection?.kind === "slot"
				? template.slots.find((slot) => slot.id === selection.id)
				: undefined,
		[template.slots, selection],
	);
	const selectedOrnament = useMemo(
		() =>
			selection?.kind === "ornament"
				? ornaments.find((item) => item.id === selection.id)
				: undefined,
		[ornaments, selection],
	);
	const selectedText = useMemo(
		() =>
			selection?.kind === "text"
				? texts.find((item) => item.id === selection.id)
				: undefined,
		[texts, selection],
	);

	function patchSlot(id: string, patch: Partial<Slot>) {
		setTemplate((current) => ({
			...current,
			slots: current.slots.map((slot) =>
				slot.id === id ? { ...slot, ...patch } : slot,
			),
		}));
	}

	function patchOrnament(id: string, patch: Partial<OrnamentItem>) {
		setTemplate((current) => ({
			...current,
			ornaments: (current.ornaments ?? []).map((item) =>
				item.id === id ? { ...item, ...patch } : item,
			),
		}));
	}

	function patchText(id: string, patch: Partial<TextItem>) {
		setTemplate((current) => ({
			...current,
			texts: (current.texts ?? []).map((item) =>
				item.id === id ? { ...item, ...patch } : item,
			),
		}));
	}

	function addSlot(copy?: Slot) {
		const slot: Slot = copy
			? { ...copy, id: uid(), x: copy.x + 40, y: copy.y + 40 }
			: {
					id: uid(),
					x: size.width / 2 - 220,
					y: size.height / 2 - 160,
					w: 440,
					h: 320,
				};
		slot.x = Math.min(slot.x, size.width - slot.w);
		slot.y = Math.min(slot.y, size.height - slot.h);
		setTemplate((current) => ({ ...current, slots: [...current.slots, slot] }));
		setSelection({ kind: "slot", id: slot.id });
	}

	function addOrnamentPreset(preset: OrnamentPreset) {
		const item: OrnamentItem = {
			id: uid(),
			presetId: preset.id,
			x: Math.round((size.width - preset.defaultW) / 2),
			y: Math.round((size.height - preset.defaultH) / 2),
			w: preset.defaultW,
			h: preset.defaultH,
			rotation: 0,
			opacity: 1,
		};
		setTemplate((current) => ({
			...current,
			ornaments: [...(current.ornaments ?? []), item],
		}));
		setSelection({ kind: "ornament", id: item.id });
	}

	function addTextPreset(kind: "heading" | "script" | "date" | "badge") {
		const isDark =
			template.background.toLowerCase().startsWith("#1") ||
			template.background.toLowerCase().startsWith("#0");
		const ink = isDark ? "#f6f2e8" : "#252923";
		const base: Record<typeof kind, Omit<TextItem, "id">> = {
			heading: {
				text: "OUR CELEBRATION",
				x: Math.round(size.width * 0.15),
				y: Math.round(size.height - 170),
				w: Math.round(size.width * 0.7),
				fontSize: 64,
				fontFamily: FONT_OPTIONS[1].value,
				fontWeight: "normal",
				fontStyle: "normal",
				color: ink,
				align: "center",
				letterSpacing: 6,
				rotation: 0,
				shadow: isDark,
			},
			script: {
				text: "Best Memories",
				x: Math.round(size.width * 0.18),
				y: Math.round(size.height - 190),
				w: Math.round(size.width * 0.64),
				fontSize: 82,
				fontFamily: FONT_OPTIONS[4].value,
				fontWeight: "normal",
				fontStyle: "normal",
				color: isDark ? "#f3d582" : "#7b5e28",
				align: "center",
				letterSpacing: 2,
				rotation: 0,
			},
			date: {
				text: "2026 · 11 · 23  ·  PHOTOBOOTH",
				x: Math.round(size.width * 0.15),
				y: Math.round(size.height - 105),
				w: Math.round(size.width * 0.7),
				fontSize: 28,
				fontFamily: FONT_OPTIONS[8].value,
				fontWeight: "bold",
				fontStyle: "normal",
				color: isDark ? "#e6a64d" : "#6c7267",
				align: "center",
				letterSpacing: 5,
				rotation: 0,
			},
			badge: {
				text: "PHOTOBOOTH LIVE",
				x: Math.round(size.width * 0.28),
				y: Math.round(size.height - 135),
				w: Math.round(size.width * 0.44),
				fontSize: 34,
				fontFamily: FONT_OPTIONS[6].value,
				fontWeight: "bold",
				fontStyle: "normal",
				color: "#ffffff",
				align: "center",
				letterSpacing: 5,
				rotation: 0,
				backgroundColor: "#d66b50",
			},
		};
		const next: TextItem = { id: uid(), ...base[kind] };
		setTemplate((current) => ({
			...current,
			texts: [...(current.texts ?? []), next],
		}));
		setSelection({ kind: "text", id: next.id });
		setActiveTab("text");
		setTimeout(() => textInputRef.current?.focus(), 0);
	}

	function duplicateSelected() {
		if (!selection) return;
		if (selection.kind === "slot" && selectedSlot) {
			addSlot(selectedSlot);
		} else if (selection.kind === "ornament" && selectedOrnament) {
			const copy: OrnamentItem = {
				...selectedOrnament,
				id: uid(),
				x: Math.min(selectedOrnament.x + 36, size.width - 40),
				y: Math.min(selectedOrnament.y + 36, size.height - 40),
			};
			setTemplate((current) => ({
				...current,
				ornaments: [...(current.ornaments ?? []), copy],
			}));
			setSelection({ kind: "ornament", id: copy.id });
		} else if (selection.kind === "text" && selectedText) {
			const copy: TextItem = {
				...selectedText,
				id: uid(),
				x: Math.min(selectedText.x + 30, size.width - 100),
				y: Math.min(selectedText.y + 44, size.height - 60),
			};
			setTemplate((current) => ({
				...current,
				texts: [...(current.texts ?? []), copy],
			}));
			setSelection({ kind: "text", id: copy.id });
		}
	}

	function removeSelected() {
		if (!selection) return;
		if (selection.kind === "slot") {
			setTemplate((current) => ({
				...current,
				slots: current.slots.filter((slot) => slot.id !== selection.id),
			}));
		} else if (selection.kind === "ornament") {
			setTemplate((current) => ({
				...current,
				ornaments: (current.ornaments ?? []).filter(
					(item) => item.id !== selection.id,
				),
			}));
		} else if (selection.kind === "text") {
			setTemplate((current) => ({
				...current,
				texts: (current.texts ?? []).filter((item) => item.id !== selection.id),
			}));
		}
		setSelection(null);
	}

	function changeOrientation(orientation: Template["orientation"]) {
		if (orientation === template.orientation) return;
		const from = sizeOf(template.orientation);
		const to = sizeOf(orientation);
		const fx = to.width / from.width;
		const fy = to.height / from.height;
		setTemplate((current) => ({
			...current,
			orientation,
			frameImage: undefined,
			backgroundImage: undefined,
			slots: current.slots.map((slot) => ({
				...slot,
				x: Math.round(slot.x * fx),
				y: Math.round(slot.y * fy),
				w: Math.round(slot.w * fx),
				h: Math.round(slot.h * fy),
			})),
			ornaments: (current.ornaments ?? []).map((item) => ({
				...item,
				x: Math.round(item.x * fx),
				y: Math.round(item.y * fy),
			})),
			texts: (current.texts ?? []).map((item) => ({
				...item,
				x: Math.round(item.x * fx),
				y: Math.round(item.y * fy),
				w: Math.max(120, Math.round(item.w * fx)),
			})),
		}));
	}

	function applyFramePreset(preset: FramePreset) {
		setTemplate((current) => ({
			...current,
			framePresetId: preset.id,
			frameImage: undefined,
			backgroundImage: undefined,
			background: preset.defaultBackground,
			frameDepth:
				current.frameDepth === "none" && preset.defaultDepth !== "none"
					? preset.defaultDepth
					: current.frameDepth ?? preset.defaultDepth,
		}));
		setNotice(`Applied "${preset.name}" frame.`);
	}

	function persist(next: Template[]): boolean {
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
		} catch {
			setNotice(
				"Storage is full. Remove a template or use a smaller frame image.",
			);
			return false;
		}
		setSaved(next);
		return true;
	}

	function save() {
		const name = template.name.trim() || "Untitled template";
		if (template.slots.length === 0) {
			setNotice("Add at least one photo slot before saving.");
			return;
		}
		const next = normalizeTemplate({ ...template, name });
		if (
			persist(
				saved.some((item) => item.id === next.id)
					? saved.map((item) => (item.id === next.id ? next : item))
					: [...saved, next],
			)
		) {
			setTemplate(next);
			setNotice(`Saved "${name}".`);
		}
	}

	function snap(value: number) {
		return Math.round(value / SNAP) * SNAP;
	}

	const filteredOrnaments = useMemo(
		() =>
			ornamentCategory === "all"
				? ORNAMENT_PRESETS
				: ORNAMENT_PRESETS.filter((item) => item.category === ornamentCategory),
		[ornamentCategory],
	);

	const shadowSpec = depthShadowSpec(depth);

	const statusText = useMemo(() => {
		if (notice) return notice;
		if (selectedSlot) {
			return `Photo ${template.slots.indexOf(selectedSlot) + 1} (behind frame): ${selectedSlot.w}x${selectedSlot.h} px at ${selectedSlot.x}, ${selectedSlot.y}`;
		}
		if (selectedOrnament) {
			return `Ornament: ${selectedOrnament.w}x${selectedOrnament.h} px · ${selectedOrnament.rotation}°`;
		}
		if (selectedText) {
			return `Text: ${selectedText.fontSize}px · double-click or double-tap on canvas, or edit in the Text panel`;
		}
		return `${template.slots.length} photo(s) · ${ornaments.length} ornament(s) · ${texts.length} text layer(s) (${size.width}x${size.height} px, 4R)`;
	}, [
		notice,
		selectedSlot,
		selectedOrnament,
		selectedText,
		template.slots,
		ornaments.length,
		texts.length,
		size.width,
		size.height,
	]);

	return (
		<div className="template-editor">
			<div className="template-toolbar">
				<label>
					NAME
					<input
						value={template.name}
						maxLength={60}
						onChange={(event) =>
							setTemplate({ ...template, name: event.target.value })
						}
					/>
				</label>
				<label>
					ORIENTATION
					<select
						value={template.orientation}
						onChange={(event) =>
							changeOrientation(event.target.value as Template["orientation"])
						}>
						<option value="landscape">Landscape 6x4</option>
						<option value="portrait">Portrait 4x6</option>
					</select>
				</label>
				<label>
					3D DEPTH
					<select
						value={depth}
						onChange={(event) =>
							setTemplate({
								...template,
								frameDepth: event.target.value as FrameDepth,
							})
						}>
						<option value="deep">Deep 3D Frame</option>
						<option value="soft">Soft 3D Frame</option>
						<option value="none">Flat (Off)</option>
					</select>
				</label>
				<div className="template-buttons">
					<button
						type="button"
						className="secondary-button"
						onClick={() => addSlot()}>
						<Plus size={15} /> Photo
					</button>
					<button
						type="button"
						className="secondary-button"
						onClick={() => addTextPreset("heading")}>
						<Type size={15} /> Text
					</button>
					<button
						type="button"
						className="secondary-button"
						disabled={!selection}
						onClick={duplicateSelected}>
						<Copy size={15} /> Duplicate
					</button>
					<button
						type="button"
						className="secondary-button"
						disabled={!selection}
						onClick={removeSelected}>
						<Trash2 size={15} /> Delete
					</button>
					<button
						type="button"
						className="secondary-button save-template"
						onClick={save}>
						<Save size={15} /> Save
					</button>
				</div>
			</div>

			<div className="template-workspace">
				<aside className="template-sidebar" aria-label="Template tools">
					<div className="template-sidebar-tabs" role="tablist">
						<button
							type="button"
							role="tab"
							aria-selected={activeTab === "presets"}
							className={activeTab === "presets" ? "active" : ""}
							onClick={() => setActiveTab("presets")}>
							<Sparkles size={14} /> Presets
						</button>
						<button
							type="button"
							role="tab"
							aria-selected={activeTab === "frames"}
							className={activeTab === "frames" ? "active" : ""}
							onClick={() => setActiveTab("frames")}>
							<Frame size={14} /> Frames
						</button>
						<button
							type="button"
							role="tab"
							aria-selected={activeTab === "ornaments"}
							className={activeTab === "ornaments" ? "active" : ""}
							onClick={() => setActiveTab("ornaments")}>
							<Sticker size={14} /> Ornaments
						</button>
						<button
							type="button"
							role="tab"
							aria-selected={activeTab === "text"}
							className={activeTab === "text" ? "active" : ""}
							onClick={() => setActiveTab("text")}>
							<Type size={14} /> Text
						</button>
					</div>

					<div className="template-sidebar-body">
						{activeTab === "presets" && (
							<div className="sidebar-section">
								<p className="sidebar-caption">
									Start from a ready-made 3D photobooth template — customize
									frame, ornaments, and text freely.
								</p>
								<div className="starter-preset-grid">
									{STARTER_PRESETS.map((preset) => (
										<StarterPresetCard
											key={preset.id}
											preset={preset}
											onClick={() => {
												setTemplate(fromStarterPreset(preset));
												setSelection(null);
												setNotice(`Loaded "${preset.name}" preset.`);
											}}
										/>
									))}
								</div>
								<div className="sidebar-subhead">BLANK GRID LAYOUTS</div>
								<div className="blank-layout-pills">
									{LAYOUTS.map((layout) => (
										<button
											type="button"
											key={layout.id}
											className="pill-button"
											onClick={() => {
												setTemplate(fromLayout(layout.id));
												setSelection(null);
												setNotice(`Started blank ${layout.label} layout.`);
											}}>
											{layout.label} ({layout.orientation === "landscape" ? "6x4" : "4x6"})
										</button>
									))}
								</div>
							</div>
						)}

						{activeTab === "frames" && (
							<div className="sidebar-section">
								<div className="frame-controls-row">
									<label className="compact-field">
										FRAME COLOR
										<input
											type="color"
											value={template.background}
											onChange={(event) =>
												setTemplate({
													...template,
													background: event.target.value,
												})
											}
										/>
									</label>
									<div className="template-bg-image">
										<label className="secondary-button upload-label">
											<ImagePlus size={14} /> Frame PNG
											<input
												type="file"
												accept="image/png"
												hidden
												onChange={(event) => {
													void uploadFramePng(event.target.files?.[0]);
													event.target.value = "";
												}}
											/>
										</label>
										{(template.frameImage ?? template.backgroundImage) && (
											<button
												type="button"
												className="secondary-button"
												title="Remove custom frame PNG"
												onClick={() =>
													setTemplate((current) => ({
														...current,
														frameImage: undefined,
														backgroundImage: undefined,
														framePresetId: "clean-mat",
													}))
												}>
												<X size={14} />
											</button>
										)}
									</div>
								</div>
								<p className="sidebar-caption">
									Photos sit <strong>behind</strong> the frame with 3D recessed
									shadows so borders and ornaments overlap naturally.
								</p>
								<div className="frame-preset-grid">
									{FRAME_PRESETS.map((preset) => (
										<FramePresetThumb
											key={preset.id}
											preset={preset}
											active={
												!template.frameImage &&
												!template.backgroundImage &&
												(template.framePresetId ?? "clean-mat") === preset.id
											}
											onClick={() => applyFramePreset(preset)}
										/>
									))}
								</div>
							</div>
						)}

						{activeTab === "ornaments" && (
							<div className="sidebar-section">
								{selectedOrnament && (
									<div className="inspector-card">
										<div className="inspector-title">
											<Layers size={13} /> Selected Ornament
										</div>
										<label className="range-field">
											<span>
												Opacity {Math.round((selectedOrnament.opacity ?? 1) * 100)}%
											</span>
											<input
												type="range"
												min={0.15}
												max={1}
												step={0.05}
												value={selectedOrnament.opacity ?? 1}
												onChange={(event) =>
													patchOrnament(selectedOrnament.id, {
														opacity: Number(event.target.value),
													})
												}
											/>
										</label>
										<label className="range-field">
											<span>Rotation {selectedOrnament.rotation}°</span>
											<input
												type="range"
												min={-180}
												max={180}
												step={1}
												value={selectedOrnament.rotation}
												onChange={(event) =>
													patchOrnament(selectedOrnament.id, {
														rotation: Number(event.target.value),
													})
												}
											/>
										</label>
									</div>
								)}
								<div className="ornament-top-actions">
									<label className="secondary-button upload-label full-width">
										<Upload size={14} /> Upload Custom PNG Ornament
										<input
											type="file"
											accept="image/png,image/webp,image/svg+xml"
											hidden
											onChange={(event) => {
												void uploadCustomOrnament(event.target.files?.[0]);
												event.target.value = "";
											}}
										/>
									</label>
								</div>
								<div className="category-pills">
									{ORNAMENT_CATEGORIES.map((cat) => (
										<button
											type="button"
											key={cat.id}
											className={`pill-button ${ornamentCategory === cat.id ? "active" : ""}`}
											onClick={() => setOrnamentCategory(cat.id)}>
											{cat.label}
										</button>
									))}
								</div>
								<div className="ornament-grid">
									{filteredOrnaments.map((preset) => (
										<button
											type="button"
											key={preset.id}
											className="ornament-card"
											title={`Add ${preset.name}`}
											onClick={() => addOrnamentPreset(preset)}>
											<img src={preset.dataUrl} alt={preset.name} />
											<span>{preset.name}</span>
										</button>
									))}
								</div>
							</div>
						)}

						{activeTab === "text" && (
							<div className="sidebar-section">
								<div className="text-quick-add">
									<button
										type="button"
										className="pill-button"
										onClick={() => addTextPreset("heading")}>
										+ Heading
									</button>
									<button
										type="button"
										className="pill-button"
										onClick={() => addTextPreset("script")}>
										+ Script
									</button>
									<button
										type="button"
										className="pill-button"
										onClick={() => addTextPreset("date")}>
										+ Date Stamp
									</button>
									<button
										type="button"
										className="pill-button"
										onClick={() => addTextPreset("badge")}>
										+ Badge Pill
									</button>
								</div>

								{selectedText ? (
									<div className="text-inspector">
										<label className="inspector-field">
											TEXT CONTENT
											<textarea
												ref={textInputRef}
												rows={2}
												value={selectedText.text}
												placeholder="Type frame text..."
												onChange={(event) =>
													patchText(selectedText.id, {
														text: event.target.value,
													})
												}
											/>
										</label>

										<label className="inspector-field">
											FONT
											<select
												value={selectedText.fontFamily}
												onChange={(event) =>
													patchText(selectedText.id, {
														fontFamily: event.target.value,
													})
												}>
												{FONT_OPTIONS.map((font) => (
													<option key={font.value} value={font.value}>
														{font.label}
													</option>
												))}
											</select>
										</label>

										<div className="text-style-bar">
											<button
												type="button"
												title="Bold"
												className={`icon-toggle ${selectedText.fontWeight === "bold" ? "active" : ""}`}
												onClick={() =>
													patchText(selectedText.id, {
														fontWeight:
															selectedText.fontWeight === "bold"
																? "normal"
																: "bold",
													})
												}>
												<Bold size={14} />
											</button>
											<button
												type="button"
												title="Italic"
												className={`icon-toggle ${selectedText.fontStyle === "italic" ? "active" : ""}`}
												onClick={() =>
													patchText(selectedText.id, {
														fontStyle:
															selectedText.fontStyle === "italic"
																? "normal"
																: "italic",
													})
												}>
												<Italic size={14} />
											</button>
											<span className="style-sep" />
											<button
												type="button"
												title="Align left"
												className={`icon-toggle ${selectedText.align === "left" ? "active" : ""}`}
												onClick={() =>
													patchText(selectedText.id, { align: "left" })
												}>
												<AlignLeft size={14} />
											</button>
											<button
												type="button"
												title="Align center"
												className={`icon-toggle ${selectedText.align === "center" ? "active" : ""}`}
												onClick={() =>
													patchText(selectedText.id, { align: "center" })
												}>
												<AlignCenter size={14} />
											</button>
											<button
												type="button"
												title="Align right"
												className={`icon-toggle ${selectedText.align === "right" ? "active" : ""}`}
												onClick={() =>
													patchText(selectedText.id, { align: "right" })
												}>
												<AlignRight size={14} />
											</button>
										</div>

										<label className="range-field">
											<span>Size {selectedText.fontSize}px</span>
											<input
												type="range"
												min={16}
												max={200}
												value={selectedText.fontSize}
												onChange={(event) =>
													patchText(selectedText.id, {
														fontSize: Number(event.target.value),
													})
												}
											/>
										</label>

										<label className="range-field">
											<span>Letter Spacing {selectedText.letterSpacing}px</span>
											<input
												type="range"
												min={-2}
												max={24}
												value={selectedText.letterSpacing}
												onChange={(event) =>
													patchText(selectedText.id, {
														letterSpacing: Number(event.target.value),
													})
												}
											/>
										</label>

										<div className="color-picker-block">
											<span className="mini-label">TEXT COLOR</span>
											<div className="swatch-row">
												<input
													type="color"
													value={selectedText.color}
													onChange={(event) =>
														patchText(selectedText.id, {
															color: event.target.value,
														})
													}
												/>
												{TEXT_SWATCHES.map((hex) => (
													<button
														type="button"
														key={hex}
														className={`color-swatch ${selectedText.color.toLowerCase() === hex ? "active" : ""}`}
														style={{ background: hex }}
														title={hex}
														onClick={() =>
															patchText(selectedText.id, { color: hex })
														}
													/>
												))}
											</div>
										</div>

										<div className="effect-row">
											<label className="checkbox-inline">
												<input
													type="checkbox"
													checked={!!selectedText.shadow}
													onChange={(event) =>
														patchText(selectedText.id, {
															shadow: event.target.checked,
														})
													}
												/>
												Drop shadow
											</label>
											<label className="checkbox-inline">
												<input
													type="checkbox"
													checked={!!selectedText.backgroundColor}
													onChange={(event) =>
														patchText(selectedText.id, {
															backgroundColor: event.target.checked
																? "#d66b50"
																: undefined,
														})
													}
												/>
												Badge fill
											</label>
											{selectedText.backgroundColor && (
												<input
													type="color"
													aria-label="Badge background color"
													value={selectedText.backgroundColor}
													onChange={(event) =>
														patchText(selectedText.id, {
															backgroundColor: event.target.value,
														})
													}
												/>
											)}
										</div>

										<div className="outline-row">
											<label className="range-field">
												<span>Outline {selectedText.strokeWidth ?? 0}px</span>
												<input
													type="range"
													min={0}
													max={8}
													value={selectedText.strokeWidth ?? 0}
													onChange={(event) =>
														patchText(selectedText.id, {
															strokeWidth: Number(event.target.value),
															strokeColor:
																selectedText.strokeColor ?? "#000000",
														})
													}
												/>
											</label>
											{(selectedText.strokeWidth ?? 0) > 0 && (
												<input
													type="color"
													aria-label="Outline color"
													value={selectedText.strokeColor ?? "#000000"}
													onChange={(event) =>
														patchText(selectedText.id, {
															strokeColor: event.target.value,
														})
													}
												/>
											)}
										</div>

										<label className="range-field">
											<span>Rotation {selectedText.rotation}°</span>
											<input
												type="range"
												min={-180}
												max={180}
												value={selectedText.rotation}
												onChange={(event) =>
													patchText(selectedText.id, {
														rotation: Number(event.target.value),
													})
												}
											/>
										</label>
									</div>
								) : (
									<div className="text-empty-state">
										<p className="sidebar-caption">
											Select a text block on the canvas to edit it, or add a new
											text layer above.
										</p>
										{texts.length > 0 && (
											<div className="text-layer-list">
												<div className="sidebar-subhead">TEXT LAYERS</div>
												{texts.map((item) => (
													<button
														type="button"
														key={item.id}
														className="text-layer-item"
														onClick={() =>
															setSelection({ kind: "text", id: item.id })
														}>
														<Type size={13} />
														<span>{item.text || "(Empty text)"}</span>
													</button>
												))}
											</div>
										)}
									</div>
								)}
							</div>
						)}
					</div>
				</aside>

				<div className="template-canvas" ref={holder}>
					<Stage
						width={size.width * scale}
						height={size.height * scale}
						scaleX={scale}
						scaleY={scale}
						onMouseDown={(event) => {
							if (
								event.target === event.target.getStage() ||
								event.target.name() === "paper"
							) {
								setSelection(null);
							}
						}}
						onTouchStart={(event) => {
							if (
								event.target === event.target.getStage() ||
								event.target.name() === "paper"
							) {
								setSelection(null);
							}
						}}>
						<Layer ref={layerRef}>
							{/* 1. Paper base */}
							<Rect
								name="paper"
								width={size.width}
								height={size.height}
								fill={template.background}
								shadowColor="#000"
								shadowBlur={24}
								shadowOpacity={0.18}
							/>

							{/* 2. Photo slots rendered BEHIND the frame */}
							{template.slots.map((slot) => (
								<Rect
									key={slot.id}
									ref={(node) => registerNode(`slot:${slot.id}`, node)}
									x={slot.x}
									y={slot.y}
									width={slot.w}
									height={slot.h}
									fillLinearGradientStartPoint={{ x: 0, y: 0 }}
									fillLinearGradientEndPoint={{ x: slot.w, y: slot.h }}
									fillLinearGradientColorStops={[
										0,
										"#d5ded2",
										0.55,
										"#b7c6b3",
										1,
										"#99ab95",
									]}
									draggable
									onMouseDown={() =>
										setSelection({ kind: "slot", id: slot.id })
									}
									onTouchStart={() =>
										setSelection({ kind: "slot", id: slot.id })
									}
									dragBoundFunc={(position) => {
										const x = Math.min(
											Math.max(position.x, 0),
											(size.width - slot.w) * scale,
										);
										const y = Math.min(
											Math.max(position.y, 0),
											(size.height - slot.h) * scale,
										);
										return { x, y };
									}}
									onDragEnd={(event) =>
										patchSlot(slot.id, {
											x: snap(event.target.x()),
											y: snap(event.target.y()),
										})
									}
									onTransformEnd={(event) => {
										const node = event.target;
										const w = Math.max(
											MIN_SIZE,
											snap(node.width() * node.scaleX()),
										);
										const h = Math.max(
											MIN_SIZE,
											snap(node.height() * node.scaleY()),
										);
										node.scaleX(1);
										node.scaleY(1);
										patchSlot(slot.id, {
											x: Math.max(
												0,
												Math.min(snap(node.x()), size.width - w),
											),
											y: Math.max(
												0,
												Math.min(snap(node.y()), size.height - h),
											),
											w,
											h,
										});
									}}
								/>
							))}

							{/* Photo slot labels + 3D recessed inner shadow (behind frame lip) */}
							{template.slots.map((slot, index) => {
								const inset = Math.min(
									shadowSpec.insetSize,
									Math.min(slot.w, slot.h) * 0.2,
								);
								return (
									<Group key={`slot-fx-${slot.id}`} listening={false}>
										<Text
											x={slot.x}
											y={slot.y}
											width={slot.w}
											height={slot.h}
											align="center"
											verticalAlign="middle"
											text={`Photo ${index + 1}`}
											fontSize={Math.max(28, Math.min(slot.w, slot.h) / 6)}
											fontFamily="DM Sans, sans-serif"
											fill="#3e4b3c"
										/>
										{depth !== "none" && !customTransparentOverlay && inset > 0 && (
											<>
												<Rect
													x={slot.x}
													y={slot.y}
													width={slot.w}
													height={inset * 1.3}
													fillLinearGradientStartPoint={{ x: 0, y: 0 }}
													fillLinearGradientEndPoint={{ x: 0, y: inset * 1.3 }}
													fillLinearGradientColorStops={[
														0,
														`rgba(0,0,0,${shadowSpec.opacity * 0.72})`,
														0.5,
														`rgba(0,0,0,${shadowSpec.opacity * 0.2})`,
														1,
														"rgba(0,0,0,0)",
													]}
												/>
												<Rect
													x={slot.x}
													y={slot.y}
													width={inset * 1.1}
													height={slot.h}
													fillLinearGradientStartPoint={{ x: 0, y: 0 }}
													fillLinearGradientEndPoint={{ x: inset * 1.1, y: 0 }}
													fillLinearGradientColorStops={[
														0,
														`rgba(0,0,0,${shadowSpec.opacity * 0.56})`,
														0.5,
														`rgba(0,0,0,${shadowSpec.opacity * 0.16})`,
														1,
														"rgba(0,0,0,0)",
													]}
												/>
											</>
										)}
									</Group>
								);
							})}

							{/* 3. Built-in 3D Frame Preset Overlay IN FRONT OF photo slots */}
							{presetFrameImage && (
								<KonvaImage
									image={presetFrameImage}
									width={size.width}
									height={size.height}
									listening={false}
									shadowColor={`rgba(0, 0, 0, ${shadowSpec.opacity})`}
									shadowBlur={shadowSpec.blur}
									shadowOffsetX={shadowSpec.offsetX}
									shadowOffsetY={shadowSpec.offsetY}
									shadowEnabled={depth !== "none"}
								/>
							)}

							{/* 4. Custom Uploaded Frame PNG IN FRONT OF photo slots */}
							{preparedCustomFrame && (
								<KonvaImage
									image={preparedCustomFrame.source}
									width={size.width}
									height={size.height}
									listening={false}
									shadowColor={`rgba(0, 0, 0, ${shadowSpec.opacity})`}
									shadowBlur={shadowSpec.blur}
									shadowOffsetX={shadowSpec.offsetX}
									shadowOffsetY={shadowSpec.offsetY}
									shadowEnabled={depth !== "none"}
								/>
							)}

							{/* Visual highlight for selected photo slot above frame so bounds stay clear */}
							{selectedSlot && (
								<Rect
									x={selectedSlot.x}
									y={selectedSlot.y}
									width={selectedSlot.w}
									height={selectedSlot.h}
									stroke="#d66b50"
									strokeWidth={4}
									dash={[14, 8]}
									strokeScaleEnabled={false}
									listening={false}
								/>
							)}

							{/* 5. Interactive Ornaments ON TOP of the frame */}
							{ornaments.map((item) => (
								<OrnamentCanvasNode
									key={item.id}
									item={item}
									depth={depth}
									scale={scale}
									canvasWidth={size.width}
									canvasHeight={size.height}
									registerNode={registerNode}
									onSelect={() => {
										setSelection({ kind: "ornament", id: item.id });
										setActiveTab("ornaments");
									}}
									onChange={(patch) => patchOrnament(item.id, patch)}
								/>
							))}

							{/* 6. Interactive Text Layers ON TOP of the frame */}
							{texts.map((item) => (
								<TextCanvasNode
									key={item.id}
									item={item}
									registerNode={registerNode}
									onSelect={() => {
										setSelection({ kind: "text", id: item.id });
										setActiveTab("text");
									}}
									onDoubleClick={() => {
										setSelection({ kind: "text", id: item.id });
										setActiveTab("text");
										setTimeout(() => {
											textInputRef.current?.focus();
											textInputRef.current?.select();
										}, 0);
									}}
									onChange={(patch) => patchText(item.id, patch)}
								/>
							))}

							{/* 7. Always-on-top Transformer handles */}
							<Transformer
								ref={transformer}
								rotateEnabled={selection?.kind !== "slot"}
								keepRatio={selection?.kind === "ornament"}
								enabledAnchors={
									selection?.kind === "text"
										? [
												"top-left",
												"top-right",
												"bottom-left",
												"bottom-right",
												"middle-left",
												"middle-right",
											]
										: undefined
								}
								ignoreStroke
								anchorSize={touchscreen ? 24 / scale : 12}
								anchorCornerRadius={3}
								borderStroke="#d66b50"
								anchorStroke="#d66b50"
								boundBoxFunc={(oldBox, newBox) => {
									const minPx =
										(selection?.kind === "ornament" ? MIN_ORNAMENT : MIN_SIZE) *
										scale;
									return newBox.width < minPx || newBox.height < minPx * 0.4
										? oldBox
										: newBox;
								}}
							/>
						</Layer>
					</Stage>
				</div>
			</div>

			<div className="template-footer">
				<span className="template-hint">{statusText}</span>
				<div className="template-saved">
					{saved.map((item) => (
						<span
							key={item.id}
							className={`template-chip ${item.id === template.id ? "active" : ""}`}>
							<button
								type="button"
								onClick={() => {
									setTemplate(normalizeTemplate(item));
									setSelection(null);
									setNotice("");
								}}>
								{item.name} ({item.slots.length})
							</button>
							<button
								type="button"
								aria-label={`Delete ${item.name}`}
								onClick={() =>
									persist(saved.filter((entry) => entry.id !== item.id))
								}>
								×
							</button>
						</span>
					))}
				</div>
			</div>
		</div>
	);
}
