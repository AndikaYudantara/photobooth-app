import { promises as fs } from "node:fs";
import path from "node:path";

const IMAGE_EXT = /\.(jpe?g|png|webp)$/i;

export function isImageFile(fileName) {
	return IMAGE_EXT.test(String(fileName ?? ""));
}

export function isPathInsideDir(baseDir, targetPath) {
	const relative = path.relative(
		path.resolve(baseDir),
		path.resolve(targetPath),
	);
	return Boolean(
		relative && !relative.startsWith("..") && !path.isAbsolute(relative),
	);
}

async function scanFinalDirectory(finalDir, session) {
	let entries;
	try {
		entries = await fs.readdir(finalDir, { withFileTypes: true });
	} catch (error) {
		if (error && (error.code === "ENOENT" || error.code === "ENOTDIR")) {
			return [];
		}
		throw error;
	}

	const photos = [];
	for (const entry of entries) {
		if (!entry.isFile() || !isImageFile(entry.name)) continue;
		const fullPath = path.join(finalDir, entry.name);
		try {
			const stats = await fs.stat(fullPath);
			photos.push({
				path: fullPath,
				name: entry.name,
				session,
				mtimeMs: stats.mtimeMs,
			});
		} catch (error) {
			if (error && error.code === "ENOENT") continue;
			throw error;
		}
	}
	return photos;
}

/**
 * Lists final composed photos.
 * - If `sessionDir` is set, only scans `<sessionDir>/final`.
 * - Otherwise scans `<baseDir>/final` and every `<baseDir>/<session>/final`.
 */
export async function listFinalPhotoFiles(baseDir, sessionDir = "") {
	const results = [];
	if (sessionDir) {
		results.push(
			...(await scanFinalDirectory(
				path.join(sessionDir, "final"),
				path.basename(sessionDir),
			)),
		);
	} else {
		results.push(...(await scanFinalDirectory(path.join(baseDir, "final"), "")));
		let children = [];
		try {
			children = await fs.readdir(baseDir, { withFileTypes: true });
		} catch (error) {
			if (!error || error.code !== "ENOENT") throw error;
		}
		for (const entry of children) {
			if (!entry.isDirectory() || entry.name.toLowerCase() === "final") {
				continue;
			}
			results.push(
				...(await scanFinalDirectory(
					path.join(baseDir, entry.name, "final"),
					entry.name,
				)),
			);
		}
	}

	results.sort(
		(a, b) => b.mtimeMs - a.mtimeMs || b.name.localeCompare(a.name),
	);
	return results;
}
