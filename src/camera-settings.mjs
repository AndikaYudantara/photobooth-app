const PTP_TYPE_INFO = {
	1: { bytes: 1, signed: true }, // INT8
	2: { bytes: 1, signed: false }, // UINT8
	3: { bytes: 2, signed: true }, // INT16
	4: { bytes: 2, signed: false }, // UINT16
	5: { bytes: 4, signed: true }, // INT32
	6: { bytes: 4, signed: false }, // UINT32
	7: { bytes: 8, signed: true }, // INT64
	8: { bytes: 8, signed: false }, // UINT64
};

const HIDDEN_CODES = new Set([
	"D20E", // Battery indicator code (percentage comes from D218)
	"D213", // Focus indication (internal to /focus)
	"D215", // Pending object count (internal to /download)
	"D218", // Battery percentage (displayed in camera connection header)
	"D2C1", // Shutter half-press action
	"D2C2", // Shutter full-press action
	"D2C7", // Still image capture action
	"D2C8", // Movie record button action
]);

const STANDARD_APERTURE_STOPS = [
	100, 110, 120, 140, 160, 170, 180, 200, 220, 250, 280, 320, 350, 400, 450,
	500, 560, 630, 710, 800, 900, 1000, 1100, 1300, 1400, 1600, 1800, 2000, 2200,
	2500, 2900, 3200, 3600, 4000, 4500,
];

// Slowest to fastest 1/3-stop shutter speeds [numerator, denominator]
const STANDARD_SHUTTER_STOPS = [
	[30, 1],
	[25, 1],
	[20, 1],
	[15, 1],
	[13, 1],
	[10, 1],
	[8, 1],
	[6, 1],
	[5, 1],
	[4, 1],
	[32, 10],
	[25, 10],
	[2, 1],
	[16, 10],
	[13, 10],
	[1, 1],
	[8, 10],
	[6, 10],
	[5, 10],
	[4, 10],
	[1, 3],
	[1, 4],
	[1, 5],
	[1, 6],
	[1, 8],
	[1, 10],
	[1, 13],
	[1, 15],
	[1, 20],
	[1, 25],
	[1, 30],
	[1, 40],
	[1, 50],
	[1, 60],
	[1, 80],
	[1, 100],
	[1, 125],
	[1, 160],
	[1, 200],
	[1, 250],
	[1, 320],
	[1, 400],
	[1, 500],
	[1, 640],
	[1, 800],
	[1, 1000],
	[1, 1250],
	[1, 1600],
	[1, 2000],
	[1, 2500],
	[1, 3200],
	[1, 4000],
];

const ENUM_LABELS = {
	5004: {
		2: "JPEG Standard",
		3: "JPEG Fine",
		4: "JPEG Extra Fine",
		16: "RAW",
		18: "RAW + JPEG Std",
		19: "RAW + JPEG Fine",
		20: "RAW + JPEG X.Fine",
	},
	5005: {
		2: "Auto",
		4: "Daylight",
		6: "Incandescent",
		7: "Flash",
		0x8001: "Fluor. Warm White",
		0x8002: "Fluor. Cool White",
		0x8003: "Fluor. Day White",
		0x8004: "Fluor. Daylight",
		0x8010: "Cloudy",
		0x8011: "Shade",
		0x8012: "Color Temp / Filter",
		0x8020: "Custom 1",
		0x8021: "Custom 2",
		0x8022: "Custom 3",
		0x8030: "Custom",
		0x8031: "Underwater Auto",
	},
	"500A": {
		1: "MF",
		2: "AF-S",
		4: "AF-C",
		0x8004: "AF-C",
		0x8005: "AF-A",
		0x8006: "DMF",
	},
	"500B": {
		0x8001: "Multi",
		0x8002: "Center",
		0x8003: "Entire Screen Avg.",
		0x8004: "Spot (Standard)",
		0x8005: "Spot (Large)",
		0x8006: "Highlight",
	},
	"500C": {
		0: "Undefined",
		1: "Auto",
		2: "Off",
		3: "Fill Flash",
		4: "Red-eye Auto",
		5: "Red-eye Fill",
		0x8003: "Slow Sync",
		0x8004: "Rear Sync",
		0x8005: "Wireless",
	},
	"500E": {
		1: "Manual (M)",
		2: "Program (P)",
		3: "Aperture (A)",
		4: "Shutter (S)",
		0x8000: "Intelligent Auto",
		0x8001: "Superior Auto",
		0x8010: "Portrait",
		0x8011: "Sports",
		0x8012: "Macro",
		0x8013: "Landscape",
		0x8014: "Sunset",
		0x8015: "Night Scene",
		0x8016: "Hand-held Twilight",
		0x8017: "Night Portrait",
		0x8018: "Anti Motion Blur",
		0x8041: "Sweep Panorama",
		0x8050: "Movie",
		0x8051: "Movie (P)",
		0x8052: "Movie (A)",
		0x8053: "Movie (S)",
		0x8054: "Movie (M)",
	},
	5013: {
		1: "Single Shot",
		2: "Continuous Hi",
		0x8015: "Continuous Mid",
		0x8012: "Continuous Lo",
		0x8004: "Self-Timer 10s",
		0x8005: "Self-Timer 2s",
		0x8008: "Self-Timer 10s (3)",
		0x8009: "Self-Timer 10s (5)",
		0x8018: "WB Bracket Lo",
		0x8019: "DRO Bracket Lo",
		0x8028: "WB Bracket Hi",
		0x8029: "DRO Bracket Hi",
		0x8311: "Cont. Bracket 0.3 EV",
		0x8321: "Cont. Bracket 0.5 EV",
		0x8331: "Cont. Bracket 0.7 EV",
		0x8351: "Cont. Bracket 1.0 EV",
		0x8511: "Single Bracket 0.3 EV",
		0x8521: "Single Bracket 0.5 EV",
		0x8531: "Single Bracket 0.7 EV",
		0x8551: "Single Bracket 1.0 EV",
	},
	D201: {
		1: "Off",
		0x10: "DRO Auto",
		0x11: "DRO Lv1",
		0x12: "DRO Lv2",
		0x13: "DRO Lv3",
		0x14: "DRO Lv4",
		0x15: "DRO Lv5",
		0x1f: "Auto HDR Auto",
		0x20: "Auto HDR Auto",
		0x21: "Auto HDR 1.0 EV",
		0x22: "Auto HDR 2.0 EV",
		0x23: "Auto HDR 3.0 EV",
		0x24: "Auto HDR 4.0 EV",
		0x25: "Auto HDR 5.0 EV",
		0x26: "Auto HDR 6.0 EV",
	},
	D203: {
		1: "Large",
		2: "Medium",
		3: "Small",
	},
	D211: {
		1: "3:2",
		2: "16:9",
		3: "4:3",
		4: "1:1",
	},
	D21B: {
		0x8000: "Off",
		0x8001: "Toy Camera (Normal)",
		0x8002: "Toy Camera (Cool)",
		0x8003: "Toy Camera (Warm)",
		0x8004: "Toy Camera (Green)",
		0x8005: "Toy Camera (Magenta)",
		0x8010: "Pop Color",
		0x8020: "Posterization (Color)",
		0x8021: "Posterization (B&W)",
		0x8030: "Retro Photo",
		0x8040: "Soft High-key",
		0x8050: "Partial Color (Red)",
		0x8051: "Partial Color (Green)",
		0x8052: "Partial Color (Blue)",
		0x8053: "Partial Color (Yellow)",
		0x8060: "High Contrast Mono",
		0x8070: "Soft Focus (Low)",
		0x8071: "Soft Focus (Mid)",
		0x8072: "Soft Focus (High)",
		0x8080: "HDR Painting (Low)",
		0x8081: "HDR Painting (Mid)",
		0x8082: "HDR Painting (High)",
		0x8090: "Rich-Tone Mono",
		0x80a0: "Miniature (Auto)",
		0x80b0: "Watercolor",
		0x80c0: "Illustration (Low)",
		0x80c1: "Illustration (Mid)",
		0x80c2: "Illustration (High)",
	},
	D21D: {
		1: "Standard",
		2: "Vivid",
		3: "Neutral",
		4: "Clear",
		5: "Deep",
		6: "Light",
		7: "Portrait",
		8: "Landscape",
		9: "Sunset",
		10: "Night Scene",
		11: "Autumn Leaves",
		12: "Black & White",
		13: "Sepia",
	},
};

function formatEv(millistops) {
	if (millistops === 0) return "0.0 EV";
	const stops = millistops / 1000;
	return `${stops > 0 ? "+" : ""}${stops.toFixed(1)} EV`;
}

export function formatShutterValue(rawUint32) {
	if (rawUint32 === null || rawUint32 === undefined) return null;
	if (rawUint32 === 0) return "Bulb";
	const numerator = Math.floor(rawUint32 / 65536);
	const denominator = rawUint32 % 65536;
	if (!numerator || !denominator) return null;
	if (numerator === 1 && denominator > 1) return `1/${denominator} s`;
	if (denominator === 1) return `${numerator} s`;
	if (denominator === 10) return `${(numerator / 10).toFixed(1)} s`;
	return `${numerator}/${denominator} s`;
}

function shutterSeconds(rawUint32) {
	if (!rawUint32) return null;
	const num = Math.floor(rawUint32 / 65536);
	const den = rawUint32 % 65536;
	return num > 0 && den > 0 ? num / den : null;
}

const PROPERTY_META = {
	D21E: {
		label: "ISO",
		group: "exposure",
		order: 10,
		format: (v) => (v === 0xffffff ? "Auto" : String(v)),
	},
	D20D: {
		label: "Shutter speed",
		group: "exposure",
		order: 20,
		format: (v) => formatShutterValue(v) ?? "Unavailable",
	},
	5007: {
		label: "Aperture",
		group: "exposure",
		order: 30,
		format: (v) =>
			v && v !== 0xffff ? `f/${(v / 100).toFixed(1)}` : "Unavailable",
	},
	5010: {
		label: "Exposure comp.",
		group: "exposure",
		order: 40,
		format: formatEv,
	},
	"500E": { label: "Exposure mode", group: "exposure", order: 50 },
	"500B": { label: "Metering mode", group: "exposure", order: 60 },
	"500C": { label: "Flash mode", group: "exposure", order: 70 },
	D200: {
		label: "Flash comp.",
		group: "exposure",
		order: 80,
		format: formatEv,
	},
	5005: { label: "White balance", group: "image", order: 110 },
	D20F: {
		label: "WB color temp.",
		group: "image",
		order: 120,
		format: (v) => `${v} K`,
	},
	D21C: {
		label: "WB A-B shift",
		group: "image",
		order: 130,
		format: (v, type) => {
			if (type === 1) {
				if (v === 0) return "0";
				return v > 0 ? `A${v}` : `B${Math.abs(v)}`;
			}
			return String(v);
		},
	},
	D210: {
		label: "WB G-M shift",
		group: "image",
		order: 140,
		format: (v, type) => {
			if (type === 1) {
				if (v === 0) return "0";
				return v > 0 ? `G${v}` : `M${Math.abs(v)}`;
			}
			return String(v);
		},
	},
	5004: { label: "File format", group: "image", order: 150 },
	D203: { label: "Image size", group: "image", order: 160 },
	D211: { label: "Aspect ratio", group: "image", order: 170 },
	D201: { label: "DRO / Auto HDR", group: "image", order: 180 },
	D21D: { label: "Creative style", group: "image", order: 190 },
	D21B: { label: "Picture effect", group: "image", order: 200 },
	5013: { label: "Drive mode", group: "camera", order: 210 },
	"500A": { label: "Focus mode", group: "camera", order: 220 },
};

export function decodeHex(hex, bytes, signed = false) {
	if (
		typeof hex !== "string" ||
		hex.length !== bytes * 2 ||
		!/^[0-9a-f]+$/i.test(hex)
	)
		return null;
	if (bytes <= 4) {
		let result = 0;
		for (let index = 0; index < bytes; index++) {
			result +=
				parseInt(hex.slice(index * 2, index * 2 + 2), 16) * 256 ** index;
		}
		if (signed) {
			const limit = 2 ** (bytes * 8 - 1);
			if (result >= limit) result -= 2 ** (bytes * 8);
		}
		return result;
	}
	let big = 0n;
	for (let index = 0; index < bytes; index++) {
		big +=
			BigInt(parseInt(hex.slice(index * 2, index * 2 + 2), 16)) <<
			BigInt(index * 8);
	}
	if (signed && big >= 1n << BigInt(bytes * 8 - 1)) {
		big -= 1n << BigInt(bytes * 8);
	}
	const num = Number(big);
	return Number.isSafeInteger(num) ? num : null;
}

export function encodeHex(value, type) {
	const info = PTP_TYPE_INFO[type];
	if (!info || typeof value !== "number" || !Number.isInteger(value)) {
		return null;
	}
	const bits = info.bytes * 8;
	const min = info.signed ? -(2 ** (bits - 1)) : 0;
	const max = info.signed ? 2 ** (bits - 1) - 1 : 2 ** bits - 1;
	if (value < min || value > max) return null;
	let unsigned = value < 0 ? value + 2 ** bits : value;
	let out = "";
	for (let index = 0; index < info.bytes; index++) {
		out += (unsigned & 0xff).toString(16).padStart(2, "0").toUpperCase();
		unsigned = Math.floor(unsigned / 256);
	}
	return out;
}

function decodeTyped(raw, type) {
	const info = PTP_TYPE_INFO[type];
	if (!info) return null;
	if (typeof raw === "number" && Number.isFinite(raw)) return raw;
	return decodeHex(raw, info.bytes, info.signed);
}

function formatPropertyValue(code, value, hex, type, isBoolean) {
	if (isBoolean) {
		return value === 1 ? "On" : value === 0 ? "Off" : String(hex ?? "");
	}
	if (value === null || value === undefined) {
		return hex ? `0x${hex.toUpperCase()}` : "Unavailable";
	}
	const meta = PROPERTY_META[code];
	if (meta?.format) return meta.format(value, type);
	const enumMap = ENUM_LABELS[code];
	if (enumMap && Object.prototype.hasOwnProperty.call(enumMap, value)) {
		return enumMap[value];
	}
	if (value >= 0x8000) {
		return `0x${value.toString(16).toUpperCase()}`;
	}
	return String(value);
}

function resolveWriteMethod(item, code) {
	if (
		item.writeMethod === "direct" ||
		item.writeMethod === "incremental" ||
		item.writeMethod === "unavailable"
	) {
		return item.writeMethod;
	}
	// Fallback when older payloads omit writeMethod
	if (item.enabled !== 1) return "unavailable";
	if (code === "D20D") return "incremental";
	if (code === "D21E" && item.form === 2) return "incremental";
	if (item.getSet === 1) return "direct";
	return "unavailable";
}

function extractRange(item, type) {
	const rawRange =
		item.range && typeof item.range === "object"
			? item.range
			: item.form === 1 && Array.isArray(item.values) && item.values.length >= 3
				? { min: item.values[0], max: item.values[1], step: item.values[2] }
				: null;
	if (!rawRange) return null;
	const min = decodeTyped(rawRange.min, type);
	const max = decodeTyped(rawRange.max, type);
	const step = decodeTyped(rawRange.step, type);
	if (min === null || max === null || step === null) return null;
	return { min, max, step };
}

function buildShutterOptions(item, currentHex, currentValue, range) {
	const byHex = new Map();
	if (item.form === 2 && Array.isArray(item.values)) {
		for (const raw of item.values) {
			const val = decodeTyped(raw, 6);
			const sec = shutterSeconds(val);
			if (val !== null && sec !== null) {
				const hex = raw.toUpperCase();
				byHex.set(hex, { hex, label: formatShutterValue(val), sec });
			}
		}
	} else {
		const minSec = range ? shutterSeconds(range.min) : null;
		const maxSec = range ? shutterSeconds(range.max) : null;
		const lo =
			minSec !== null && maxSec !== null ? Math.min(minSec, maxSec) : 0;
		const hi =
			minSec !== null && maxSec !== null ? Math.max(minSec, maxSec) : Infinity;
		for (const [num, den] of STANDARD_SHUTTER_STOPS) {
			const sec = num / den;
			if (sec < lo - 1e-6 || sec > hi + 1e-6) continue;
			const encodedVal = num * 65536 + den;
			const hex = encodeHex(encodedVal, 6);
			if (hex) {
				byHex.set(hex, { hex, label: formatShutterValue(encodedVal), sec });
			}
		}
	}
	if (currentHex && currentValue !== null && shutterSeconds(currentValue)) {
		if (!byHex.has(currentHex)) {
			byHex.set(currentHex, {
				hex: currentHex,
				label: formatShutterValue(currentValue),
				sec: shutterSeconds(currentValue),
			});
		}
	}
	// Order slowest (largest seconds) to fastest (smallest seconds)
	return [...byHex.values()]
		.sort((a, b) => b.sec - a.sec)
		.map(({ hex, label }) => ({ hex, label }));
}

function buildApertureOptions(item, currentHex, currentValue, range) {
	const byHex = new Map();
	if (item.form === 2 && Array.isArray(item.values)) {
		for (const raw of item.values) {
			const val = decodeTyped(raw, 4);
			if (val !== null && val > 0 && val < 0xffff) {
				const hex = raw.toUpperCase();
				byHex.set(hex, { hex, label: `f/${(val / 100).toFixed(1)}`, val });
			}
		}
	} else {
		const lo = range && range.min > 0 ? range.min : 100;
		const hi = range && range.max > 0 && range.max < 0xffff ? range.max : 4500;
		for (const stop of STANDARD_APERTURE_STOPS) {
			if (stop < lo || stop > hi) continue;
			const hex = encodeHex(stop, 4);
			if (hex) {
				byHex.set(hex, {
					hex,
					label: `f/${(stop / 100).toFixed(1)}`,
					val: stop,
				});
			}
		}
	}
	if (
		currentHex &&
		currentValue !== null &&
		currentValue > 0 &&
		currentValue < 0xffff &&
		!byHex.has(currentHex)
	) {
		byHex.set(currentHex, {
			hex: currentHex,
			label: `f/${(currentValue / 100).toFixed(1)}`,
			val: currentValue,
		});
	}
	return [...byHex.values()]
		.sort((a, b) => a.val - b.val)
		.map(({ hex, label }) => ({ hex, label }));
}

function parsePropertyEntry(item) {
	if (!item || typeof item.code !== "string") return null;
	const code = item.code.toUpperCase();
	if (!/^[0-9A-F]{4}$/.test(code) || HIDDEN_CODES.has(code)) return null;

	const type = item.type;
	const info = PTP_TYPE_INFO[type];
	const isBoolean = item.boolean === true;
	const writeMethod = resolveWriteMethod(item, code);
	const rawCurrentHex =
		typeof item.current === "string" && /^[0-9a-f]+$/i.test(item.current)
			? item.current.toUpperCase()
			: null;
	const currentValue = info
		? decodeHex(rawCurrentHex, info.bytes, info.signed)
		: null;
	const currentHex =
		currentValue !== null && rawCurrentHex ? rawCurrentHex : null;
	const range = info ? extractRange(item, type) : null;
	const meta = PROPERTY_META[code];

	let control = "readonly";
	let options = [];
	let writable = writeMethod === "direct" || writeMethod === "incremental";

	if (writable) {
		if (isBoolean) {
			control = "boolean";
			options = [
				{ hex: "00", label: "Off" },
				{ hex: "01", label: "On" },
			];
		} else if (code === "D20D" && type === 6) {
			control = "stepper-select";
			options = buildShutterOptions(item, currentHex, currentValue, range);
			if (options.length === 0) {
				control = "readonly";
				writable = false;
			}
		} else if (code === "5007" && type === 4) {
			control = "stepper-select";
			options = buildApertureOptions(item, currentHex, currentValue, range);
			if (options.length === 0) {
				control = "readonly";
				writable = false;
			}
		} else if (item.form === 2 && Array.isArray(item.values) && info) {
			const seen = new Set();
			for (const raw of item.values) {
				const val = decodeTyped(raw, type);
				if (val === null) continue;
				if (code === "D21E" && val !== 0xffffff && val < 100) continue;
				const hex = raw.toUpperCase();
				if (seen.has(hex)) continue;
				seen.add(hex);
				options.push({
					hex,
					label: formatPropertyValue(code, val, hex, type, false),
				});
			}
			if (options.length > 0) {
				control = "select";
			} else {
				control = "readonly";
				writable = false;
			}
		} else if (
			item.form === 1 &&
			range &&
			range.step > 0 &&
			range.max >= range.min &&
			info
		) {
			const stepCount = Math.floor((range.max - range.min) / range.step) + 1;
			if (stepCount <= 100) {
				for (let v = range.min; v <= range.max; v += range.step) {
					const hex = encodeHex(v, type);
					if (!hex) continue;
					options.push({
						hex,
						label: formatPropertyValue(code, v, hex, type, false),
					});
				}
				control = options.length > 0 ? "select" : "readonly";
				if (options.length === 0) writable = false;
			} else {
				control = "range";
			}
		} else {
			control = "readonly";
			writable = false;
		}
	}

	const displayValue = formatPropertyValue(
		code,
		currentValue,
		currentHex,
		type,
		isBoolean,
	);

	return {
		code,
		label: meta?.label ?? `Property ${code}`,
		group: meta?.group ?? "camera",
		order: meta?.order ?? 300,
		type,
		writeMethod,
		writable,
		control,
		boolean: isBoolean,
		currentHex,
		currentValue,
		displayValue,
		options,
		range,
	};
}

export function parseCameraSettings(data) {
	if (!data || !Array.isArray(data.properties))
		throw new Error("Invalid camera properties.");
	const property = (code) =>
		data.properties.find(
			(item) =>
				item &&
				typeof item.code === "string" &&
				item.code.toUpperCase() === code,
		);
	const iso = property("D21E");
	const isoValue = decodeHex(iso?.current, 4, false);
	const isoChoices =
		iso?.type === 6 && iso?.form === 2 && Array.isArray(iso.values)
			? [
					...new Set(
						iso.values
							.map((value) => decodeHex(value, 4, false))
							.filter(
								(value) =>
									value !== null && (value === 0xffffff || value >= 100),
							),
					),
				]
			: [];
	const shutterProperty = property("D20D");
	const shutterValue =
		shutterProperty?.type === 6
			? decodeHex(shutterProperty.current, 4, false)
			: null;
	const apertureProperty = property("5007");
	const apertureValue =
		apertureProperty?.type === 4
			? decodeHex(apertureProperty.current, 2, false)
			: null;
	const batteryProperty = property("D218");
	const batteryRaw = batteryProperty
		? (decodeTyped(batteryProperty.current, batteryProperty.type) ??
			(typeof batteryProperty.current === "string" &&
			batteryProperty.current.length > 0 &&
			batteryProperty.current.length % 2 === 0
				? decodeHex(
						batteryProperty.current,
						batteryProperty.current.length / 2,
						false,
					)
				: null))
		: null;
	const battery =
		batteryRaw !== null && batteryRaw >= 0 && batteryRaw <= 100
			? batteryRaw
			: null;

	const shutterWriteMethod = shutterProperty
		? resolveWriteMethod(shutterProperty, "D20D")
		: "unavailable";

	const properties = data.properties
		.map(parsePropertyEntry)
		.filter((item) => item !== null)
		.sort((a, b) => a.order - b.order || a.code.localeCompare(b.code))
		.map(({ order: _order, ...rest }) => rest);

	return {
		iso: iso?.type === 6 ? isoValue : null,
		isoChoices,
		shutter: formatShutterValue(shutterValue),
		shutterAvailable:
			shutterValue !== null && shutterWriteMethod !== "unavailable",
		aperture:
			apertureValue && apertureValue !== 65535
				? `f/${(apertureValue / 100).toFixed(1)}`
				: null,
		battery,
		properties,
	};
}

/**
 * Validates a `POST /properties/<CODE>/<VALUE_HEX>` request against the latest
 * parsed camera settings snapshot. Returns normalized `{ code, valueHex, label }`.
 */
export function validatePropertyWrite(settings, code, valueHex) {
	if (!settings || !Array.isArray(settings.properties)) {
		throw new Error("Camera settings are unavailable.");
	}
	if (typeof code !== "string" || typeof valueHex !== "string") {
		throw new Error("Invalid property code or value.");
	}
	const normCode = code.trim().toUpperCase();
	const normHex = valueHex.trim().toUpperCase();
	if (!/^[0-9A-F]{4}$/.test(normCode)) {
		throw new Error("Invalid property code.");
	}
	if (!/^[0-9A-F]{2,16}$/.test(normHex) || normHex.length % 2 !== 0) {
		throw new Error("Invalid property value.");
	}
	const prop = settings.properties.find((item) => item.code === normCode);
	if (!prop || !prop.writable) {
		throw new Error(
			`Property ${normCode} is not writable in the current mode.`,
		);
	}
	if (prop.boolean) {
		if (normHex !== "00" && normHex !== "01") {
			throw new Error(`${prop.label} only accepts 00 or 01.`);
		}
		return { code: normCode, valueHex: normHex, label: prop.label };
	}
	const info = PTP_TYPE_INFO[prop.type];
	if (!info || normHex.length !== info.bytes * 2) {
		throw new Error(`Invalid byte length for ${prop.label}.`);
	}
	const decoded = decodeHex(normHex, info.bytes, info.signed);
	if (decoded === null) {
		throw new Error(`Invalid value for ${prop.label}.`);
	}
	if (normCode === "D20D") {
		const num = Math.floor(decoded / 65536);
		const den = decoded % 65536;
		if (num <= 0 || den <= 0) {
			throw new Error("Bulb is not supported by shutter speed control.");
		}
		return { code: normCode, valueHex: normHex, label: prop.label };
	}
	if (normCode === "5007") {
		if (decoded <= 0 || decoded >= 0xffff) {
			throw new Error("Invalid aperture value.");
		}
		if (prop.range && (decoded < prop.range.min || decoded > prop.range.max)) {
			throw new Error("Aperture is outside the supported range.");
		}
		return { code: normCode, valueHex: normHex, label: prop.label };
	}
	if (prop.options.length > 0) {
		if (prop.options.some((opt) => opt.hex === normHex)) {
			return { code: normCode, valueHex: normHex, label: prop.label };
		}
		throw new Error(`Value is not advertised for ${prop.label}.`);
	}
	if (prop.range) {
		const { min, max, step } = prop.range;
		if (decoded < min || decoded > max) {
			throw new Error(`${prop.label} value is out of range.`);
		}
		if (step > 0 && (decoded - min) % step !== 0) {
			throw new Error(`${prop.label} value does not match step increment.`);
		}
		return { code: normCode, valueHex: normHex, label: prop.label };
	}
	throw new Error(`Unsupported camera property ${normCode}.`);
}
