export function pendingImageCount(result) {
	if (!Array.isArray(result.properties))
		throw new Error("Camera did not return its properties.");
	const property = result.properties.find(
		(item) => item && item.code === "D215",
	);
	if (
		!property ||
		typeof property.current !== "string" ||
		!/^[0-9a-f]{4}$/i.test(property.current)
	) {
		throw new Error("Camera did not return a valid pending image count.");
	}
	return (
		Number.parseInt(property.current.slice(0, 2), 16) +
		256 * Number.parseInt(property.current.slice(2, 4), 16)
	);
}

export async function downloadPendingImages(request, save) {
	for (let downloaded = 0; downloaded < 100; downloaded += 1) {
		const count = pendingImageCount(await request("/properties"));
		if (count === 0) return;
		await save(await request("/download", "POST", 45000));
	}
	if (pendingImageCount(await request("/properties")) !== 0) {
		throw new Error(
			"Too many pending images. Use Download pending image to continue.",
		);
	}
}
