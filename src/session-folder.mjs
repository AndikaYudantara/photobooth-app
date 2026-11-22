import { promises as fs } from "node:fs";
import path from "node:path";

const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

export function sanitizeSessionName(name) {
	const clean = String(name ?? "")
		.replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ")
		.replace(/\s+/g, " ")
		.trim()
		.replace(/[. ]+$/, "")
		.slice(0, 80)
		.trim();
	if (!clean) throw new Error("Enter a session name.");
	return RESERVED.test(clean) ? `${clean}_` : clean;
}

export async function createSessionDirectory(base, name, date) {
	const pad = (value) => String(value).padStart(2, "0");
	const stamp = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
	const folder = `${stamp}_${sanitizeSessionName(name)}`;
	await fs.mkdir(base, { recursive: true });
	for (let attempt = 0; ; attempt += 1) {
		const directory = path.join(
			base,
			attempt === 0 ? folder : `${folder}_${attempt + 1}`,
		);
		try {
			await fs.mkdir(directory);
			return directory;
		} catch (error) {
			if (error.code !== "EEXIST") throw error;
		}
	}
}
