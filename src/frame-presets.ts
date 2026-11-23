import { svgToDataUrl } from "./ornaments";
import type {
	FrameDepth,
	OrnamentItem,
	Slot,
	Template,
	TextItem,
} from "./templates";

export type RectBox = { x: number; y: number; w: number; h: number };

export type FramePresetCategory =
	| "classic"
	| "wedding"
	| "vintage"
	| "party"
	| "editorial";

export type FramePreset = {
	id: string;
	name: string;
	category: FramePresetCategory;
	defaultBackground: string;
	defaultDepth: FrameDepth;
	accent: string;
	description: string;
};

export const FRAME_PRESETS: FramePreset[] = [
	{
		id: "clean-mat",
		name: "Clean 3D Mat",
		category: "classic",
		defaultBackground: "#ffffff",
		defaultDepth: "deep",
		accent: "#d8d4ca",
		description: "Minimalist matte frame with beveled 3D cutout lip",
	},
	{
		id: "gallery-wood",
		name: "3D Gallery Wood",
		category: "classic",
		defaultBackground: "#f6f2e8",
		defaultDepth: "deep",
		accent: "#6e492d",
		description: "Mitered walnut wooden frame with museum mat board",
	},
	{
		id: "white-gallery",
		name: "Museum White 3D",
		category: "classic",
		defaultBackground: "#faf9f5",
		defaultDepth: "deep",
		accent: "#d0cec6",
		description: "Sculpted white gallery moulding with double mat line",
	},
	{
		id: "wedding-gold",
		name: "Wedding Gold Floral",
		category: "wedding",
		defaultBackground: "#fbf8f1",
		defaultDepth: "deep",
		accent: "#c99f47",
		description: "Champagne cream mat with gold foil rules and botanical corners",
	},
	{
		id: "art-deco-gatsby",
		name: "Gatsby Black & Gold",
		category: "party",
		defaultBackground: "#16171a",
		defaultDepth: "deep",
		accent: "#dfb65b",
		description: "Obsidian black frame with geometric Art Deco gold corners",
	},
	{
		id: "film-35mm",
		name: "Vintage 35mm Film",
		category: "vintage",
		defaultBackground: "#1b1a18",
		defaultDepth: "deep",
		accent: "#e2a24a",
		description: "Dark film stock with sprocket holes and amber frame markings",
	},
	{
		id: "polaroid-classic",
		name: "Polaroid Instant",
		category: "vintage",
		defaultBackground: "#faf8f2",
		defaultDepth: "deep",
		accent: "#e0d8c8",
		description: "Textured archival instant-film border with recessed aperture",
	},
	{
		id: "coquette-blush",
		name: "Coquette Blush Lace",
		category: "wedding",
		defaultBackground: "#faeef2",
		defaultDepth: "soft",
		accent: "#e49cb2",
		description: "Pastel blush frame with scalloped lace border and pearl dots",
	},
	{
		id: "neon-disco",
		name: "Neon Party Night",
		category: "party",
		defaultBackground: "#120f24",
		defaultDepth: "deep",
		accent: "#40e0f5",
		description: "Midnight indigo frame with glowing cyan & magenta neon tubes",
	},
	{
		id: "vintage-postcard",
		name: "Vintage Postage Stamp",
		category: "vintage",
		defaultBackground: "#f5ebd8",
		defaultDepth: "soft",
		accent: "#b24c44",
		description: "Parchment postage-stamp perforations with airmail accents",
	},
	{
		id: "editorial-magazine",
		name: "Editorial Magazine",
		category: "editorial",
		defaultBackground: "#f3f1eb",
		defaultDepth: "soft",
		accent: "#252923",
		description: "Clean editorial hairline borders and corner registration marks",
	},
	{
		id: "sage-boho",
		name: "Sage Botanical Boho",
		category: "wedding",
		defaultBackground: "#dde4d7",
		defaultDepth: "deep",
		accent: "#c96e4b",
		description: "Dusty sage frame with organic terracotta foliage corners",
	},
	{
		id: "gold-confetti",
		name: "Festive Gold Confetti",
		category: "party",
		defaultBackground: "#182338",
		defaultDepth: "deep",
		accent: "#e8be5a",
		description: "Celebratory confetti scatter with gilded photo windows",
	},
	{
		id: "none",
		name: "No Frame Preset",
		category: "classic",
		defaultBackground: "#ffffff",
		defaultDepth: "none",
		accent: "#cccccc",
		description: "Flat solid background (or use your own uploaded PNG frame)",
	},
];

export function findFramePreset(id?: string): FramePreset | undefined {
	return id ? FRAME_PRESETS.find((item) => item.id === id) : undefined;
}

function escapeAttr(value: string): string {
	return value.replace(/[^#a-zA-Z0-9(),.%\s-]/g, "");
}

function slotBevelMarkup(
	slots: RectBox[],
	depth: FrameDepth,
	outerColor = "rgba(255,255,255,0.6)",
	innerStroke = "rgba(0,0,0,0.22)",
	goldAccent?: string,
): string {
	const lip = depth === "deep" ? 10 : depth === "soft" ? 6 : 0;
	return slots
		.map((s) => {
			const parts: string[] = [];
			if (lip > 0) {
				// 3D mitered inner mat bevel: darker top/left lip, lighter bottom/right catch-light
				parts.push(
					`<polygon points="${s.x - lip},${s.y - lip} ${s.x + s.w + lip},${s.y - lip} ${s.x + s.w},${s.y} ${s.x},${s.y}" fill="rgba(0,0,0,0.16)"/>`,
					`<polygon points="${s.x - lip},${s.y - lip} ${s.x},${s.y} ${s.x},${s.y + s.h} ${s.x - lip},${s.y + s.h + lip}" fill="rgba(0,0,0,0.11)"/>`,
					`<polygon points="${s.x - lip},${s.y + s.h + lip} ${s.x},${s.y + s.h} ${s.x + s.w},${s.y + s.h} ${s.x + s.w + lip},${s.y + s.h + lip}" fill="${outerColor}"/>`,
					`<polygon points="${s.x + s.w},${s.y} ${s.x + s.w + lip},${s.y - lip} ${s.x + s.w + lip},${s.y + s.h + lip} ${s.x + s.w},${s.y + s.h}" fill="${outerColor}" opacity="0.8"/>`,
					`<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" fill="none" stroke="${innerStroke}" stroke-width="2.5"/>`,
				);
			}
			if (goldAccent) {
				parts.push(
					`<rect x="${s.x - lip - 4}" y="${s.y - lip - 4}" width="${s.w + (lip + 4) * 2}" height="${s.h + (lip + 4) * 2}" fill="none" stroke="${goldAccent}" stroke-width="2.5"/>`,
				);
			}
			return parts.join("");
		})
		.join("");
}

function buildSprockets(width: number, height: number): string {
	const rects: string[] = [];
	if (height >= width) {
		const holeW = 28;
		const holeH = 42;
		const step = 76;
		for (let y = 34; y < height - 50; y += step) {
			rects.push(
				`<rect x="18" y="${y}" width="${holeW}" height="${holeH}" rx="6" fill="#f3eee4" opacity="0.9"/>`,
				`<rect x="${width - 18 - holeW}" y="${y}" width="${holeW}" height="${holeH}" rx="6" fill="#f3eee4" opacity="0.9"/>`,
			);
		}
	} else {
		const holeW = 42;
		const holeH = 28;
		const step = 76;
		for (let x = 34; x < width - 50; x += step) {
			rects.push(
				`<rect x="${x}" y="16" width="${holeW}" height="${holeH}" rx="6" fill="#f3eee4" opacity="0.9"/>`,
				`<rect x="${x}" y="${height - 16 - holeH}" width="${holeW}" height="${holeH}" rx="6" fill="#f3eee4" opacity="0.9"/>`,
			);
		}
	}
	return rects.join("");
}

function buildPostageNotches(width: number, height: number): string {
	const circles: string[] = [];
	const r = 13;
	const step = 38;
	for (let x = 20; x < width; x += step) {
		circles.push(
			`<circle cx="${x}" cy="0" r="${r}" fill="black"/>`,
			`<circle cx="${x}" cy="${height}" r="${r}" fill="black"/>`,
		);
	}
	for (let y = 20; y < height; y += step) {
		circles.push(
			`<circle cx="0" cy="${y}" r="${r}" fill="black"/>`,
			`<circle cx="${width}" cy="${y}" r="${r}" fill="black"/>`,
		);
	}
	return circles.join("");
}

function buildConfettiDots(width: number, height: number): string {
	const colors = ["#f3d582", "#d8a440", "#f4b9c2", "#ffffff", "#85d2e0"];
	const items: string[] = [];
	// Deterministic pseudo-random scatter around perimeter and gaps
	for (let i = 0; i < 95; i++) {
		const hx = Math.sin(i * 12.9898) * 43758.5453;
		const hy = Math.sin(i * 78.233) * 24634.6345;
		const fx = hx - Math.floor(hx);
		const fy = hy - Math.floor(hy);
		const x = Math.round(fx * width);
		const y = Math.round(fy * height);
		const color = colors[i % colors.length];
		const rot = (i * 47) % 180;
		if (i % 3 === 0) {
			items.push(
				`<circle cx="${x}" cy="${y}" r="${5 + (i % 6)}" fill="${color}" opacity="0.78"/>`,
			);
		} else {
			items.push(
				`<rect x="${x}" y="${y}" width="${16 + (i % 10)}" height="${6 + (i % 4)}" rx="2" fill="${color}" opacity="0.72" transform="rotate(${rot} ${x} ${y})"/>`,
			);
		}
	}
	return items.join("");
}

/**
 * Generates a print-resolution SVG frame overlay with transparent cutouts matching `slots`
 * so photos drawn underneath appear recessed behind a 3D frame.
 */
export function buildFrameSvg(
	presetId: string,
	width: number,
	height: number,
	slots: RectBox[],
	background: string,
	depth: FrameDepth = "deep",
): string | null {
	if (!presetId || presetId === "none") return null;
	const bg = escapeAttr(background || "#ffffff");
	const cutoutRects = slots
		.map(
			(s) =>
				`<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" fill="black"/>`,
		)
		.join("");

	let extraMaskCutouts = "";
	let defs = "";
	let maskedBody = `<rect width="${width}" height="${height}" fill="${bg}"/>`;
	let foregroundAccents = "";

	switch (presetId) {
		case "clean-mat": {
			defs = `<linearGradient id="matSheen" x1="0" y1="0" x2="1" y2="1">
				<stop offset="0%" stop-color="#ffffff" stop-opacity="0.16"/>
				<stop offset="100%" stop-color="#000000" stop-opacity="0.06"/>
			</linearGradient>`;
			maskedBody += `<rect width="${width}" height="${height}" fill="url(#matSheen)"/>
				<rect x="20" y="20" width="${width - 40}" height="${height - 40}" fill="none" stroke="rgba(0,0,0,0.08)" stroke-width="2"/>`;
			foregroundAccents = slotBevelMarkup(slots, depth);
			break;
		}
		case "gallery-wood": {
			const m = 44;
			defs = `
				<linearGradient id="woodTop" x1="0" y1="0" x2="0" y2="1">
					<stop offset="0%" stop-color="#8b5e3c"/>
					<stop offset="35%" stop-color="#6b4428"/>
					<stop offset="85%" stop-color="#4e301b"/>
					<stop offset="100%" stop-color="#2e1b0e"/>
				</linearGradient>
				<linearGradient id="woodLeft" x1="0" y1="0" x2="1" y2="0">
					<stop offset="0%" stop-color="#7c5233"/>
					<stop offset="40%" stop-color="#5d3a21"/>
					<stop offset="100%" stop-color="#3a2313"/>
				</linearGradient>
				<linearGradient id="woodBottom" x1="0" y1="1" x2="0" y2="0">
					<stop offset="0%" stop-color="#3c2313"/>
					<stop offset="50%" stop-color="#5a371f"/>
					<stop offset="100%" stop-color="#8b5f3d"/>
				</linearGradient>
				<linearGradient id="woodRight" x1="1" y1="0" x2="0" y2="0">
					<stop offset="0%" stop-color="#412716"/>
					<stop offset="55%" stop-color="#643e24"/>
					<stop offset="100%" stop-color="#8d6240"/>
				</linearGradient>
				<linearGradient id="goldLip" x1="0" y1="0" x2="1" y2="1">
					<stop offset="0%" stop-color="#f2d58b"/>
					<stop offset="100%" stop-color="#a87c2d"/>
				</linearGradient>`;
			maskedBody += `
				<polygon points="0,0 ${width},0 ${width - m},${m} ${m},${m}" fill="url(#woodTop)"/>
				<polygon points="0,0 ${m},${m} ${m},${height - m} 0,${height}" fill="url(#woodLeft)"/>
				<polygon points="0,${height} ${m},${height - m} ${width - m},${height - m} ${width},${height}" fill="url(#woodBottom)"/>
				<polygon points="${width},0 ${width},${height} ${width - m},${height - m} ${width - m},${m}" fill="url(#woodRight)"/>
				<rect x="${m}" y="${m}" width="${width - m * 2}" height="${height - m * 2}" fill="none" stroke="url(#goldLip)" stroke-width="5"/>
				<rect x="${m + 8}" y="${m + 8}" width="${width - (m + 8) * 2}" height="${height - (m + 8) * 2}" fill="none" stroke="rgba(0,0,0,0.18)" stroke-width="3"/>`;
			foregroundAccents = slotBevelMarkup(
				slots,
				depth,
				"rgba(255,252,245,0.85)",
				"rgba(58,36,20,0.38)",
				"#c69d4b",
			);
			break;
		}
		case "white-gallery": {
			const m = 38;
			maskedBody += `
				<polygon points="0,0 ${width},0 ${width - m},${m} ${m},${m}" fill="#ffffff"/>
				<polygon points="0,0 ${m},${m} ${m},${height - m} 0,${height}" fill="#f1efe9"/>
				<polygon points="0,${height} ${m},${height - m} ${width - m},${height - m} ${width},${height}" fill="#dcd9d0"/>
				<polygon points="${width},0 ${width},${height} ${width - m},${height - m} ${width - m},${m}" fill="#e6e3db"/>
				<rect x="${m}" y="${m}" width="${width - m * 2}" height="${height - m * 2}" fill="none" stroke="rgba(0,0,0,0.16)" stroke-width="3"/>
				<rect x="${m + 14}" y="${m + 14}" width="${width - (m + 14) * 2}" height="${height - (m + 14) * 2}" fill="none" stroke="rgba(0,0,0,0.08)" stroke-width="2"/>`;
			foregroundAccents = slotBevelMarkup(
				slots,
				depth,
				"rgba(255,255,255,0.95)",
				"rgba(0,0,0,0.22)",
			);
			break;
		}
		case "wedding-gold": {
			defs = `<linearGradient id="goldFoil" x1="0" y1="0" x2="1" y2="1">
				<stop offset="0%" stop-color="#f3da91"/>
				<stop offset="50%" stop-color="#c99c43"/>
				<stop offset="100%" stop-color="#9e7424"/>
			</linearGradient>`;
			maskedBody += `
				<rect x="26" y="26" width="${width - 52}" height="${height - 52}" fill="none" stroke="url(#goldFoil)" stroke-width="4"/>
				<rect x="38" y="38" width="${width - 76}" height="${height - 76}" fill="none" stroke="url(#goldFoil)" stroke-width="1.6"/>`;
			// Delicate floral sprigs overlapping outer & photo corners in front of the cutout!
			const cornerFloral = (tx: number, ty: number, sx: number, sy: number) => `
				<g transform="translate(${tx} ${ty}) scale(${sx} ${sy})">
					<path d="M18 148 Q58 64 156 18" fill="none" stroke="url(#goldFoil)" stroke-width="3" stroke-linecap="round"/>
					<ellipse cx="48" cy="76" rx="22" ry="10" fill="#8fa68a" transform="rotate(-48 48 76)"/>
					<ellipse cx="82" cy="48" rx="22" ry="10" fill="#738f6e" transform="rotate(-24 82 48)"/>
					<ellipse cx="52" cy="112" rx="18" ry="9" fill="#9fb59a" transform="rotate(-68 52 112)"/>
					<ellipse cx="118" cy="34" rx="18" ry="8" fill="#8fa68a" transform="rotate(-10 118 34)"/>
					<circle cx="46" cy="46" r="22" fill="#f3c6ce" stroke="#d48c99" stroke-width="2"/>
					<circle cx="46" cy="46" r="11" fill="#fbe4e8"/>
					<circle cx="88" cy="28" r="12" fill="#f7d6dc" stroke="#d48c99" stroke-width="1.5"/>
					<circle cx="28" cy="88" r="11" fill="#f7d6dc" stroke="#d48c99" stroke-width="1.5"/>
					<circle cx="144" cy="24" r="5" fill="#d9ad52"/>
					<circle cx="24" cy="136" r="4.5" fill="#d9ad52"/>
				</g>`;
			foregroundAccents =
				slotBevelMarkup(
					slots,
					depth,
					"rgba(255,252,244,0.85)",
					"rgba(130,96,35,0.32)",
					"#cfa248",
				) +
				cornerFloral(10, 10, 1, 1) +
				cornerFloral(width - 10, 10, -1, 1) +
				cornerFloral(10, height - 10, 1, -1) +
				cornerFloral(width - 10, height - 10, -1, -1);
			break;
		}
		case "art-deco-gatsby": {
			defs = `<linearGradient id="decoGold" x1="0" y1="0" x2="1" y2="1">
				<stop offset="0%" stop-color="#fff0b8"/>
				<stop offset="48%" stop-color="#dfb557"/>
				<stop offset="100%" stop-color="#9e7422"/>
			</linearGradient>`;
			maskedBody += `
				<rect x="22" y="22" width="${width - 44}" height="${height - 44}" fill="none" stroke="url(#decoGold)" stroke-width="5"/>
				<rect x="34" y="34" width="${width - 68}" height="${height - 68}" fill="none" stroke="url(#decoGold)" stroke-width="2"/>`;
			const decoCorner = (tx: number, ty: number, sx: number, sy: number) => `
				<g transform="translate(${tx} ${ty}) scale(${sx} ${sy})" fill="none" stroke="url(#decoGold)">
					<path d="M22 140 L22 22 L140 22" stroke-width="6"/>
					<path d="M22 72 L72 72 L72 22" stroke-width="3"/>
					<path d="M34 94 L94 94 L94 34" stroke-width="2"/>
					<line x1="22" y1="22" x2="104" y2="104" stroke-width="2"/>
					<polygon points="56,56 68,68 56,80 44,68" fill="#f3d582" stroke="none"/>
				</g>`;
			foregroundAccents =
				slotBevelMarkup(
					slots,
					depth,
					"rgba(243,213,130,0.4)",
					"rgba(0,0,0,0.65)",
					"#dfb557",
				) +
				decoCorner(0, 0, 1, 1) +
				decoCorner(width, 0, -1, 1) +
				decoCorner(0, height, 1, -1) +
				decoCorner(width, height, -1, -1);
			break;
		}
		case "film-35mm": {
			maskedBody += buildSprockets(width, height);
			const edgeLabels =
				height >= width
					? `<text x="64" y="42" font-family="Courier New, monospace" font-size="22" font-weight="700" fill="#e5a64e" letter-spacing="4">STUDIO 400 · 35MM</text>
					   <text x="${width - 64}" y="42" text-anchor="end" font-family="Courier New, monospace" font-size="22" font-weight="700" fill="#e5a64e" letter-spacing="3">DX ◀ 36A</text>`
					: `<text x="56" y="76" font-family="Courier New, monospace" font-size="22" font-weight="700" fill="#e5a64e" letter-spacing="4">STUDIO 400 · 35MM</text>
					   <text x="${width - 56}" y="${height - 56}" text-anchor="end" font-family="Courier New, monospace" font-size="22" font-weight="700" fill="#e5a64e" letter-spacing="3">◀ 01A · FILM</text>`;
			const frameNums = slots
				.map(
					(s, idx) =>
						`<text x="${s.x + 8}" y="${Math.max(28, s.y - 10)}" font-family="Courier New, monospace" font-size="18" font-weight="700" fill="#e5a64e" opacity="0.9">${String(idx + 1).padStart(2, "0")}A ▶</text>`,
				)
				.join("");
			maskedBody += edgeLabels + frameNums;
			foregroundAccents = slotBevelMarkup(
				slots,
				depth,
				"rgba(255,255,255,0.16)",
				"rgba(0,0,0,0.85)",
			);
			break;
		}
		case "polaroid-classic": {
			defs = `<linearGradient id="polPaper" x1="0" y1="0" x2="1" y2="1">
				<stop offset="0%" stop-color="#ffffff" stop-opacity="0.45"/>
				<stop offset="100%" stop-color="#d8cfbe" stop-opacity="0.22"/>
			</linearGradient>`;
			maskedBody += `<rect width="${width}" height="${height}" fill="url(#polPaper)"/>
				<rect x="14" y="14" width="${width - 28}" height="${height - 28}" fill="none" stroke="rgba(160,148,128,0.28)" stroke-width="2"/>`;
			foregroundAccents = slotBevelMarkup(
				slots,
				depth,
				"rgba(255,255,255,0.95)",
				"rgba(90,82,68,0.28)",
			);
			break;
		}
		case "coquette-blush": {
			const pearls: string[] = [];
			for (let x = 44; x < width - 30; x += 36) {
				pearls.push(
					`<circle cx="${x}" cy="24" r="5" fill="#ffffff" stroke="#e2a5b8" stroke-width="1.5"/>`,
					`<circle cx="${x}" cy="${height - 24}" r="5" fill="#ffffff" stroke="#e2a5b8" stroke-width="1.5"/>`,
				);
			}
			for (let y = 44; y < height - 30; y += 36) {
				pearls.push(
					`<circle cx="24" cy="${y}" r="5" fill="#ffffff" stroke="#e2a5b8" stroke-width="1.5"/>`,
					`<circle cx="${width - 24}" cy="${y}" r="5" fill="#ffffff" stroke="#e2a5b8" stroke-width="1.5"/>`,
				);
			}
			maskedBody += `
				<rect x="24" y="24" width="${width - 48}" height="${height - 48}" rx="18" fill="none" stroke="#e6a7bb" stroke-width="2.5" stroke-dasharray="10 8"/>
				${pearls.join("")}`;
			const miniBow = (cx: number, cy: number) => `
				<g transform="translate(${cx} ${cy})">
					<path d="M-4 4 C-22 -18, -42 -12, -36 8 C-30 22, -12 16, -2 6 Z" fill="#f3acc1" stroke="#c86b88" stroke-width="2"/>
					<path d="M4 4 C22 -18, 42 -12, 36 8 C30 22, 12 16, 2 6 Z" fill="#f3acc1" stroke="#c86b88" stroke-width="2"/>
					<path d="M-2 8 L-18 32 L-8 28 L-4 34 L0 10 Z" fill="#f3acc1" stroke="#c86b88" stroke-width="1.5"/>
					<path d="M2 8 L18 32 L8 28 L4 34 L0 10 Z" fill="#f3acc1" stroke="#c86b88" stroke-width="1.5"/>
					<circle r="8" fill="#f8c5d5" stroke="#c86b88" stroke-width="2"/>
				</g>`;
			foregroundAccents =
				slotBevelMarkup(
					slots,
					depth,
					"rgba(255,255,255,0.92)",
					"rgba(189,108,136,0.3)",
					"#e7a4b9",
				) +
				miniBow(58, 56) +
				miniBow(width - 58, 56);
			break;
		}
		case "neon-disco": {
			defs = `
				<linearGradient id="neonGrad" x1="0" y1="0" x2="1" y2="1">
					<stop offset="0%" stop-color="#3cf0ff"/>
					<stop offset="50%" stop-color="#c34cff"/>
					<stop offset="100%" stop-color="#ff4ba8"/>
				</linearGradient>
				<filter id="neonGlow" x="-10%" y="-10%" width="120%" height="120%">
					<feGaussianBlur stdDeviation="7" result="blur"/>
					<feMerge>
						<feMergeNode in="blur"/>
						<feMergeNode in="SourceGraphic"/>
					</feMerge>
				</filter>`;
			maskedBody += `
				<rect x="24" y="24" width="${width - 48}" height="${height - 48}" rx="14" fill="none" stroke="url(#neonGrad)" stroke-width="6" filter="url(#neonGlow)"/>
				<rect x="38" y="38" width="${width - 76}" height="${height - 76}" rx="10" fill="none" stroke="#ffffff" stroke-width="1.5" opacity="0.65"/>`;
			const neonFrames = slots
				.map(
					(s) =>
						`<rect x="${s.x - 6}" y="${s.y - 6}" width="${s.w + 12}" height="${s.h + 12}" fill="none" stroke="url(#neonGrad)" stroke-width="4" filter="url(#neonGlow)"/>`,
				)
				.join("");
			foregroundAccents =
				slotBevelMarkup(
					slots,
					depth,
					"rgba(60,240,255,0.38)",
					"rgba(0,0,0,0.8)",
				) + neonFrames;
			break;
		}
		case "vintage-postcard": {
			extraMaskCutouts = buildPostageNotches(width, height);
			const stripes: string[] = [];
			for (let i = 0; i < 6; i++) {
				const offset = 36 + i * 26;
				stripes.push(
					`<line x1="${offset}" y1="22" x2="${offset - 18}" y2="42" stroke="${i % 2 === 0 ? "#b84740" : "#35537a"}" stroke-width="8"/>`,
					`<line x1="${width - offset}" y1="${height - 22}" x2="${width - offset + 18}" y2="${height - 42}" stroke="${i % 2 === 0 ? "#b84740" : "#35537a"}" stroke-width="8"/>`,
				);
			}
			maskedBody += `
				<rect x="30" y="30" width="${width - 60}" height="${height - 60}" fill="none" stroke="#9e8765" stroke-width="2.5"/>
				<rect x="42" y="42" width="${width - 84}" height="${height - 84}" fill="none" stroke="#b8a17d" stroke-width="1.2" stroke-dasharray="6 4"/>
				${stripes.join("")}`;
			foregroundAccents = slotBevelMarkup(
				slots,
				depth,
				"rgba(255,250,240,0.9)",
				"rgba(105,84,54,0.32)",
			);
			break;
		}
		case "editorial-magazine": {
			maskedBody += `
				<rect x="26" y="26" width="${width - 52}" height="${height - 52}" fill="none" stroke="#252923" stroke-width="2"/>
				<line x1="26" y1="88" x2="${width - 26}" y2="88" stroke="#252923" stroke-width="1.2" opacity="0.35"/>
				<text x="48" y="64" font-family="DM Sans, sans-serif" font-size="18" font-weight="700" fill="#252923" letter-spacing="4" opacity="0.72">SPECIAL EDITION</text>
				<text x="${width - 48}" y="64" text-anchor="end" font-family="DM Sans, sans-serif" font-size="18" font-weight="700" fill="#252923" letter-spacing="3" opacity="0.72">ISSUE 01</text>`;
			foregroundAccents = slotBevelMarkup(
				slots,
				depth,
				"rgba(255,255,255,0.85)",
				"rgba(37,41,35,0.28)",
			);
			break;
		}
		case "sage-boho": {
			const leafCorner = (tx: number, ty: number, sx: number, sy: number) => `
				<g transform="translate(${tx} ${ty}) scale(${sx} ${sy})">
					<path d="M18 164 Q64 78 162 22" fill="none" stroke="#855a44" stroke-width="3.2" stroke-linecap="round"/>
					<path d="M52 104 C22 92, 18 62, 42 46 C62 64, 66 86, 52 104 Z" fill="#cf7252"/>
					<path d="M90 68 C116 78, 144 70, 152 46 C128 38, 102 46, 90 68 Z" fill="#779072"/>
					<path d="M74 128 C98 136, 124 126, 132 104 C108 96, 84 106, 74 128 Z" fill="#e4b784"/>
					<circle cx="154" cy="24" r="7" fill="#d9a852"/>
				</g>`;
			maskedBody += `
				<rect x="28" y="28" width="${width - 56}" height="${height - 56}" rx="12" fill="none" stroke="#8b9c83" stroke-width="3"/>
				<rect x="40" y="40" width="${width - 80}" height="${height - 80}" rx="8" fill="none" stroke="#c89b54" stroke-width="1.5"/>`;
			foregroundAccents =
				slotBevelMarkup(
					slots,
					depth,
					"rgba(252,250,244,0.85)",
					"rgba(70,84,65,0.3)",
					"#c89b54",
				) +
				leafCorner(8, 8, 1, 1) +
				leafCorner(width - 8, height - 8, -1, -1);
			break;
		}
		case "gold-confetti": {
			maskedBody += buildConfettiDots(width, height);
			maskedBody += `<rect x="24" y="24" width="${width - 48}" height="${height - 48}" fill="none" stroke="#e4b95a" stroke-width="3"/>`;
			foregroundAccents = slotBevelMarkup(
				slots,
				depth,
				"rgba(245,214,132,0.5)",
				"rgba(0,0,0,0.55)",
				"#e4b95a",
			);
			break;
		}
		default:
			return null;
	}

	return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
		<defs>
			${defs}
			<mask id="frameCutout">
				<rect width="${width}" height="${height}" fill="white"/>
				${cutoutRects}
				${extraMaskCutouts}
			</mask>
		</defs>
		<g mask="url(#frameCutout)">
			${maskedBody}
		</g>
		${foregroundAccents}
	</svg>`;
}

export function buildFrameDataUrl(
	presetId: string,
	width: number,
	height: number,
	slots: RectBox[],
	background: string,
	depth: FrameDepth = "deep",
): string | null {
	const svg = buildFrameSvg(presetId, width, height, slots, background, depth);
	return svg ? svgToDataUrl(svg) : null;
}

export type StarterPreset = {
	id: string;
	name: string;
	tag: string;
	orientation: Template["orientation"];
	background: string;
	framePresetId: string;
	frameDepth: FrameDepth;
	slots: Omit<Slot, "id">[];
	ornaments: Omit<OrnamentItem, "id">[];
	texts: Omit<TextItem, "id">[];
};

export const STARTER_PRESETS: StarterPreset[] = [
	{
		id: "wedding-gold-4",
		name: "Wedding Gold Floral",
		tag: "4 photos · Wedding",
		orientation: "landscape",
		background: "#fbf8f1",
		framePresetId: "wedding-gold",
		frameDepth: "deep",
		slots: [
			{ x: 90, y: 80, w: 770, h: 450 },
			{ x: 940, y: 80, w: 770, h: 450 },
			{ x: 90, y: 570, w: 770, h: 450 },
			{ x: 940, y: 570, w: 770, h: 450 },
		],
		ornaments: [
			{
				presetId: "ornate-divider",
				x: 720,
				y: 1126,
				w: 360,
				h: 54,
				rotation: 0,
				opacity: 0.9,
			},
			{
				presetId: "wedding-rings",
				x: 840,
				y: 500,
				w: 120,
				h: 86,
				rotation: 0,
				opacity: 0.95,
			},
		],
		texts: [
			{
				text: "Clara & Daniel",
				x: 520,
				y: 1034,
				w: 760,
				fontSize: 72,
				fontFamily: '"Great Vibes", "Brush Script MT", cursive',
				fontWeight: "normal",
				fontStyle: "normal",
				color: "#7b5e28",
				align: "center",
				letterSpacing: 2,
				rotation: 0,
				shadow: false,
			},
			{
				text: "NOVEMBER 23, 2026  ·  THE GARDEN PAVILION",
				x: 420,
				y: 1106,
				w: 960,
				fontSize: 22,
				fontFamily: '"Montserrat", sans-serif',
				fontWeight: "bold",
				fontStyle: "normal",
				color: "#8c7b60",
				align: "center",
				letterSpacing: 5,
				rotation: 0,
			},
		],
	},
	{
		id: "film-strip-3",
		name: "35mm Vintage Film",
		tag: "3 photos · Vintage",
		orientation: "portrait",
		background: "#1b1a18",
		framePresetId: "film-35mm",
		frameDepth: "deep",
		slots: [
			{ x: 100, y: 90, w: 1000, h: 470 },
			{ x: 100, y: 610, w: 1000, h: 470 },
			{ x: 100, y: 1130, w: 1000, h: 470 },
		],
		ornaments: [
			{
				presetId: "camera-badge",
				x: 940,
				y: 1622,
				w: 140,
				h: 110,
				rotation: -6,
				opacity: 0.95,
			},
		],
		texts: [
			{
				text: "ANALOG MEMORIES",
				x: 110,
				y: 1642,
				w: 780,
				fontSize: 48,
				fontFamily: '"Courier Prime", "Courier New", monospace',
				fontWeight: "bold",
				fontStyle: "normal",
				color: "#f2e7d2",
				align: "left",
				letterSpacing: 6,
				rotation: 0,
			},
			{
				text: "'26 11 23  ·  SHOT ON 35MM",
				x: 110,
				y: 1704,
				w: 780,
				fontSize: 26,
				fontFamily: '"Courier Prime", "Courier New", monospace',
				fontWeight: "normal",
				fontStyle: "normal",
				color: "#e6a64d",
				align: "left",
				letterSpacing: 4,
				rotation: 0,
			},
		],
	},
	{
		id: "polaroid-single",
		name: "Classic Polaroid",
		tag: "1 photo · Instant",
		orientation: "portrait",
		background: "#faf8f2",
		framePresetId: "polaroid-classic",
		frameDepth: "deep",
		slots: [{ x: 90, y: 110, w: 1020, h: 1230 }],
		ornaments: [
			{
				presetId: "washi-tape",
				x: 470,
				y: 64,
				w: 260,
				h: 72,
				rotation: -4,
				opacity: 0.92,
			},
			{
				presetId: "delicate-hearts",
				x: 940,
				y: 1470,
				w: 150,
				h: 134,
				rotation: 8,
				opacity: 0.92,
			},
		],
		texts: [
			{
				text: "Best Day Ever!",
				x: 120,
				y: 1430,
				w: 960,
				fontSize: 88,
				fontFamily: '"Pacifico", cursive',
				fontWeight: "normal",
				fontStyle: "normal",
				color: "#363832",
				align: "center",
				letterSpacing: 2,
				rotation: -1,
			},
			{
				text: "PHOTOBOOTH STUDIO  ·  2026",
				x: 120,
				y: 1570,
				w: 960,
				fontSize: 26,
				fontFamily: '"Courier Prime", "Courier New", monospace',
				fontWeight: "bold",
				fontStyle: "normal",
				color: "#8c877c",
				align: "center",
				letterSpacing: 5,
				rotation: 0,
			},
		],
	},
	{
		id: "gatsby-gala-4",
		name: "Gatsby Black & Gold",
		tag: "4 photos · Luxury",
		orientation: "landscape",
		background: "#16171a",
		framePresetId: "art-deco-gatsby",
		frameDepth: "deep",
		slots: [
			{ x: 90, y: 90, w: 770, h: 430 },
			{ x: 940, y: 90, w: 770, h: 430 },
			{ x: 90, y: 560, w: 770, h: 430 },
			{ x: 940, y: 560, w: 770, h: 430 },
		],
		ornaments: [
			{
				presetId: "sparkle-cluster",
				x: 1540,
				y: 980,
				w: 160,
				h: 160,
				rotation: 0,
				opacity: 0.95,
			},
			{
				presetId: "champagne-toast",
				x: 110,
				y: 970,
				w: 155,
				h: 165,
				rotation: -6,
				opacity: 0.95,
			},
		],
		texts: [
			{
				text: "THE GOLDEN GALA",
				x: 360,
				y: 1024,
				w: 1080,
				fontSize: 64,
				fontFamily: '"Playfair Display", Georgia, serif',
				fontWeight: "bold",
				fontStyle: "normal",
				color: "#f0cb72",
				align: "center",
				letterSpacing: 8,
				rotation: 0,
				shadow: true,
			},
			{
				text: "A NIGHT TO REMEMBER  ·  2026",
				x: 360,
				y: 1102,
				w: 1080,
				fontSize: 22,
				fontFamily: '"Montserrat", sans-serif',
				fontWeight: "bold",
				fontStyle: "normal",
				color: "#d4c39a",
				align: "center",
				letterSpacing: 6,
				rotation: 0,
			},
		],
	},
	{
		id: "coquette-strip-3",
		name: "Coquette Ribbon Strip",
		tag: "3 photos · Pastel",
		orientation: "portrait",
		background: "#faeef2",
		framePresetId: "coquette-blush",
		frameDepth: "soft",
		slots: [
			{ x: 100, y: 120, w: 1000, h: 450 },
			{ x: 100, y: 610, w: 1000, h: 450 },
			{ x: 100, y: 1100, w: 1000, h: 450 },
		],
		ornaments: [
			{
				presetId: "ribbon-bow-pink",
				x: 495,
				y: 16,
				w: 210,
				h: 156,
				rotation: 0,
				opacity: 0.98,
			},
			{
				presetId: "butterfly-gold",
				x: 960,
				y: 1540,
				w: 160,
				h: 136,
				rotation: 12,
				opacity: 0.92,
			},
		],
		texts: [
			{
				text: "Sweet Moments",
				x: 150,
				y: 1588,
				w: 900,
				fontSize: 82,
				fontFamily: '"Great Vibes", "Brush Script MT", cursive',
				fontWeight: "normal",
				fontStyle: "normal",
				color: "#b85b79",
				align: "center",
				letterSpacing: 2,
				rotation: 0,
			},
			{
				text: "WITH LOVE  ·  2026",
				x: 200,
				y: 1690,
				w: 800,
				fontSize: 24,
				fontFamily: '"Montserrat", sans-serif',
				fontWeight: "bold",
				fontStyle: "normal",
				color: "#c27a92",
				align: "center",
				letterSpacing: 6,
				rotation: 0,
			},
		],
	},
	{
		id: "gallery-wood-1",
		name: "3D Gallery Wood Frame",
		tag: "1 photo · 3D Frame",
		orientation: "landscape",
		background: "#f6f2e8",
		framePresetId: "gallery-wood",
		frameDepth: "deep",
		slots: [{ x: 140, y: 130, w: 1520, h: 860 }],
		ornaments: [],
		texts: [
			{
				text: "STUDIO PORTRAIT  ·  EDITION 01",
				x: 340,
				y: 1044,
				w: 1120,
				fontSize: 30,
				fontFamily: '"Cormorant Garamond", Georgia, serif',
				fontWeight: "bold",
				fontStyle: "normal",
				color: "#4a3828",
				align: "center",
				letterSpacing: 8,
				rotation: 0,
			},
		],
	},
	{
		id: "neon-party-4",
		name: "Neon Disco Night",
		tag: "4 photos · Party",
		orientation: "landscape",
		background: "#120f24",
		framePresetId: "neon-disco",
		frameDepth: "deep",
		slots: [
			{ x: 90, y: 90, w: 770, h: 430 },
			{ x: 940, y: 90, w: 770, h: 430 },
			{ x: 90, y: 560, w: 770, h: 430 },
			{ x: 940, y: 560, w: 770, h: 430 },
		],
		ornaments: [
			{
				presetId: "disco-ball",
				x: 822,
				y: 440,
				w: 156,
				h: 180,
				rotation: 0,
				opacity: 0.98,
			},
			{
				presetId: "sparkle-cluster",
				x: 1560,
				y: 978,
				w: 150,
				h: 150,
				rotation: 0,
				opacity: 0.95,
			},
		],
		texts: [
			{
				text: "AFTER HOURS PARTY",
				x: 300,
				y: 1024,
				w: 1200,
				fontSize: 74,
				fontFamily: '"Bebas Neue", Impact, sans-serif',
				fontWeight: "normal",
				fontStyle: "normal",
				color: "#69f3ff",
				align: "center",
				letterSpacing: 10,
				rotation: 0,
				strokeColor: "#ff4ba8",
				strokeWidth: 2,
				shadow: true,
			},
		],
	},
	{
		id: "editorial-cover-1",
		name: "Editorial Magazine",
		tag: "1 photo · Cover",
		orientation: "portrait",
		background: "#f3f1eb",
		framePresetId: "editorial-magazine",
		frameDepth: "soft",
		slots: [{ x: 80, y: 260, w: 1040, h: 1320 }],
		ornaments: [],
		texts: [
			{
				text: "ATELIER",
				x: 80,
				y: 104,
				w: 1040,
				fontSize: 128,
				fontFamily: '"DM Serif Display", Georgia, serif',
				fontWeight: "normal",
				fontStyle: "normal",
				color: "#222520",
				align: "center",
				letterSpacing: 18,
				rotation: 0,
			},
			{
				text: "CAPTURED LIVE  ·  4R COLLECTOR PRINT",
				x: 80,
				y: 1648,
				w: 1040,
				fontSize: 28,
				fontFamily: '"Montserrat", sans-serif',
				fontWeight: "bold",
				fontStyle: "normal",
				color: "#52584d",
				align: "center",
				letterSpacing: 6,
				rotation: 0,
			},
		],
	},
	{
		id: "vintage-postcard-2",
		name: "Vintage Postcard",
		tag: "2 photos · Retro",
		orientation: "landscape",
		background: "#f5ebd8",
		framePresetId: "vintage-postcard",
		frameDepth: "soft",
		slots: [
			{ x: 90, y: 110, w: 780, h: 860 },
			{ x: 930, y: 110, w: 780, h: 860 },
		],
		ornaments: [
			{
				presetId: "postmark-stamp",
				x: 1470,
				y: 952,
				w: 230,
				h: 172,
				rotation: -12,
				opacity: 0.88,
			},
			{
				presetId: "wax-seal",
				x: 830,
				y: 470,
				w: 140,
				h: 140,
				rotation: 6,
				opacity: 0.94,
			},
		],
		texts: [
			{
				text: "Greetings from Our Celebration",
				x: 110,
				y: 1018,
				w: 1280,
				fontSize: 64,
				fontFamily: '"Playfair Display", Georgia, serif',
				fontWeight: "bold",
				fontStyle: "italic",
				color: "#6b392e",
				align: "left",
				letterSpacing: 1,
				rotation: 0,
			},
		],
	},
	{
		id: "sage-boho-2",
		name: "Sage Botanical Duo",
		tag: "2 photos · Boho",
		orientation: "portrait",
		background: "#dde4d7",
		framePresetId: "sage-boho",
		frameDepth: "deep",
		slots: [
			{ x: 100, y: 110, w: 1000, h: 680 },
			{ x: 100, y: 840, w: 1000, h: 680 },
		],
		ornaments: [
			{
				presetId: "eucalyptus-sprig",
				x: 80,
				y: 1554,
				w: 240,
				h: 128,
				rotation: -6,
				opacity: 0.92,
			},
			{
				presetId: "terracotta-leaves",
				x: 920,
				y: 1536,
				w: 190,
				h: 180,
				rotation: 8,
				opacity: 0.92,
			},
		],
		texts: [
			{
				text: "Forever & Always",
				x: 220,
				y: 1574,
				w: 760,
				fontSize: 74,
				fontFamily: '"DM Serif Display", Georgia, serif',
				fontWeight: "normal",
				fontStyle: "italic",
				color: "#3f4f3c",
				align: "center",
				letterSpacing: 1,
				rotation: 0,
			},
			{
				text: "AUTUMN GARDEN  ·  2026",
				x: 240,
				y: 1676,
				w: 720,
				fontSize: 24,
				fontFamily: '"Montserrat", sans-serif',
				fontWeight: "bold",
				fontStyle: "normal",
				color: "#7a5743",
				align: "center",
				letterSpacing: 6,
				rotation: 0,
			},
		],
	},
	{
		id: "birthday-confetti-4",
		name: "Festive Celebration",
		tag: "4 photos · Birthday",
		orientation: "landscape",
		background: "#182338",
		framePresetId: "gold-confetti",
		frameDepth: "deep",
		slots: [
			{ x: 90, y: 90, w: 770, h: 430 },
			{ x: 940, y: 90, w: 770, h: 430 },
			{ x: 90, y: 560, w: 770, h: 430 },
			{ x: 940, y: 560, w: 770, h: 430 },
		],
		ornaments: [
			{
				presetId: "gold-balloons",
				x: 80,
				y: 938,
				w: 185,
				h: 220,
				rotation: -8,
				opacity: 0.98,
			},
			{
				presetId: "party-crown",
				x: 1510,
				y: 988,
				w: 185,
				h: 126,
				rotation: 10,
				opacity: 0.98,
			},
		],
		texts: [
			{
				text: "HAPPY BIRTHDAY!",
				x: 340,
				y: 1020,
				w: 1120,
				fontSize: 72,
				fontFamily: '"Montserrat", sans-serif',
				fontWeight: "bold",
				fontStyle: "normal",
				color: "#f6d884",
				align: "center",
				letterSpacing: 8,
				rotation: 0,
				shadow: true,
			},
			{
				text: "CHEERS TO ANOTHER AMAZING YEAR",
				x: 340,
				y: 1106,
				w: 1120,
				fontSize: 22,
				fontFamily: '"DM Sans", sans-serif',
				fontWeight: "bold",
				fontStyle: "normal",
				color: "#d6dce8",
				align: "center",
				letterSpacing: 5,
				rotation: 0,
			},
		],
	},
	{
		id: "classic-strip-6",
		name: "Dual 2x6 Photo Strip",
		tag: "6 photos · Classic",
		orientation: "portrait",
		background: "#ffffff",
		framePresetId: "white-gallery",
		frameDepth: "deep",
		slots: [
			{ x: 80, y: 90, w: 490, h: 460 },
			{ x: 630, y: 90, w: 490, h: 460 },
			{ x: 80, y: 590, w: 490, h: 460 },
			{ x: 630, y: 590, w: 490, h: 460 },
			{ x: 80, y: 1090, w: 490, h: 460 },
			{ x: 630, y: 1090, w: 490, h: 460 },
		],
		ornaments: [
			{
				presetId: "starburst-seal",
				x: 525,
				y: 1580,
				w: 150,
				h: 150,
				rotation: -8,
				opacity: 0.92,
			},
		],
		texts: [
			{
				text: "PHOTOBOOTH",
				x: 80,
				y: 1618,
				w: 440,
				fontSize: 40,
				fontFamily: '"DM Serif Display", Georgia, serif',
				fontWeight: "normal",
				fontStyle: "normal",
				color: "#252923",
				align: "center",
				letterSpacing: 4,
				rotation: 0,
			},
			{
				text: "PHOTOBOOTH",
				x: 680,
				y: 1618,
				w: 440,
				fontSize: 40,
				fontFamily: '"DM Serif Display", Georgia, serif',
				fontWeight: "normal",
				fontStyle: "normal",
				color: "#252923",
				align: "center",
				letterSpacing: 4,
				rotation: 0,
			},
		],
	},
];
