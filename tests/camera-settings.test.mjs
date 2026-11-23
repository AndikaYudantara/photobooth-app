import { test } from "node:test";
import assert from "node:assert/strict";
import {
	encodeHex,
	parseCameraSettings,
	validatePropertyWrite,
} from "../src/camera-settings.mjs";

test("decodes camera settings, advertised ISO choices, and all properties", () => {
	const settings = parseCameraSettings({
		properties: [
			{
				code: "D21E",
				type: 6,
				form: 2,
				enabled: 1,
				writeMethod: "incremental",
				current: "E8030000",
				values: ["FFFFFF00", "E8030000", "E2040000", "19000000", "invalid"],
			},
			{
				code: "D20D",
				type: 6,
				enabled: 1,
				writeMethod: "incremental",
				current: "1E000100",
			},
			{
				code: "5007",
				type: 4,
				enabled: 1,
				writeMethod: "incremental",
				form: 1,
				current: "1801",
				range: { min: "B400", max: "9808", step: "0100" },
			},
			{
				code: "5005",
				type: 4,
				enabled: 1,
				getSet: 1,
				writeMethod: "direct",
				form: 2,
				current: "0200",
				values: ["0200", "0400", "1080"],
			},
			{
				code: "5010",
				type: 3,
				enabled: 1,
				writeMethod: "incremental",
				form: 1,
				current: "0000",
				range: { min: "B3FE", max: "4D01", step: "4D01" },
			},
			{
				code: "D21C",
				type: 1,
				enabled: 1,
				getSet: 1,
				writeMethod: "direct",
				form: 1,
				current: "00",
				range: { min: "FE", max: "02", step: "01" },
			},
			{
				code: "500A",
				type: 4,
				enabled: 1,
				getSet: 0,
				writeMethod: "unavailable",
				current: "0680",
			},
			{
				code: "D299",
				type: 2,
				enabled: 1,
				getSet: 1,
				boolean: true,
				writeMethod: "direct",
				current: "01",
			},
			{
				code: "D215",
				type: 4,
				enabled: 1,
				writeMethod: "unavailable",
				current: "0000",
			},
			{
				code: "D20E",
				type: 2,
				enabled: 1,
				writeMethod: "unavailable",
				current: "07",
			},
			{
				code: "D218",
				type: 2,
				enabled: 1,
				writeMethod: "unavailable",
				current: "64",
			},
		],
	});

	assert.equal(settings.iso, 1000);
	assert.deepEqual(settings.isoChoices, [16777215, 1000, 1250]);
	assert.equal(settings.shutter, "1/30 s");
	assert.equal(settings.shutterAvailable, true);
	assert.equal(settings.aperture, "f/2.8");
	assert.equal(settings.battery, 100);

	const byCode = new Map(settings.properties.map((p) => [p.code, p]));
	assert.equal(byCode.has("D215"), false);
	assert.equal(byCode.has("D20E"), false);
	assert.equal(byCode.has("D218"), false);

	// White balance direct enum
	const wb = byCode.get("5005");
	assert.equal(wb.label, "White balance");
	assert.equal(wb.writable, true);
	assert.equal(wb.control, "select");
	assert.equal(wb.displayValue, "Auto");
	assert.deepEqual(wb.options, [
		{ hex: "0200", label: "Auto" },
		{ hex: "0400", label: "Daylight" },
		{ hex: "1080", label: "Cloudy" },
	]);

	// Aperture incremental range -> stepper-select bounded by f/1.8..f/22.0
	const ap = byCode.get("5007");
	assert.equal(ap.control, "stepper-select");
	assert.equal(ap.writable, true);
	assert.equal(ap.options[0].hex, "B400"); // f/1.8
	assert.equal(ap.options[ap.options.length - 1].hex, "9808"); // f/22.0

	// Exposure compensation signed 16-bit range
	const ev = byCode.get("5010");
	assert.equal(ev.control, "select");
	assert.deepEqual(ev.options, [
		{ hex: "B3FE", label: "-0.3 EV" },
		{ hex: "0000", label: "0.0 EV" },
		{ hex: "4D01", label: "+0.3 EV" },
	]);

	// WB A-B shift signed 8-bit range
	const ab = byCode.get("D21C");
	assert.deepEqual(
		ab.options.map((o) => o.label),
		["B2", "B1", "0", "A1", "A2"],
	);

	// Focus mode unavailable -> read-only status
	const fm = byCode.get("500A");
	assert.equal(fm.writable, false);
	assert.equal(fm.control, "readonly");
	assert.equal(fm.displayValue, "DMF");

	// Custom boolean property
	const customBool = byCode.get("D299");
	assert.equal(customBool.writable, true);
	assert.equal(customBool.control, "boolean");
	assert.equal(customBool.displayValue, "On");
});

test("validatePropertyWrite enforces writeMethod, forms, and shutter/boolean rules", () => {
	const settings = parseCameraSettings({
		properties: [
			{
				code: "5005",
				type: 4,
				enabled: 1,
				writeMethod: "direct",
				form: 2,
				current: "0200",
				values: ["0200", "0400"],
			},
			{
				code: "D20D",
				type: 6,
				enabled: 1,
				writeMethod: "incremental",
				current: "1E000100",
			},
			{
				code: "500A",
				type: 4,
				enabled: 1,
				writeMethod: "unavailable",
				current: "0680",
			},
			{
				code: "D299",
				type: 2,
				enabled: 1,
				boolean: true,
				writeMethod: "direct",
				current: "00",
			},
		],
	});

	assert.deepEqual(validatePropertyWrite(settings, "5005", "0400"), {
		code: "5005",
		valueHex: "0400",
		label: "White balance",
	});
	assert.throws(() => validatePropertyWrite(settings, "5005", "0600"));
	assert.throws(() => validatePropertyWrite(settings, "500A", "0200"));
	assert.deepEqual(validatePropertyWrite(settings, "D299", "01"), {
		code: "D299",
		valueHex: "01",
		label: "Property D299",
	});
	assert.throws(() => validatePropertyWrite(settings, "D299", "02"));
	// Shutter speed accepts valid fraction, rejects Bulb (00000000)
	assert.equal(
		validatePropertyWrite(settings, "D20D", "7D000100").valueHex,
		"7D000100",
	);
	assert.throws(() => validatePropertyWrite(settings, "D20D", "00000000"));
	assert.equal(encodeHex(-333, 3), "B3FE");
	assert.equal(encodeHex(200, 4), "C800");
});

test("missing and malformed values cannot enable controls", () => {
	const parsed = parseCameraSettings({
		properties: [
			{ code: "D20D", type: 6, enabled: 1, current: "xyz" },
			{ code: "D218", type: 2, enabled: 1, current: "FF" },
		],
	});
	assert.equal(parsed.iso, null);
	assert.deepEqual(parsed.isoChoices, []);
	assert.equal(parsed.shutter, null);
	assert.equal(parsed.shutterAvailable, false);
	assert.equal(parsed.aperture, null);
	assert.equal(parsed.battery, null);
	assert.throws(() => parseCameraSettings({}));
});
