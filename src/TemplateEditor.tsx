import { useEffect, useMemo, useRef, useState } from "react";
import { Image as KonvaImage, Layer, Rect, Stage, Text, Transformer } from "react-konva";
import type Konva from "konva";
import { Copy, ImagePlus, Plus, Save, Trash2, X } from "lucide-react";
import { LAYOUTS } from "./print-options.mjs";
import {
	STORAGE_KEY,
	loadTemplates,
	sizeOf,
	type Slot,
	type Template,
} from "./templates";

const MIN_SIZE = 80;
const SNAP = 10;

const uid = () => Math.random().toString(36).slice(2, 10);

function fromLayout(layoutId: string): Template {
	const layout = LAYOUTS.find((item) => item.id === layoutId) ?? LAYOUTS[0];
	return {
		id: uid(),
		name: `Custom ${layout.label}`,
		orientation: layout.orientation as Template["orientation"],
		background: "#ffffff",
		slots: layout.cells.map((cell) => ({ id: uid(), ...cell })),
	};
}

export function TemplateEditor() {
	const [saved, setSaved] = useState<Template[]>(loadTemplates);
	const [template, setTemplate] = useState<Template>(() =>
		fromLayout("landscape-4"),
	);
	const [selected, setSelected] = useState("");
	const [notice, setNotice] = useState("");
	const holder = useRef<HTMLDivElement>(null);
	const [available, setAvailable] = useState({ width: 600, height: 400 });
	const transformer = useRef<Konva.Transformer>(null);
	const nodes = useRef(new Map<string, Konva.Rect>());

	const size = sizeOf(template.orientation);
	const scale = Math.min(
		available.width / size.width,
		available.height / size.height,
	);

	useEffect(() => {
		const element = holder.current;
		if (!element) return;
		const observer = new ResizeObserver(([entry]) =>
			setAvailable({
				width: Math.max(entry.contentRect.width, 200),
				height: Math.max(entry.contentRect.height, 200),
			}),
		);
		observer.observe(element);
		return () => observer.disconnect();
	}, []);

	useEffect(() => {
		const node = nodes.current.get(selected);
		transformer.current?.nodes(node ? [node] : []);
		transformer.current?.getLayer()?.batchDraw();
	}, [selected, template.slots]);

	useEffect(() => {
		function onKey(event: KeyboardEvent) {
			const target = event.target as HTMLElement;
			if (["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName)) return;
			if (event.key === "Delete" || event.key === "Backspace") removeSelected();
		}
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	});

	const [backgroundBitmap, setBackgroundBitmap] =
		useState<HTMLImageElement | null>(null);
	useEffect(() => {
		if (!template.backgroundImage) {
			setBackgroundBitmap(null);
			return;
		}
		let current = true;
		const image = new window.Image();
		image.onload = () => current && setBackgroundBitmap(image);
		image.src = template.backgroundImage;
		return () => {
			current = false;
		};
	}, [template.backgroundImage]);

	async function uploadBackground(file: File | undefined) {
		if (!file) return;
		if (file.type !== "image/png") {
			setNotice("Background must be a PNG file.");
			return;
		}
		try {
			const bitmap = await createImageBitmap(file);
			// Re-encode at paper size so saved templates stay small.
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
				backgroundImage: canvas.toDataURL("image/png"),
			}));
			setNotice(`Background image set.${note}`);
		} catch {
			setNotice("That PNG could not be read.");
		}
	}

	const selectedSlot = useMemo(
		() => template.slots.find((slot) => slot.id === selected),
		[template.slots, selected],
	);

	function patchSlot(id: string, patch: Partial<Slot>) {
		setTemplate((current) => ({
			...current,
			slots: current.slots.map((slot) =>
				slot.id === id ? { ...slot, ...patch } : slot,
			),
		}));
	}

	function addSlot(copy?: Slot) {
		const slot: Slot = copy
			? { ...copy, id: uid(), x: copy.x + 40, y: copy.y + 40 }
			: {
					id: uid(),
					x: size.width / 2 - 200,
					y: size.height / 2 - 150,
					w: 400,
					h: 300,
				};
		slot.x = Math.min(slot.x, size.width - slot.w);
		slot.y = Math.min(slot.y, size.height - slot.h);
		setTemplate((current) => ({ ...current, slots: [...current.slots, slot] }));
		setSelected(slot.id);
	}

	function removeSelected() {
		if (!selected) return;
		setTemplate((current) => ({
			...current,
			slots: current.slots.filter((slot) => slot.id !== selected),
		}));
		setSelected("");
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
			backgroundImage: undefined,
			slots: current.slots.map((slot) => ({
				...slot,
				x: Math.round(slot.x * fx),
				y: Math.round(slot.y * fy),
				w: Math.round(slot.w * fx),
				h: Math.round(slot.h * fy),
			})),
		}));
	}

	function persist(next: Template[]): boolean {
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
		} catch {
			setNotice("Storage is full. Remove a template or use a smaller background.");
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
		const next = { ...template, name };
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
					BACKGROUND
					<input
						type="color"
						value={template.background}
						onChange={(event) =>
							setTemplate({ ...template, background: event.target.value })
						}
					/>
				</label>
				<div className="template-bg-image">
					<label className="secondary-button upload-label">
						<ImagePlus size={15} /> Background PNG
						<input
							type="file"
							accept="image/png"
							hidden
							onChange={(event) => {
								void uploadBackground(event.target.files?.[0]);
								event.target.value = "";
							}}
						/>
					</label>
					{template.backgroundImage && (
						<button
							className="secondary-button"
							title="Remove background image"
							onClick={() =>
								setTemplate((current) => ({
									...current,
									backgroundImage: undefined,
								}))
							}>
							<X size={15} />
						</button>
					)}
				</div>
				<label>
					START FROM
					<select
						value=""
						onChange={(event) => {
							if (event.target.value) {
								setTemplate(fromLayout(event.target.value));
								setSelected("");
							}
						}}>
						<option value="">Preset...</option>
						{LAYOUTS.map((layout) => (
							<option key={layout.id} value={layout.id}>
								{layout.label} ({layout.orientation})
							</option>
						))}
					</select>
				</label>
				<div className="template-buttons">
					<button className="secondary-button" onClick={() => addSlot()}>
						<Plus size={15} /> Add photo
					</button>
					<button
						className="secondary-button"
						disabled={!selectedSlot}
						onClick={() => selectedSlot && addSlot(selectedSlot)}>
						<Copy size={15} /> Duplicate
					</button>
					<button
						className="secondary-button"
						disabled={!selectedSlot}
						onClick={removeSelected}>
						<Trash2 size={15} /> Delete
					</button>
					<button className="secondary-button save-template" onClick={save}>
						<Save size={15} /> Save template
					</button>
				</div>
			</div>
			<div className="template-canvas" ref={holder}>
				<Stage
					width={size.width * scale}
					height={size.height * scale}
					scaleX={scale}
					scaleY={scale}
					onMouseDown={(event) => {
						if (event.target === event.target.getStage() || event.target.name() === "paper")
							setSelected("");
					}}>
					<Layer>
						<Rect
							name="paper"
							width={size.width}
							height={size.height}
							fill={template.background}
							shadowColor="#000"
							shadowBlur={20}
							shadowOpacity={0.15}
						/>
						{backgroundBitmap && (
							<KonvaImage
								image={backgroundBitmap}
								width={size.width}
								height={size.height}
								listening={false}
							/>
						)}
						{template.slots.map((slot) => (
							<Rect
								key={slot.id}
								ref={(node) => {
									if (node) nodes.current.set(slot.id, node);
									else nodes.current.delete(slot.id);
								}}
								x={slot.x}
								y={slot.y}
								width={slot.w}
								height={slot.h}
								fill="#c9d3c4"
								opacity={backgroundBitmap ? 0.75 : 1}
								stroke={slot.id === selected ? "#d66b50" : "#8f9a8a"}
								strokeWidth={slot.id === selected ? 6 : 3}
								strokeScaleEnabled={false}
								draggable
								onMouseDown={() => setSelected(slot.id)}
								onTap={() => setSelected(slot.id)}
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
									const w = Math.max(MIN_SIZE, snap(node.width() * node.scaleX()));
									const h = Math.max(MIN_SIZE, snap(node.height() * node.scaleY()));
									node.scaleX(1);
									node.scaleY(1);
									patchSlot(slot.id, {
										x: Math.max(0, Math.min(snap(node.x()), size.width - w)),
										y: Math.max(0, Math.min(snap(node.y()), size.height - h)),
										w,
										h,
									});
								}}
							/>
						))}
						{template.slots.map((slot, index) => (
							<Text
								key={`label-${slot.id}`}
								listening={false}
								x={slot.x}
								y={slot.y}
								width={slot.w}
								height={slot.h}
								align="center"
								verticalAlign="middle"
								text={`Photo ${index + 1}`}
								fontSize={Math.max(28, Math.min(slot.w, slot.h) / 6)}
								fill="#4c594a"
							/>
						))}
						<Transformer
							ref={transformer}
							rotateEnabled={false}
							keepRatio={false}
							ignoreStroke
							anchorSize={14}
							anchorCornerRadius={3}
							borderStroke="#d66b50"
							anchorStroke="#d66b50"
							boundBoxFunc={(oldBox, newBox) =>
								newBox.width < MIN_SIZE * scale || newBox.height < MIN_SIZE * scale
									? oldBox
									: newBox
							}
						/>
					</Layer>
				</Stage>
			</div>
			<div className="template-footer">
				<span className="template-hint">
					{notice ||
						(selectedSlot
							? `Photo ${template.slots.indexOf(selectedSlot) + 1}: ${selectedSlot.w}x${selectedSlot.h} px at ${selectedSlot.x}, ${selectedSlot.y}`
							: `${template.slots.length} photo slot(s) - drag to move, drag the handles to resize (${size.width}x${size.height} px, 4R)`)}
				</span>
				<div className="template-saved">
					{saved.map((item) => (
						<span
							key={item.id}
							className={`template-chip ${item.id === template.id ? "active" : ""}`}>
							<button
								onClick={() => {
									setTemplate(item);
									setSelected("");
									setNotice("");
								}}>
								{item.name} ({item.slots.length})
							</button>
							<button
								aria-label={`Delete ${item.name}`}
								onClick={() => persist(saved.filter((entry) => entry.id !== item.id))}>
								×
							</button>
						</span>
					))}
				</div>
			</div>
		</div>
	);
}
