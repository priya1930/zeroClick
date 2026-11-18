import { useEffect, useState } from "react";

export type ThemePreset = { id: string; label: string; color: string };

export const THEME_PRESETS: ThemePreset[] = [
	{ id: "cortex", label: "Cortex", color: "#6c5ce7" },
	{ id: "royal", label: "Royal", color: "#3a5bd9" },
	{ id: "graphite", label: "Graphite", color: "#18181b" },
	{ id: "ocean", label: "Ocean", color: "#0369a1" },
	{ id: "indigo", label: "Indigo", color: "#4f46e5" },
	{ id: "violet", label: "Violet", color: "#7c3aed" },
	{ id: "emerald", label: "Emerald", color: "#059669" },
	{ id: "teal", label: "Teal", color: "#0d9488" },
	{ id: "rose", label: "Rose", color: "#e11d48" },
	{ id: "amber", label: "Amber", color: "#d97706" },
];

export const DEFAULT_THEME_COLOR = THEME_PRESETS[0].color;

// The admin's default (ZeroClick Branding custom metadata) replaces the built-in one. When the admin
// does not allow user themes, everyone gets the admin's colour and mode.
let orgThemeColor = DEFAULT_THEME_COLOR;
let themeLocked = false;
const LOCK_EVENT = "zeroclick:theme-lock";

const STORAGE_KEY = "zeroclick.theme.accent";
const CHANGE_EVENT = "zeroclick:theme-change";
const HEX_PATTERN = /^#[0-9a-f]{6}$/i;

export function normalizeHex(value: string): string | null {
	const trimmed = value.trim().toLowerCase();
	const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(trimmed);
	if (short) return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`;
	return HEX_PATTERN.test(trimmed) ? trimmed : null;
}

function relativeLuminance(hex: string): number {
	const channels = [1, 3, 5].map((index) => {
		const value = parseInt(hex.slice(index, index + 2), 16) / 255;
		return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

/** Text color that stays readable on top of the accent color. */
export function contrastColor(hex: string): string {
	const luminance = relativeLuminance(hex);
	const onWhite = 1.05 / (luminance + 0.05);
	const onBlack = (luminance + 0.05) / 0.05;
	return onWhite >= onBlack ? "#ffffff" : "#18181b";
}

export function readThemeColor(): string {
	if (themeLocked) return orgThemeColor;
	try {
		const stored = window.localStorage.getItem(STORAGE_KEY);
		return (stored && normalizeHex(stored)) || orgThemeColor;
	} catch {
		return orgThemeColor;
	}
}

export function applyThemeColor(color: string): void {
	const hex = normalizeHex(color) ?? orgThemeColor;
	const root = document.documentElement;
	root.style.setProperty("--zc-accent", hex);
	const contrast = contrastColor(hex);
	root.style.setProperty("--zc-accent-contrast", contrast);
	// Light accents (dark text on top) need a much darker shade for readable links and labels.
	root.style.setProperty("--zc-accent-strength", contrast === "#ffffff" ? "84%" : "55%");
}

export function saveThemeColor(color: string): void {
	const hex = normalizeHex(color);
	if (!hex || themeLocked) return;
	applyThemeColor(hex);
	try {
		window.localStorage.setItem(STORAGE_KEY, hex);
	} catch {
		// Storage can be unavailable (private mode); the theme still applies for this session.
	}
	window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: hex }));
}

/* ---------- Light / dark mode ---------- */

export type ThemeMode = "dark" | "light" | "system";

/** Dark glass is the default look; light stays available in Settings → Appearance. */
export const DEFAULT_THEME_MODE: ThemeMode = "dark";
const MODE_STORAGE_KEY = "zeroclick.theme.mode";
const MODE_EVENT = "zeroclick:theme-mode";
let orgThemeMode: ThemeMode = DEFAULT_THEME_MODE;

export function readThemeMode(): ThemeMode {
	if (themeLocked) return orgThemeMode;
	try {
		const stored = window.localStorage.getItem(MODE_STORAGE_KEY);
		if (stored === "dark" || stored === "light" || stored === "system") return stored;
	} catch {
		// Storage can be unavailable; fall back to the default.
	}
	return orgThemeMode;
}

const SYSTEM_DARK_QUERY = "(prefers-color-scheme: dark)";
let systemQuery: MediaQueryList | null = null;

/** "system" follows the device setting; the others are fixed. */
function resolveThemeMode(mode: ThemeMode): "dark" | "light" {
	if (mode !== "system") return mode;
	return window.matchMedia(SYSTEM_DARK_QUERY).matches ? "dark" : "light";
}

/** Dark mode = the "dark" class on <html> (also switches the shadcn components). */
export function applyThemeMode(mode: ThemeMode): void {
	const resolved = resolveThemeMode(mode);
	const root = document.documentElement;
	root.classList.toggle("dark", resolved === "dark");
	root.dataset.mode = resolved;
	root.style.colorScheme = resolved;
	// While on "system", switch live when the device changes between light and dark.
	systemQuery ??= window.matchMedia(SYSTEM_DARK_QUERY);
	systemQuery.onchange = mode === "system" ? () => applyThemeMode("system") : null;
}

export function saveThemeMode(mode: ThemeMode): void {
	if (themeLocked) return;
	applyThemeMode(mode);
	try {
		window.localStorage.setItem(MODE_STORAGE_KEY, mode);
	} catch {
		// The mode still applies for this session.
	}
	window.dispatchEvent(new CustomEvent(MODE_EVENT, { detail: mode }));
}

export function useThemeMode(): [ThemeMode, (mode: ThemeMode) => void] {
	const [mode, setMode] = useState(readThemeMode);
	useEffect(() => {
		const handleChange = (event: Event) => setMode((event as CustomEvent<ThemeMode>).detail);
		window.addEventListener(MODE_EVENT, handleChange);
		return () => window.removeEventListener(MODE_EVENT, handleChange);
	}, []);
	return [mode, saveThemeMode];
}

/**
 * Sets the admin's theme (from ZeroClick Branding) and re-applies the theme. A user's own choice
 * still wins unless the admin locked the theme.
 */
export function setOrgTheme(options: { color: string | null; mode: ThemeMode | null; locked: boolean }): void {
	orgThemeColor = (options.color && normalizeHex(options.color)) || DEFAULT_THEME_COLOR;
	orgThemeMode = options.mode === "dark" || options.mode === "light" || options.mode === "system"
		? options.mode
		: DEFAULT_THEME_MODE;
	themeLocked = options.locked;
	const color = readThemeColor();
	const mode = readThemeMode();
	applyThemeColor(color);
	applyThemeMode(mode);
	window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: color }));
	window.dispatchEvent(new CustomEvent(MODE_EVENT, { detail: mode }));
	window.dispatchEvent(new CustomEvent(LOCK_EVENT, { detail: themeLocked }));
}

/** True when the admin has set one theme for everyone (Allow User Theme unchecked). */
export function useThemeLocked(): boolean {
	const [locked, setLocked] = useState(themeLocked);
	useEffect(() => {
		const handleChange = (event: Event) => setLocked((event as CustomEvent<boolean>).detail);
		window.addEventListener(LOCK_EVENT, handleChange);
		setLocked(themeLocked);
		return () => window.removeEventListener(LOCK_EVENT, handleChange);
	}, []);
	return locked;
}

export function useThemeColor(): [string, (color: string) => void] {
	const [color, setColor] = useState(readThemeColor);

	useEffect(() => {
		const handleChange = (event: Event) => setColor((event as CustomEvent<string>).detail);
		window.addEventListener(CHANGE_EVENT, handleChange);
		return () => window.removeEventListener(CHANGE_EVENT, handleChange);
	}, []);

	return [color, saveThemeColor];
}
