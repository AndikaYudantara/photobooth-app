import type { OrnamentItem } from "./templates";

export type OrnamentCategory =
	| "floral"
	| "romance"
	| "party"
	| "vintage"
	| "cute";

export type OrnamentPreset = {
	id: string;
	name: string;
	category: OrnamentCategory;
	defaultW: number;
	defaultH: number;
	svg: string;
	dataUrl: string;
};

export function svgToDataUrl(svg: string): string {
	return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function makePreset(
	id: string,
	name: string,
	category: OrnamentCategory,
	defaultW: number,
	defaultH: number,
	svg: string,
): OrnamentPreset {
	return {
		id,
		name,
		category,
		defaultW,
		defaultH,
		svg,
		dataUrl: svgToDataUrl(svg),
	};
}

export const ORNAMENT_CATEGORIES: { id: "all" | OrnamentCategory; label: string }[] = [
	{ id: "all", label: "All" },
	{ id: "floral", label: "Floral" },
	{ id: "romance", label: "Romance" },
	{ id: "party", label: "Party" },
	{ id: "vintage", label: "Vintage" },
	{ id: "cute", label: "Cute" },
];

export const ORNAMENT_PRESETS: OrnamentPreset[] = [
	// --- FLORAL ---
	makePreset(
		"gold-rose-corner",
		"Gold & Blush Rose",
		"floral",
		260,
		260,
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 220">
			<defs>
				<radialGradient id="rg1" cx="40%" cy="35%" r="65%">
					<stop offset="0%" stop-color="#f9dce0"/>
					<stop offset="55%" stop-color="#e39ba6"/>
					<stop offset="100%" stop-color="#b76474"/>
				</radialGradient>
				<linearGradient id="lg1" x1="0" y1="0" x2="1" y2="1">
					<stop offset="0%" stop-color="#8ea688"/>
					<stop offset="100%" stop-color="#4e694a"/>
				</linearGradient>
				<linearGradient id="gd1" x1="0" y1="0" x2="1" y2="1">
					<stop offset="0%" stop-color="#f2d68d"/>
					<stop offset="100%" stop-color="#b68938"/>
				</linearGradient>
			</defs>
			<g fill="url(#lg1)" stroke="#3d5439" stroke-width="1.5">
				<path d="M55 125 C20 110, 14 75, 45 58 C65 78, 70 105, 55 125 Z"/>
				<path d="M98 158 C88 192, 122 204, 146 180 C130 158, 114 152, 98 158 Z"/>
				<path d="M126 95 C158 76, 192 92, 198 122 C168 128, 142 115, 126 95 Z"/>
				<path d="M68 62 C78 24, 114 16, 134 38 C112 58, 92 66, 68 62 Z"/>
			</g>
			<g fill="none" stroke="url(#gd1)" stroke-width="2.5" stroke-linecap="round">
				<path d="M30 185 Q75 130 188 42"/>
				<path d="M92 142 Q145 142 190 165"/>
			</g>
			<g fill="url(#gd1)">
				<circle cx="176" cy="54" r="5"/>
				<circle cx="192" cy="68" r="3.5"/>
				<circle cx="42" cy="172" r="4"/>
				<circle cx="164" cy="156" r="4.5"/>
			</g>
			<g transform="translate(88 104)">
				<circle r="40" fill="url(#rg1)"/>
				<path d="M-24 -6 C-18 -28, 18 -30, 26 -8 C30 14, 6 28, -14 20 C-26 14, -28 -2, -16 -12 C-4 -20, 14 -14, 14 0 C14 12, -2 16, -8 6 C-12 0, -4 -8, 4 -4" fill="none" stroke="#fff0f3" stroke-width="2.6" stroke-linecap="round"/>
			</g>
			<g transform="translate(136 62) scale(0.58)">
				<circle r="38" fill="url(#rg1)"/>
				<path d="M-20 -4 C-14 -24, 16 -24, 22 -4 C24 14, 4 22, -12 14 C-18 8, -14 -8, 2 -10 C12 -10, 12 6, 0 6" fill="none" stroke="#fff0f3" stroke-width="3" stroke-linecap="round"/>
			</g>
			<g transform="translate(66 154) scale(0.48)">
				<circle r="36" fill="url(#rg1)"/>
				<path d="M-16 -2 C-12 -18, 14 -20, 18 -2 C20 12, 2 18, -10 10" fill="none" stroke="#fff0f3" stroke-width="3.2" stroke-linecap="round"/>
			</g>
		</svg>`,
	),
	makePreset(
		"eucalyptus-sprig",
		"Eucalyptus Sprig",
		"floral",
		280,
		150,
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 140">
			<path d="M18 112 Q125 65 262 24" fill="none" stroke="#536b54" stroke-width="3.2" stroke-linecap="round"/>
			<g fill="#87a286" stroke="#536b54" stroke-width="1.5">
				<ellipse cx="62" cy="72" rx="22" ry="13" transform="rotate(-38 62 72)"/>
				<ellipse cx="86" cy="102" rx="21" ry="12" transform="rotate(24 86 102)"/>
				<ellipse cx="118" cy="52" rx="23" ry="13" transform="rotate(-34 118 52)"/>
				<ellipse cx="144" cy="84" rx="22" ry="13" transform="rotate(20 144 84)"/>
				<ellipse cx="176" cy="36" rx="20" ry="12" transform="rotate(-28 176 36)"/>
				<ellipse cx="202" cy="64" rx="19" ry="11" transform="rotate(18 202 64)"/>
				<ellipse cx="232" cy="26" rx="16" ry="9" transform="rotate(-20 232 26)"/>
				<ellipse cx="252" cy="40" rx="13" ry="8" transform="rotate(14 252 40)"/>
			</g>
			<g fill="#d5b36a">
				<circle cx="102" cy="78" r="3.5"/>
				<circle cx="164" cy="56" r="3"/>
				<circle cx="218" cy="44" r="3.2"/>
			</g>
		</svg>`,
	),
	makePreset(
		"botanical-wreath",
		"Gold Wreath",
		"floral",
		250,
		250,
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 220">
			<defs>
				<linearGradient id="gw" x1="0" y1="0" x2="1" y2="1">
					<stop offset="0%" stop-color="#f3d88e"/>
					<stop offset="50%" stop-color="#c99b43"/>
					<stop offset="100%" stop-color="#9e7426"/>
				</linearGradient>
			</defs>
			<circle cx="110" cy="110" r="82" fill="none" stroke="url(#gw)" stroke-width="2.5"/>
			<circle cx="110" cy="110" r="74" fill="none" stroke="url(#gw)" stroke-width="1.2" stroke-dasharray="6 5"/>
			<g fill="url(#gw)">
				<ellipse cx="110" cy="24" rx="14" ry="6" transform="rotate(-12 110 24)"/>
				<ellipse cx="152" cy="36" rx="14" ry="6" transform="rotate(25 152 36)"/>
				<ellipse cx="182" cy="68" rx="14" ry="6" transform="rotate(58 182 68)"/>
				<ellipse cx="192" cy="110" rx="14" ry="6" transform="rotate(90 192 110)"/>
				<ellipse cx="180" cy="152" rx="14" ry="6" transform="rotate(122 180 152)"/>
				<ellipse cx="148" cy="182" rx="14" ry="6" transform="rotate(155 148 182)"/>
				<ellipse cx="110" cy="194" rx="14" ry="6" transform="rotate(180 110 194)"/>
				<ellipse cx="68" cy="182" rx="14" ry="6" transform="rotate(205 68 182)"/>
				<ellipse cx="38" cy="152" rx="14" ry="6" transform="rotate(238 38 152)"/>
				<ellipse cx="26" cy="110" rx="14" ry="6" transform="rotate(270 26 110)"/>
				<ellipse cx="38" cy="68" rx="14" ry="6" transform="rotate(302 38 68)"/>
				<ellipse cx="68" cy="36" rx="14" ry="6" transform="rotate(335 68 36)"/>
			</g>
		</svg>`,
	),
	makePreset(
		"pressed-daisy",
		"Pressed Daisy",
		"floral",
		180,
		180,
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180">
			<g transform="translate(90 90)">
				<g fill="#fffdf7" stroke="#ddd4c2" stroke-width="2">
					<ellipse cy="-46" rx="14" ry="30"/>
					<ellipse cy="-46" rx="14" ry="30" transform="rotate(36)"/>
					<ellipse cy="-46" rx="14" ry="30" transform="rotate(72)"/>
					<ellipse cy="-46" rx="14" ry="30" transform="rotate(108)"/>
					<ellipse cy="-46" rx="14" ry="30" transform="rotate(144)"/>
					<ellipse cy="-46" rx="14" ry="30" transform="rotate(180)"/>
					<ellipse cy="-46" rx="14" ry="30" transform="rotate(216)"/>
					<ellipse cy="-46" rx="14" ry="30" transform="rotate(252)"/>
					<ellipse cy="-46" rx="14" ry="30" transform="rotate(288)"/>
					<ellipse cy="-46" rx="14" ry="30" transform="rotate(324)"/>
				</g>
				<circle r="22" fill="#e8b84b" stroke="#c89228" stroke-width="2"/>
				<circle cx="-6" cy="-5" r="3" fill="#f9dd8a"/>
				<circle cx="7" cy="-3" r="2.5" fill="#f9dd8a"/>
				<circle cx="0" cy="7" r="2.5" fill="#c89228"/>
			</g>
		</svg>`,
	),
	makePreset(
		"terracotta-leaves",
		"Boho Leaves",
		"floral",
		230,
		220,
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 210">
			<path d="M40 190 Q86 112 170 30" fill="none" stroke="#8a5a44" stroke-width="3.2" stroke-linecap="round"/>
			<path d="M78 142 C44 128, 36 94, 62 72 C84 92, 92 118, 78 142 Z" fill="#d67f5e"/>
			<path d="M108 106 C138 118, 174 114, 188 86 C160 72, 128 80, 108 106 Z" fill="#8fa387"/>
			<path d="M126 76 C100 50, 104 20, 134 14 C150 38, 146 60, 126 76 Z" fill="#e5ba8a"/>
			<path d="M62 166 C94 176, 128 172, 144 146 C116 134, 84 140, 62 166 Z" fill="#c96b4d"/>
			<circle cx="176" cy="36" r="10" fill="#e8c37c"/>
			<circle cx="192" cy="54" r="6" fill="#d67f5e"/>
		</svg>`,
	),

	// --- ROMANCE / WEDDING ---
	makePreset(
		"ribbon-bow-pink",
		"Coquette Pink Bow",
		"romance",
		240,
		180,
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180">
			<defs>
				<linearGradient id="bp" x1="0" y1="0" x2="1" y2="1">
					<stop offset="0%" stop-color="#ffd9e4"/>
					<stop offset="55%" stop-color="#f2a2b8"/>
					<stop offset="100%" stop-color="#d87492"/>
				</linearGradient>
			</defs>
			<path d="M106 86 C86 124, 62 150, 44 166 L68 158 L76 172 C90 144, 106 116, 118 92 Z" fill="url(#bp)" stroke="#bd5c79" stroke-width="2"/>
			<path d="M134 86 C154 124, 178 150, 196 166 L172 158 L164 172 C150 144, 134 116, 122 92 Z" fill="url(#bp)" stroke="#bd5c79" stroke-width="2"/>
			<path d="M116 74 C76 26, 18 32, 22 76 C26 112, 74 108, 114 84 Z" fill="url(#bp)" stroke="#bd5c79" stroke-width="2.2"/>
			<path d="M124 74 C164 26, 222 32, 218 76 C214 112, 166 108, 126 84 Z" fill="url(#bp)" stroke="#bd5c79" stroke-width="2.2"/>
			<path d="M44 68 C58 58, 84 64, 104 78" fill="none" stroke="#fff2f6" stroke-width="3" stroke-linecap="round"/>
			<path d="M196 68 C182 58, 156 64, 136 78" fill="none" stroke="#fff2f6" stroke-width="3" stroke-linecap="round"/>
			<rect x="104" y="62" width="32" height="32" rx="12" fill="url(#bp)" stroke="#bd5c79" stroke-width="2.2"/>
		</svg>`,
	),
	makePreset(
		"ribbon-bow-gold",
		"Gold Satin Bow",
		"romance",
		240,
		180,
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180">
			<defs>
				<linearGradient id="bgold" x1="0" y1="0" x2="1" y2="1">
					<stop offset="0%" stop-color="#fbf0c4"/>
					<stop offset="50%" stop-color="#dfb760"/>
					<stop offset="100%" stop-color="#a87c2a"/>
				</linearGradient>
			</defs>
			<path d="M106 86 C86 124, 62 150, 44 166 L68 158 L76 172 C90 144, 106 116, 118 92 Z" fill="url(#bgold)" stroke="#8c631c" stroke-width="2"/>
			<path d="M134 86 C154 124, 178 150, 196 166 L172 158 L164 172 C150 144, 134 116, 122 92 Z" fill="url(#bgold)" stroke="#8c631c" stroke-width="2"/>
			<path d="M116 74 C76 26, 18 32, 22 76 C26 112, 74 108, 114 84 Z" fill="url(#bgold)" stroke="#8c631c" stroke-width="2.2"/>
			<path d="M124 74 C164 26, 222 32, 218 76 C214 112, 166 108, 126 84 Z" fill="url(#bgold)" stroke="#8c631c" stroke-width="2.2"/>
			<rect x="104" y="62" width="32" height="32" rx="12" fill="url(#bgold)" stroke="#8c631c" stroke-width="2.2"/>
		</svg>`,
	),
	makePreset(
		"wedding-rings",
		"Wedding Rings",
		"romance",
		210,
		150,
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 150">
			<defs>
				<linearGradient id="wr" x1="0" y1="0" x2="1" y2="1">
					<stop offset="0%" stop-color="#fff4c7"/>
					<stop offset="48%" stop-color="#d8ab4e"/>
					<stop offset="100%" stop-color="#9b6e1d"/>
				</linearGradient>
			</defs>
			<circle cx="80" cy="84" r="46" fill="none" stroke="url(#wr)" stroke-width="11"/>
			<circle cx="132" cy="84" r="46" fill="none" stroke="url(#wr)" stroke-width="11"/>
			<polygon points="80,14 96,30 80,44 64,30" fill="#eef9ff" stroke="#a5cbe0" stroke-width="2"/>
			<polygon points="80,14 88,30 80,44 72,30" fill="#ffffff" opacity="0.85"/>
			<path d="M80 4 L80 10 M54 20 L60 24 M106 20 L100 24" stroke="#f5d98a" stroke-width="2.5" stroke-linecap="round"/>
		</svg>`,
	),
	makePreset(
		"delicate-hearts",
		"Blush Hearts",
		"romance",
		190,
		170,
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 190 170">
			<path d="M78 136 C36 106, 20 74, 34 52 C46 34, 70 38, 78 56 C86 38, 110 34, 122 52 C136 74, 120 106, 78 136 Z" fill="#e57d93" stroke="#b94e67" stroke-width="2.5"/>
			<path d="M142 94 C122 79, 114 64, 121 53 C127 44, 138 46, 142 54 C146 46, 157 44, 163 53 C170 64, 162 79, 142 94 Z" fill="#f3b6c3" stroke="#c86b82" stroke-width="2"/>
			<path d="M126 144 C114 135, 110 126, 114 120 C118 115, 124 116, 126 121 C128 116, 134 115, 138 120 C142 126, 138 135, 126 144 Z" fill="#e4b968"/>
		</svg>`,
	),
	makePreset(
		"wax-seal",
		"Crimson Wax Seal",
		"romance",
		170,
		170,
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 170 170">
			<defs>
				<radialGradient id="ws" cx="35%" cy="30%" r="70%">
					<stop offset="0%" stop-color="#c94650"/>
					<stop offset="65%" stop-color="#8f212b"/>
					<stop offset="100%" stop-color="#61121a"/>
				</radialGradient>
			</defs>
			<path d="M85 10 C110 8, 136 22, 150 42 C164 62, 160 95, 152 118 C144 142, 115 158, 86 160 C55 162, 26 146, 16 120 C6 94, 10 62, 24 40 C38 20, 62 12, 85 10 Z" fill="url(#ws)"/>
			<circle cx="85" cy="85" r="54" fill="none" stroke="#d97a82" stroke-width="3" opacity="0.7"/>
			<path d="M85 112 C62 96, 54 79, 62 68 C68 59, 80 62, 85 71 C90 62, 102 59, 108 68 C116 79, 108 96, 85 112 Z" fill="none" stroke="#f0c8cb" stroke-width="3.5"/>
		</svg>`,
	),
	makePreset(
		"ornate-divider",
		"Gold Divider",
		"romance",
		360,
		72,
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 72">
			<defs>
				<linearGradient id="od" x1="0" y1="0" x2="1" y2="0">
					<stop offset="0%" stop-color="#b68938" stop-opacity="0.2"/>
					<stop offset="50%" stop-color="#f2d68d"/>
					<stop offset="100%" stop-color="#b68938" stop-opacity="0.2"/>
				</linearGradient>
			</defs>
			<line x1="16" y1="36" x2="138" y2="36" stroke="url(#od)" stroke-width="2.5"/>
			<line x1="222" y1="36" x2="344" y2="36" stroke="url(#od)" stroke-width="2.5"/>
			<path d="M144 36 C154 18, 170 18, 180 36 C190 54, 206 54, 216 36 C206 18, 190 18, 180 36 C170 54, 154 54, 144 36 Z" fill="none" stroke="#d5aa53" stroke-width="2.5"/>
			<polygon points="180,22 190,36 180,50 170,36" fill="#e8c36c"/>
			<circle cx="122" cy="36" r="3.5" fill="#d5aa53"/>
			<circle cx="238" cy="36" r="3.5" fill="#d5aa53"/>
		</svg>`,
	),

	// --- PARTY / CELEBRATION ---
	makePreset(
		"disco-ball",
		"Disco Ball",
		"party",
		200,
		230,
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 230">
			<defs>
				<radialGradient id="db" cx="35%" cy="30%" r="70%">
					<stop offset="0%" stop-color="#ffffff"/>
					<stop offset="45%" stop-color="#c6d8ec"/>
					<stop offset="100%" stop-color="#536885"/>
				</radialGradient>
			</defs>
			<line x1="100" y1="0" x2="100" y2="52" stroke="#b9c7d9" stroke-width="4"/>
			<circle cx="100" cy="128" r="76" fill="url(#db)" stroke="#485d78" stroke-width="2.5"/>
			<g fill="none" stroke="#ffffff" stroke-width="1.6" opacity="0.72">
				<ellipse cx="100" cy="128" rx="76" ry="24"/>
				<ellipse cx="100" cy="128" rx="76" ry="50"/>
				<ellipse cx="100" cy="128" rx="28" ry="76"/>
				<ellipse cx="100" cy="128" rx="54" ry="76"/>
				<line x1="24" y1="128" x2="176" y2="128"/>
				<line x1="100" y1="52" x2="100" y2="204"/>
			</g>
			<g fill="#ffffff">
				<path d="M40 72 L44 82 L54 86 L44 90 L40 100 L36 90 L26 86 L36 82 Z"/>
				<path d="M168 62 L171 69 L178 72 L171 75 L168 82 L165 75 L158 72 L165 69 Z"/>
				<path d="M162 174 L165 182 L173 185 L165 188 L162 196 L159 188 L151 185 L159 182 Z"/>
			</g>
		</svg>`,
	),
	makePreset(
		"gold-balloons",
		"Gold Balloons",
		"party",
		220,
		260,
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 260">
			<defs>
				<radialGradient id="bl1" cx="35%" cy="30%" r="68%">
					<stop offset="0%" stop-color="#fff4cc"/>
					<stop offset="55%" stop-color="#dfa944"/>
					<stop offset="100%" stop-color="#9e6d1c"/>
				</radialGradient>
				<radialGradient id="bl2" cx="35%" cy="30%" r="68%">
					<stop offset="0%" stop-color="#ffffff"/>
					<stop offset="60%" stop-color="#ece2d0"/>
					<stop offset="100%" stop-color="#b8aa95"/>
				</radialGradient>
			</defs>
			<path d="M74 156 Q86 204 108 248 M148 164 Q134 206 112 248 M112 132 Q112 190 110 248" fill="none" stroke="#c59c4a" stroke-width="2.2"/>
			<ellipse cx="70" cy="96" rx="44" ry="54" fill="url(#bl2)" stroke="#a89882" stroke-width="1.8"/>
			<ellipse cx="152" cy="108" rx="42" ry="52" fill="url(#bl1)" stroke="#9a6b1d" stroke-width="1.8"/>
			<ellipse cx="112" cy="70" rx="46" ry="58" fill="url(#bl1)" stroke="#9a6b1d" stroke-width="2"/>
			<ellipse cx="96" cy="48" rx="10" ry="18" fill="#ffffff" opacity="0.45" transform="rotate(-18 96 48)"/>
		</svg>`,
	),
	makePreset(
		"champagne-toast",
		"Champagne Toast",
		"party",
		210,
		220,
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 220">
			<g transform="rotate(-14 82 126)">
				<path d="M58 46 L94 46 L88 118 C87 132, 65 132, 64 118 Z" fill="#fff6d6" stroke="#c59b43" stroke-width="3"/>
				<path d="M62 72 L90 72 L87 116 C86 126, 66 126, 65 116 Z" fill="#f3cd6d" opacity="0.8"/>
				<line x1="76" y1="130" x2="76" y2="184" stroke="#c59b43" stroke-width="3.5"/>
				<ellipse cx="76" cy="186" rx="22" ry="6" fill="#e8c36c" stroke="#b68938" stroke-width="2"/>
			</g>
			<g transform="rotate(14 128 126)">
				<path d="M116 46 L152 46 L146 118 C145 132, 123 132, 122 118 Z" fill="#fff6d6" stroke="#c59b43" stroke-width="3"/>
				<path d="M120 72 L148 72 L145 116 C144 126, 124 126, 123 116 Z" fill="#f3cd6d" opacity="0.8"/>
				<line x1="134" y1="130" x2="134" y2="184" stroke="#c59b43" stroke-width="3.5"/>
				<ellipse cx="134" cy="186" rx="22" ry="6" fill="#e8c36c" stroke="#b68938" stroke-width="2"/>
			</g>
			<g fill="#f5d57a">
				<path d="M105 14 L108 24 L118 27 L108 30 L105 40 L102 30 L92 27 L102 24 Z"/>
				<circle cx="88" cy="24" r="3"/>
				<circle cx="122" cy="22" r="3.5"/>
			</g>
		</svg>`,
	),
	makePreset(
		"confetti-burst",
		"Confetti Burst",
		"party",
		280,
		180,
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 180">
			<g>
				<circle cx="34" cy="48" r="8" fill="#e8be5a"/>
				<circle cx="110" cy="28" r="6" fill="#e67e8f"/>
				<circle cx="194" cy="44" r="9" fill="#f5d98a"/>
				<circle cx="248" cy="78" r="7" fill="#6cc5d9"/>
				<circle cx="72" cy="134" r="7" fill="#f5d98a"/>
				<circle cx="164" cy="144" r="8" fill="#e67e8f"/>
				<circle cx="222" cy="138" r="6" fill="#e8be5a"/>
				<rect x="64" y="64" width="18" height="8" rx="3" fill="#6cc5d9" transform="rotate(-28 64 64)"/>
				<rect x="142" y="62" width="22" height="8" rx="3" fill="#e8be5a" transform="rotate(32 142 62)"/>
				<rect x="218" y="28" width="16" height="8" rx="3" fill="#e67e8f" transform="rotate(-18 218 28)"/>
				<rect x="108" y="102" width="20" height="8" rx="3" fill="#b48be8" transform="rotate(18 108 102)"/>
				<polygon points="44,104 54,120 34,120" fill="#b48be8" transform="rotate(20 44 112)"/>
				<polygon points="184,96 196,112 174,112" fill="#6cc5d9" transform="rotate(-15 184 104)"/>
				<path d="M22 148 Q42 126 58 144 T94 148" fill="none" stroke="#e8be5a" stroke-width="3.5" stroke-linecap="round"/>
				<path d="M210 102 Q230 82 246 100 T270 102" fill="none" stroke="#e67e8f" stroke-width="3.5" stroke-linecap="round"/>
			</g>
		</svg>`,
	),
	makePreset(
		"sparkle-cluster",
		"Gold Sparkles",
		"party",
		200,
		200,
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
			<defs>
				<linearGradient id="sp" x1="0" y1="0" x2="1" y2="1">
					<stop offset="0%" stop-color="#fff8d6"/>
					<stop offset="50%" stop-color="#eec45c"/>
					<stop offset="100%" stop-color="#b58325"/>
				</linearGradient>
			</defs>
			<path d="M88 22 C92 64, 108 80, 150 84 C108 88, 92 104, 88 146 C84 104, 68 88, 26 84 C68 80, 84 64, 88 22 Z" fill="url(#sp)"/>
			<path d="M154 112 C156 132, 164 140, 184 142 C164 144, 156 152, 154 172 C152 152, 144 144, 124 142 C144 140, 152 132, 154 112 Z" fill="url(#sp)"/>
			<path d="M44 134 C45 148, 51 154, 65 155 C51 156, 45 162, 44 176 C43 162, 37 156, 23 155 C37 154, 43 148, 44 134 Z" fill="url(#sp)"/>
			<circle cx="146" cy="42" r="5" fill="#fff2bf"/>
		</svg>`,
	),
	makePreset(
		"party-crown",
		"Golden Crown",
		"party",
		220,
		150,
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 150">
			<defs>
				<linearGradient id="cr" x1="0" y1="0" x2="0" y2="1">
					<stop offset="0%" stop-color="#fff0b3"/>
					<stop offset="55%" stop-color="#dfae43"/>
					<stop offset="100%" stop-color="#9e6d17"/>
				</linearGradient>
			</defs>
			<path d="M24 116 L16 42 L68 78 L110 26 L152 78 L204 42 L196 116 Z" fill="url(#cr)" stroke="#8b5e12" stroke-width="3" stroke-linejoin="round"/>
			<rect x="24" y="114" width="172" height="20" rx="5" fill="url(#cr)" stroke="#8b5e12" stroke-width="3"/>
			<circle cx="16" cy="36" r="8" fill="#fff2bf" stroke="#9e6d17" stroke-width="2"/>
			<circle cx="110" cy="20" r="10" fill="#fff2bf" stroke="#9e6d17" stroke-width="2"/>
			<circle cx="204" cy="36" r="8" fill="#fff2bf" stroke="#9e6d17" stroke-width="2"/>
			<circle cx="110" cy="96" r="7" fill="#d94e67"/>
			<circle cx="64" cy="100" r="5" fill="#5fb4d9"/>
			<circle cx="156" cy="100" r="5" fill="#5fb4d9"/>
		</svg>`,
	),

	// --- VINTAGE / EDITORIAL ---
	makePreset(
		"postmark-stamp",
		"Air Mail Postmark",
		"vintage",
		240,
		180,
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180">
			<g fill="none" stroke="#8a3b36" opacity="0.82">
				<circle cx="86" cy="90" r="64" stroke-width="3"/>
				<circle cx="86" cy="90" r="52" stroke-width="1.5" stroke-dasharray="4 4"/>
				<line x1="28" y1="74" x2="144" y2="74" stroke-width="1.5"/>
				<line x1="28" y1="106" x2="144" y2="106" stroke-width="1.5"/>
				<path d="M148 64 Q174 52 198 64 T234 64" stroke-width="2.5"/>
				<path d="M148 82 Q174 70 198 82 T234 82" stroke-width="2.5"/>
				<path d="M148 100 Q174 88 198 100 T234 100" stroke-width="2.5"/>
				<path d="M148 118 Q174 106 198 118 T234 118" stroke-width="2.5"/>
			</g>
			<text x="86" y="95" text-anchor="middle" font-family="Courier New, monospace" font-size="16" font-weight="700" fill="#8a3b36" opacity="0.85">AIR MAIL</text>
			<text x="86" y="64" text-anchor="middle" font-family="Courier New, monospace" font-size="11" font-weight="700" fill="#8a3b36" opacity="0.85">PHOTOBOOTH</text>
			<text x="86" y="124" text-anchor="middle" font-family="Courier New, monospace" font-size="11" font-weight="700" fill="#8a3b36" opacity="0.85">SPECIAL</text>
		</svg>`,
	),
	makePreset(
		"washi-tape",
		"Washi Tape",
		"vintage",
		260,
		72,
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 72">
			<path d="M12 10 L248 10 L242 22 L250 36 L243 48 L249 62 L11 62 L18 48 L10 36 L17 22 Z" fill="#e6dcc6" fill-opacity="0.86" stroke="#c8bb9e" stroke-width="1.5"/>
			<g stroke="#b89a6e" stroke-width="1.6" opacity="0.55">
				<line x1="28" y1="14" x2="18" y2="58"/>
				<line x1="56" y1="14" x2="46" y2="58"/>
				<line x1="84" y1="14" x2="74" y2="58"/>
				<line x1="112" y1="14" x2="102" y2="58"/>
				<line x1="140" y1="14" x2="130" y2="58"/>
				<line x1="168" y1="14" x2="158" y2="58"/>
				<line x1="196" y1="14" x2="186" y2="58"/>
				<line x1="224" y1="14" x2="214" y2="58"/>
			</g>
		</svg>`,
	),
	makePreset(
		"camera-badge",
		"Retro Camera",
		"vintage",
		190,
		150,
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 190 150">
			<rect x="20" y="38" width="150" height="94" rx="14" fill="#2d312c" stroke="#d8c39e" stroke-width="3"/>
			<rect x="20" y="38" width="150" height="30" rx="10" fill="#d8c39e"/>
			<rect x="44" y="24" width="38" height="16" rx="4" fill="#b79f78"/>
			<rect x="134" y="28" width="20" height="12" rx="3" fill="#d66b50"/>
			<circle cx="95" cy="88" r="32" fill="#424840" stroke="#e4d6bb" stroke-width="4"/>
			<circle cx="95" cy="88" r="20" fill="#1d221d" stroke="#8a9688" stroke-width="2"/>
			<circle cx="88" cy="81" r="6" fill="#ffffff" opacity="0.45"/>
			<rect x="136" y="47" width="22" height="12" rx="3" fill="#2d312c"/>
		</svg>`,
	),
	makePreset(
		"film-reel",
		"35mm Film Accent",
		"vintage",
		260,
		96,
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 96">
			<rect x="8" y="8" width="244" height="80" rx="6" fill="#1f1f1d" stroke="#44423b" stroke-width="2"/>
			<g fill="#f4efe4">
				<rect x="20" y="15" width="14" height="10" rx="2"/>
				<rect x="52" y="15" width="14" height="10" rx="2"/>
				<rect x="84" y="15" width="14" height="10" rx="2"/>
				<rect x="116" y="15" width="14" height="10" rx="2"/>
				<rect x="148" y="15" width="14" height="10" rx="2"/>
				<rect x="180" y="15" width="14" height="10" rx="2"/>
				<rect x="212" y="15" width="14" height="10" rx="2"/>
				<rect x="20" y="71" width="14" height="10" rx="2"/>
				<rect x="52" y="71" width="14" height="10" rx="2"/>
				<rect x="84" y="71" width="14" height="10" rx="2"/>
				<rect x="116" y="71" width="14" height="10" rx="2"/>
				<rect x="148" y="71" width="14" height="10" rx="2"/>
				<rect x="180" y="71" width="14" height="10" rx="2"/>
				<rect x="212" y="71" width="14" height="10" rx="2"/>
			</g>
			<text x="130" y="54" text-anchor="middle" font-family="Courier New, monospace" font-size="18" font-weight="700" fill="#e6a64d" letter-spacing="4">35MM · ISO 400</text>
		</svg>`,
	),
	makePreset(
		"corner-flourish",
		"Art Deco Corner",
		"vintage",
		190,
		190,
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 190 190">
			<g fill="none" stroke="#d8ae55" stroke-linecap="square">
				<path d="M18 172 L18 18 L172 18" stroke-width="5"/>
				<path d="M34 152 L34 34 L152 34" stroke-width="2.5"/>
				<path d="M18 56 L56 56 L56 18" stroke-width="2.5"/>
				<path d="M34 78 L78 78 L78 34" stroke-width="1.8"/>
				<line x1="18" y1="18" x2="72" y2="72" stroke-width="2"/>
			</g>
			<polygon points="48,48 56,56 48,64 40,56" fill="#f3d689"/>
		</svg>`,
	),
	makePreset(
		"starburst-seal",
		"Memories Seal",
		"vintage",
		190,
		190,
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 190 190">
			<defs>
				<radialGradient id="sb" cx="40%" cy="35%" r="65%">
					<stop offset="0%" stop-color="#f7df99"/>
					<stop offset="65%" stop-color="#cfa044"/>
					<stop offset="100%" stop-color="#9e7122"/>
				</radialGradient>
			</defs>
			<polygon points="95,10 109,28 132,18 136,41 160,42 154,65 176,76 162,95 176,114 154,125 160,148 136,149 132,172 109,162 95,180 81,162 58,172 54,149 30,148 36,125 14,114 28,95 14,76 36,65 30,42 54,41 58,18 81,28" fill="url(#sb)" stroke="#885e16" stroke-width="2"/>
			<circle cx="95" cy="95" r="56" fill="none" stroke="#fff4cc" stroke-width="2" stroke-dasharray="4 3"/>
			<text x="95" y="90" text-anchor="middle" font-family="Georgia, serif" font-size="18" font-weight="700" fill="#463008" letter-spacing="2">GOOD</text>
			<text x="95" y="112" text-anchor="middle" font-family="Georgia, serif" font-size="16" font-weight="700" fill="#463008" letter-spacing="2">TIMES</text>
		</svg>`,
	),

	// --- CUTE / FUN ---
	makePreset(
		"cute-stars",
		"Doodle Stars",
		"cute",
		210,
		180,
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 180">
			<polygon points="78,24 91,58 128,60 99,82 109,118 78,97 47,118 57,82 28,60 65,58" fill="#ffd666" stroke="#d49622" stroke-width="3" stroke-linejoin="round"/>
			<polygon points="154,84 162,104 184,106 167,119 173,140 154,128 135,140 141,119 124,106 146,104" fill="#ff9eb5" stroke="#cf5b79" stroke-width="2.5" stroke-linejoin="round"/>
			<polygon points="152,24 157,36 170,37 160,45 163,58 152,51 141,58 144,45 134,37 147,36" fill="#89d6f0" stroke="#3f93b0" stroke-width="2" stroke-linejoin="round"/>
		</svg>`,
	),
	makePreset(
		"paperclip-pin",
		"Photo Paperclip",
		"cute",
		95,
		200,
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 95 200">
			<path d="M30 62 L30 144 C30 166, 65 166, 65 144 L65 44 C65 18, 22 18, 22 44 L22 138 C22 152, 42 152, 42 138 L42 66" fill="none" stroke="#c7b278" stroke-width="8" stroke-linecap="round"/>
			<path d="M30 62 L30 144 C30 166, 65 166, 65 144 L65 44 C65 18, 22 18, 22 44 L22 138 C22 152, 42 152, 42 138 L42 66" fill="none" stroke="#fff2c8" stroke-width="2.5" stroke-linecap="round"/>
		</svg>`,
	),
	makePreset(
		"butterfly-gold",
		"Lilac Butterfly",
		"cute",
		200,
		170,
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 170">
			<defs>
				<linearGradient id="bf" x1="0" y1="0" x2="1" y2="1">
					<stop offset="0%" stop-color="#f2d5f7"/>
					<stop offset="55%" stop-color="#c495de"/>
					<stop offset="100%" stop-color="#8b5bb0"/>
				</linearGradient>
			</defs>
			<path d="M96 82 C62 24, 10 24, 18 76 C24 108, 66 106, 94 90 Z" fill="url(#bf)" stroke="#d9b25b" stroke-width="2.5"/>
			<path d="M104 82 C138 24, 190 24, 182 76 C176 108, 134 106, 106 90 Z" fill="url(#bf)" stroke="#d9b25b" stroke-width="2.5"/>
			<path d="M96 92 C66 104, 34 132, 52 150 C68 164, 92 140, 98 106 Z" fill="url(#bf)" stroke="#d9b25b" stroke-width="2.5"/>
			<path d="M104 92 C134 104, 166 132, 148 150 C132 164, 108 140, 102 106 Z" fill="url(#bf)" stroke="#d9b25b" stroke-width="2.5"/>
			<ellipse cx="100" cy="96" rx="6" ry="30" fill="#5e3e7a"/>
			<path d="M97 68 Q84 44 74 42 M103 68 Q116 44 126 42" fill="none" stroke="#5e3e7a" stroke-width="2.2" stroke-linecap="round"/>
			<circle cx="52" cy="68" r="7" fill="#fff3d1" opacity="0.7"/>
			<circle cx="148" cy="68" r="7" fill="#fff3d1" opacity="0.7"/>
		</svg>`,
	),
];

export function findOrnamentPreset(id?: string): OrnamentPreset | undefined {
	return id ? ORNAMENT_PRESETS.find((item) => item.id === id) : undefined;
}

export function resolveOrnamentSrc(item: OrnamentItem): string | undefined {
	if (item.src) return item.src;
	return findOrnamentPreset(item.presetId)?.dataUrl;
}
