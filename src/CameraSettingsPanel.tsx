import { Minus, Plus } from "lucide-react";
import { encodeHex } from "./camera-settings.mjs";

const GROUP_TITLES: { id: CameraProperty["group"]; label: string }[] = [
	{ id: "exposure", label: "EXPOSURE" },
	{ id: "image", label: "IMAGE & COLOR" },
	{ id: "camera", label: "CAMERA" },
];

function PropertyControl({
	prop,
	disabled,
	onChange,
}: {
	prop: CameraProperty;
	disabled: boolean;
	onChange: (code: string, valueHex: string) => void;
}) {
	const inputId = `camera-prop-${prop.code}`;

	if (prop.control === "boolean") {
		const isOn = prop.currentValue === 1;
		return (
			<button
				id={inputId}
				type="button"
				role="switch"
				aria-checked={isOn}
				className={`prop-toggle ${isOn ? "active" : ""}`}
				disabled={disabled}
				onClick={() => onChange(prop.code, isOn ? "00" : "01")}>
				{isOn ? "On" : "Off"}
			</button>
		);
	}

	if (prop.control === "stepper-select") {
		const idx = prop.currentHex
			? prop.options.findIndex((opt) => opt.hex === prop.currentHex)
			: -1;
		const canDec = !disabled && idx > 0;
		const canInc = !disabled && idx >= 0 && idx < prop.options.length - 1;
		const hasCurrent = idx >= 0;
		return (
			<div className="prop-stepper-select">
				<button
					type="button"
					className="icon-button"
					title={`Decrease ${prop.label}`}
					aria-label={`Decrease ${prop.label}`}
					disabled={!canDec}
					onClick={() => canDec && onChange(prop.code, prop.options[idx - 1].hex)}>
					<Minus size={14} />
				</button>
				<select
					id={inputId}
					aria-label={prop.label}
					value={prop.currentHex ?? ""}
					disabled={disabled || prop.options.length === 0}
					onChange={(event) => {
						if (event.target.value) onChange(prop.code, event.target.value);
					}}>
					{!hasCurrent && (
						<option value={prop.currentHex ?? ""}>{prop.displayValue}</option>
					)}
					{prop.options.map((opt) => (
						<option key={opt.hex} value={opt.hex}>
							{opt.label}
						</option>
					))}
				</select>
				<button
					type="button"
					className="icon-button"
					title={`Increase ${prop.label}`}
					aria-label={`Increase ${prop.label}`}
					disabled={!canInc}
					onClick={() => canInc && onChange(prop.code, prop.options[idx + 1].hex)}>
					<Plus size={14} />
				</button>
			</div>
		);
	}

	if (prop.control === "select") {
		const hasCurrent =
			prop.currentHex !== null &&
			prop.options.some((opt) => opt.hex === prop.currentHex);
		return (
			<select
				id={inputId}
				value={prop.currentHex ?? ""}
				disabled={disabled || prop.options.length === 0}
				onChange={(event) => {
					if (event.target.value) onChange(prop.code, event.target.value);
				}}>
				{!hasCurrent && (
					<option value={prop.currentHex ?? ""}>{prop.displayValue}</option>
				)}
				{prop.options.map((opt) => (
					<option key={opt.hex} value={opt.hex}>
						{opt.label}
					</option>
				))}
			</select>
		);
	}

	if (prop.control === "range" && prop.range) {
		const { min, max, step } = prop.range;
		const stepSize = step > 0 ? step : 1;
		const current = prop.currentValue;
		const canDec = !disabled && current !== null && current - stepSize >= min;
		const canInc = !disabled && current !== null && current + stepSize <= max;
		const commit = (nextVal: number) => {
			const hex = encodeHex(nextVal, prop.type);
			if (hex) onChange(prop.code, hex);
		};
		return (
			<div className="shutter-control">
				<button
					type="button"
					className="icon-button"
					title={`Decrease ${prop.label}`}
					aria-label={`Decrease ${prop.label}`}
					disabled={!canDec}
					onClick={() =>
						current !== null && commit(Math.max(min, current - stepSize))
					}>
					<Minus size={14} />
				</button>
				<output aria-label={prop.label}>{prop.displayValue}</output>
				<button
					type="button"
					className="icon-button"
					title={`Increase ${prop.label}`}
					aria-label={`Increase ${prop.label}`}
					disabled={!canInc}
					onClick={() =>
						current !== null && commit(Math.min(max, current + stepSize))
					}>
					<Plus size={14} />
				</button>
			</div>
		);
	}

	return <output aria-label={prop.label}>{prop.displayValue}</output>;
}

export function CameraSettingsPanel({
	settings,
	connected,
	ready,
	busy,
	onChangeProperty,
}: {
	settings: CameraSettings | null;
	connected: boolean;
	ready: boolean;
	busy: boolean;
	onChangeProperty: (code: string, valueHex: string) => void;
}) {
	const disabled = !ready || !connected || busy;
	const properties = settings?.properties ?? [];
	const writableProps = properties.filter((prop) => prop.writable);
	const readonlyProps = properties.filter((prop) => !prop.writable);

	if (!connected || properties.length === 0) {
		return (
			<p className="camera-props-empty">
				{connected
					? "Loading available camera properties..."
					: "Connect the camera to view and adjust available settings."}
			</p>
		);
	}

	return (
		<div className="camera-props-list">
			{GROUP_TITLES.map(({ id, label }) => {
				const items = writableProps.filter((prop) => prop.group === id);
				if (items.length === 0) return null;
				return (
					<div key={id} className="camera-prop-group">
						<div className="camera-prop-group-title">{label}</div>
						{items.map((prop) => (
							<div className="setting-row" key={prop.code}>
								<label
									htmlFor={`camera-prop-${prop.code}`}
									title={`PTP 0x${prop.code} · ${prop.writeMethod}`}>
									{prop.label}
								</label>
								<PropertyControl
									prop={prop}
									disabled={disabled}
									onChange={onChangeProperty}
								/>
							</div>
						))}
					</div>
				);
			})}

			{readonlyProps.length > 0 && (
				<div className="camera-prop-group">
					<div className="camera-prop-group-title">STATUS (READ-ONLY)</div>
					{readonlyProps.map((prop) => (
						<div className="setting-row readonly" key={prop.code}>
							<span title={`PTP 0x${prop.code} · ${prop.writeMethod}`}>
								{prop.label}
							</span>
							<output aria-label={prop.label}>{prop.displayValue}</output>
						</div>
					))}
				</div>
			)}
		</div>
	);
}
