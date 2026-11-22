import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCameraSettings } from "../src/camera-settings.mjs";

test("decodes camera settings and advertised ISO choices", () => {
	const settings = parseCameraSettings({
		properties: [
			{
				code: "D21E",
				type: 6,
				form: 2,
				current: "E8030000",
				values: ["FFFFFF00", "E8030000", "E2040000", "19000000", "invalid"],
			},
			{ code: "D20D", type: 6, enabled: 1, current: "1E000100" },
			{ code: "5007", type: 4, current: "1801" },
		],
	});
	assert.deepEqual(settings, {
		iso: 1000,
		isoChoices: [16777215, 1000, 1250],
		shutter: "1/30 s",
		shutterAvailable: true,
		aperture: "f/2.8",
	});
});

test("missing and malformed values cannot enable controls", () => {
	assert.deepEqual(
		parseCameraSettings({
			properties: [{ code: "D20D", type: 6, enabled: 1, current: "xyz" }],
		}),
		{
			iso: null,
			isoChoices: [],
			shutter: null,
			shutterAvailable: false,
			aperture: null,
		},
	);
	assert.throws(() => parseCameraSettings({}));
});
