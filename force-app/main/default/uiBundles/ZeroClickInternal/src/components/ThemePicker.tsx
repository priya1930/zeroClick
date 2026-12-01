import type { CSSProperties } from "react";
import { Check, Monitor, Moon, Pipette, Sun } from "lucide-react";
import { THEME_PRESETS, normalizeHex, useThemeColor, useThemeLocked, useThemeMode, type ThemeMode } from "../theme/theme";

const MODES: { value: ThemeMode; label: string; icon: typeof Moon }[] = [
	{ value: "system", label: "System", icon: Monitor },
	{ value: "light", label: "Light", icon: Sun },
	{ value: "dark", label: "Dark", icon: Moon },
];

/** System / Light / Dark switch (saved in this browser like the theme colour). */
export function ThemeModeSwitch() {
	const [mode, setMode] = useThemeMode();
	const locked = useThemeLocked();
	return (
		<div className="theme-mode-switch" role="radiogroup" aria-label="Mode" aria-disabled={locked || undefined}
			title={locked ? "Set by your administrator" : undefined}>
			{MODES.map(({ value, label, icon: Icon }) => (
				<button
					key={value}
					type="button"
					role="radio"
					aria-checked={mode === value}
					disabled={locked}
					className={`theme-mode-option${mode === value ? " is-selected" : ""}`}
					onClick={() => setMode(value)}
				>
					<Icon size={14} aria-hidden="true" />{label}
					{mode === value && <Check size={13} strokeWidth={2.6} className="theme-mode-check" aria-hidden="true" />}
				</button>
			))}
		</div>
	);
}

type ThemePickerProps = {
	/** Compact shows swatches only (sidebar); full adds labels and a hex field (settings). */
	variant?: "compact" | "full";
};

export default function ThemePicker({ variant = "compact" }: ThemePickerProps) {
	const [color, setColor] = useThemeColor();
	const locked = useThemeLocked();
	const isCustom = !THEME_PRESETS.some((preset) => preset.color === color);

	if (locked) {
		return (
			<div className="theme-picker-locked">
				<span className="theme-hex-preview" style={{ background: color }} aria-hidden="true" />
				<span>{color} · Set by your administrator</span>
			</div>
		);
	}

	return (
		<div className={`theme-picker is-${variant}`} role="radiogroup" aria-label="Theme color">
			{THEME_PRESETS.map((preset) => {
				const selected = preset.color === color;
				return (
					<button
						key={preset.id}
						type="button"
						role="radio"
						aria-checked={selected}
						aria-label={preset.label}
						title={preset.label}
						className={`theme-swatch${selected ? " is-selected" : ""}`}
						style={{ "--swatch": preset.color } as CSSProperties}
						onClick={() => setColor(preset.color)}
					>
						<span className="theme-swatch-dot" aria-hidden="true">
							{selected && <Check size={12} strokeWidth={3} />}
						</span>
						{variant === "full" && <span className="theme-swatch-label">{preset.label}</span>}
					</button>
				);
			})}

			<label
				className={`theme-swatch theme-swatch-custom${isCustom ? " is-selected" : ""}`}
				title="Custom color"
				style={{ "--swatch": color } as CSSProperties}
			>
				<span className="theme-swatch-dot" aria-hidden="true">
					{isCustom ? <Check size={12} strokeWidth={3} /> : <Pipette size={12} />}
				</span>
				{variant === "full" && <span className="theme-swatch-label">Custom</span>}
				<input
					type="color"
					className="theme-color-input"
					aria-label="Pick a custom theme color"
					value={color}
					onChange={(event) => setColor(event.target.value)}
				/>
			</label>

			{variant === "full" && (
				<div className="theme-hex-field">
					<span className="theme-hex-preview" style={{ background: color }} aria-hidden="true" />
					<input
						key={color}
						type="text"
						aria-label="Theme color hex value"
						defaultValue={color}
						maxLength={7}
						spellCheck={false}
						onBlur={(event) => {
							const hex = normalizeHex(event.target.value);
							if (hex) setColor(hex);
							else event.target.value = color;
						}}
						onKeyDown={(event) => {
							if (event.key === "Enter") event.currentTarget.blur();
						}}
					/>
				</div>
			)}
		</div>
	);
}
