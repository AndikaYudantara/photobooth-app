function decode(hex, bytes) {
	if (
		typeof hex !== "string" ||
		hex.length !== bytes * 2 ||
		!/^[0-9a-f]+$/i.test(hex)
	)
		return null;
	let result = 0;
	for (let index = 0; index < bytes; index++)
		result += parseInt(hex.slice(index * 2, index * 2 + 2), 16) * 256 ** index;
	return result;
}

export function parseCameraSettings(data) {
	if (!data || !Array.isArray(data.properties))
		throw new Error("Invalid camera properties.");
	const property = (code) =>
		data.properties.find((item) => item && item.code === code);
	const iso = property("D21E");
	const isoValue = decode(iso?.current, 4);
	const isoChoices =
		iso?.type === 6 && iso?.form === 2 && Array.isArray(iso.values)
			? [
					...new Set(
						iso.values
							.map((value) => decode(value, 4))
							.filter((value) => value !== null && (value === 0xffffff || value >= 100)),
					),
				]
			: [];
	const shutterProperty = property("D20D");
	const shutterValue =
		shutterProperty?.type === 6 ? decode(shutterProperty.current, 4) : null;
	const apertureProperty = property("5007");
	const apertureValue =
		apertureProperty?.type === 4 ? decode(apertureProperty.current, 2) : null;
	const numerator =
		shutterValue === null ? 0 : Math.floor(shutterValue / 65536);
	const denominator = shutterValue === null ? 0 : shutterValue % 65536;
	return {
		iso: iso?.type === 6 ? isoValue : null,
		isoChoices,
		shutter: numerator && denominator ? `${numerator}/${denominator} s` : null,
		shutterAvailable: shutterValue !== null && shutterProperty?.enabled === 1,
		aperture:
			apertureValue && apertureValue !== 65535
				? `f/${(apertureValue / 100).toFixed(1)}`
				: null,
	};
}
