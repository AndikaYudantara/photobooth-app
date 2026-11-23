import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

let server;
let templatesMod;
let presetsMod;
let ornamentsMod;
let renderMod;

before(async () => {
	server = await createServer({
		configFile: false,
		logLevel: "silent",
		server: { middlewareMode: true },
		appType: "custom",
	});
	templatesMod = await server.ssrLoadModule("/src/templates.ts");
	presetsMod = await server.ssrLoadModule("/src/frame-presets.ts");
	ornamentsMod = await server.ssrLoadModule("/src/ornaments.ts");
	renderMod = await server.ssrLoadModule("/src/frame-render.ts");
});

after(async () => {
	await server?.close();
});

test("every starter preset has valid frame preset, ornament IDs, and in-bounds slots", () => {
	const { STARTER_PRESETS, findFramePreset } = presetsMod;
	const { findOrnamentPreset } = ornamentsMod;
	const { sizeOf } = templatesMod;

	assert.ok(STARTER_PRESETS.length >= 10);
	for (const preset of STARTER_PRESETS) {
		const frame = findFramePreset(preset.framePresetId);
		assert.ok(frame, `Missing frame preset ${preset.framePresetId} for ${preset.id}`);
		const { width, height } = sizeOf(preset.orientation);
		assert.ok(preset.slots.length > 0, `Preset ${preset.id} must have slots`);
		for (const slot of preset.slots) {
			assert.ok(slot.x >= 0 && slot.y >= 0, `Negative slot coords in ${preset.id}`);
			assert.ok(
				slot.x + slot.w <= width && slot.y + slot.h <= height,
				`Slot overflows canvas in ${preset.id}`,
			);
		}
		for (const orn of preset.ornaments) {
			assert.ok(
				findOrnamentPreset(orn.presetId),
				`Missing ornament preset ${orn.presetId} in ${preset.id}`,
			);
		}
	}
});

test("buildFrameSvg punches transparent cutouts for all frame presets and returns null for none", () => {
	const { FRAME_PRESETS, buildFrameSvg } = presetsMod;
	const slots = [
		{ x: 90, y: 80, w: 770, h: 450 },
		{ x: 940, y: 80, w: 770, h: 450 },
	];

	assert.equal(buildFrameSvg("none", 1800, 1200, slots, "#ffffff", "deep"), null);

	for (const preset of FRAME_PRESETS) {
		if (preset.id === "none") continue;
		const svg = buildFrameSvg(
			preset.id,
			1800,
			1200,
			slots,
			preset.defaultBackground,
			"deep",
		);
		assert.ok(svg && svg.startsWith("<svg"), `Invalid SVG for ${preset.id}`);
		assert.ok(
			svg.includes('mask="url(#frameCutout)"'),
			`Missing cutout mask for ${preset.id}`,
		);
		assert.ok(
			svg.includes('<rect x="90" y="80" width="770" height="450" fill="black"/>'),
			`Missing slot window cutout for ${preset.id}`,
		);
	}
});

test("normalizeTemplate and templateToLayout preserve legacy backgroundImage as frameImage and defaults", () => {
	const { normalizeTemplate, templateToLayout } = templatesMod;
	const legacy = {
		id: "old-1",
		name: "Legacy Frame",
		orientation: "landscape",
		background: "#ffffff",
		backgroundImage: "data:image/png;base64,abc",
		slots: [{ id: "s1", x: 50, y: 50, w: 600, h: 400 }],
	};

	const normalized = normalizeTemplate(legacy);
	assert.equal(normalized.frameImage, "data:image/png;base64,abc");
	assert.equal(normalized.backgroundImage, undefined);
	assert.equal(normalized.frameDepth, "deep");
	assert.equal(normalized.framePresetId, "none");
	assert.deepEqual(normalized.ornaments, []);
	assert.deepEqual(normalized.texts, []);

	const layout = templateToLayout(legacy);
	assert.equal(layout.frameImage, "data:image/png;base64,abc");
	assert.equal(layout.frameDepth, "deep");
	assert.equal(layout.width, 1800);
	assert.equal(layout.height, 1200);
});

test("wrapTextLines wraps long lines and preserves explicit line breaks", () => {
	const { wrapTextLines } = renderMod;
	const measure = (text) => text.length * 10;
	assert.deepEqual(
		wrapTextLines(measure, "Happy Wedding Day\nClara & Daniel", 120),
		["Happy", "Wedding Day", "Clara &", "Daniel"],
	);
});
