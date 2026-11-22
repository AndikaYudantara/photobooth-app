import { promises as fs } from "node:fs";
import path from "node:path";

export function timestampName(date) {
	const pad = (value, length = 2) => String(value).padStart(length, "0");
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}-${pad(date.getMilliseconds(), 3)}`;
}

export async function createCaptureNamer(directory, date) {
	const timestamp = timestampName(date);
	const existing = new Set(
		(await fs.readdir(directory)).map((file) =>
			path.parse(file).name.toLowerCase(),
		),
	);
	let suffix = 0;
	let base = timestamp;
	while (existing.has(base.toLowerCase())) base = `${timestamp}_${++suffix}`;
	let first = true;

	return async (source) => {
		const extension = path.extname(source).toLowerCase();
		let target;
		for (let attempt = 0; ; attempt += 1) {
			const name = attempt === 0 ? base : `${base}_${attempt}`;
			target = path.join(directory, `${name}${extension}`);
			try {
				await fs.link(source, target);
				if (first) base = name;
				break;
			} catch (error) {
				if (error.code !== "EEXIST") throw error;
			}
		}
		first = false;
		await fs.unlink(source);
		return target;
	};
}
