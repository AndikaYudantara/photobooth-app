import { test } from "node:test";
import assert from "node:assert/strict";
import {
	choosePrinter,
	drawPrintWithBleed,
	openPrinterPreferences,
	printerStatus,
	saveAndPrint,
	validateSafeMargin,
} from "../src/printers.mjs";

test("validates the persisted print safe margin", () => {
	for (const value of [0, 2, 5]) assert.equal(validateSafeMargin(value), value);
	for (const value of [-1, 6, 1.5, "2", null, NaN])
		assert.throws(() => validateSafeMargin(value), /Print safe margin/);
});

test("preserves the whole image inside a proportional inset and extends edges", () => {
	const calls = [];
	const context = { drawImage: (...args) => calls.push(args) };
	const image = { naturalWidth: 1200, naturalHeight: 1800 };
	drawPrintWithBleed(context, image, 2);
	assert.equal(calls.length, 9);
	const center = calls[8];
	assert.deepEqual(center.slice(0, 5), [image, 0, 0, 1200, 1800]);
	for (const [actual, expected] of center.slice(5).map((value, index) => [
		value,
		[24, 36, 1152, 1728][index],
	]))
		assert.ok(Math.abs(actual - expected) < 1e-9);
	assert.deepEqual(calls[0].slice(0, 5), [image, 0, 0, 1, 1]);
	assert.deepEqual(calls[3].slice(0, 5), [image, 1199, 1799, 1, 1]);
	assert.deepEqual(calls[4].slice(0, 5), [image, 0, 0, 1200, 1]);
	assert.deepEqual(calls[7].slice(0, 5), [image, 1199, 0, 1, 1800]);
});

test("opens only the selected installed printer's Windows preferences", async () => {
	const calls = [];
	const execute = async (...args) => {
		calls.push(args);
	};
	const printers = [{ name: "EPSON L8050 Series" }];
	await openPrinterPreferences(printers, "EPSON L8050 Series", execute);
	assert.deepEqual(calls, [
		[
			"rundll32.exe",
			["printui.dll,PrintUIEntry", "/e", "/n", "EPSON L8050 Series"],
		],
	]);
	await assert.rejects(
		openPrinterPreferences(printers, "missing", execute),
		/Select an installed printer/,
	);
	assert.equal(calls.length, 1);
	await assert.rejects(
		openPrinterPreferences(printers, "EPSON L8050 Series", async () => {
			throw new Error("launch failed");
		}),
		/launch failed/,
	);
});

test("reports Windows offline, ready and unknown printer states", () => {
	assert.equal(
		printerStatus({ WorkOffline: true, PrinterStatus: 3 }),
		"offline",
	);
	assert.equal(
		printerStatus({ WorkOffline: false, PrinterStatus: 7 }),
		"offline",
	);
	assert.equal(
		printerStatus({ WorkOffline: false, PrinterStatus: 3 }),
		"online",
	);
	assert.equal(
		printerStatus({ WorkOffline: false, PrinterStatus: 4 }),
		"online",
	);
	assert.equal(
		printerStatus({ WorkOffline: false, PrinterStatus: 2 }),
		"unknown",
	);
	assert.equal(printerStatus(undefined), "unknown");
});

test("uses a saved selection even if missing, otherwise chooses an available default", () => {
	const printers = [
		{ name: "offline", status: "offline" },
		{ name: "Default", status: "online" },
		{ name: "other", status: "unknown" },
	];
	assert.equal(choosePrinter(printers, "missing", "Default"), "missing");
	assert.equal(choosePrinter(printers, "", "default"), "Default");
	assert.equal(choosePrinter(printers, "", "offline"), "Default");
	assert.equal(choosePrinter([printers[0]], "", "offline"), "");
});

test("saves before printing and makes failures distinguishable", async () => {
	const calls = [];
	await assert.rejects(
		saveAndPrint(
			async () => {
				calls.push("save");
			},
			async () => {
				calls.push("print");
				throw new Error("printer offline");
			},
		),
		/Photo saved, but printing failed: printer offline/,
	);
	assert.deepEqual(calls, ["save", "print"]);
	calls.length = 0;
	await assert.rejects(
		saveAndPrint(
			async () => {
				calls.push("save");
				throw new Error("disk full");
			},
			async () => {
				calls.push("print");
			},
		),
		/disk full/,
	);
	assert.deepEqual(calls, ["save"]);
});
