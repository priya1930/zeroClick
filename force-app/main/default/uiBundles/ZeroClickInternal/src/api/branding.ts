import { useEffect, useState } from "react";
import { brandingRequest } from "./salesforce";
import { setOrgTheme, type ThemeMode } from "../theme/theme";

/**
 * App name, logo, default theme and sidebar links, set by an admin in Custom Metadata
 * (ZeroClick Branding and ZeroClick Navigation Item) and served by BrandingRestController.
 */
export type BrandingNavigationItem = {
	label: string;
	path: string;
	icon: string | null;
	/** https:// links open in a new tab. */
	external: boolean;
};

export type Branding = {
	appName: string;
	logoText: string;
	logoUrl: string | null;
	themeColor: string | null;
	themeMode: ThemeMode | null;
	allowUserTheme: boolean;
	navigation: BrandingNavigationItem[];
};

// The last branding is kept in this browser so the right name, logo and colours show at once on
// the next visit, before Salesforce answers.
const CACHE_KEY = "zeroclick.branding";
const CHANGE_EVENT = "zeroclick:branding";

let current: Branding | null = readCache();
let loading: Promise<Branding | null> | null = null;

function readCache(): Branding | null {
	try {
		const stored = window.localStorage.getItem(CACHE_KEY);
		return stored ? (JSON.parse(stored) as Branding) : null;
	} catch {
		return null;
	}
}

function apply(branding: Branding) {
	current = branding;
	if (branding.appName) document.title = branding.appName;
	setOrgTheme({ color: branding.themeColor, mode: branding.themeMode, locked: !branding.allowUserTheme });
	window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
}

/** Applies the cached branding straight away, then the latest from Salesforce. */
export function loadBranding(): Promise<Branding | null> {
	if (current) apply(current);
	loading ??= brandingRequest<Branding>()
		.then((branding) => {
			apply(branding);
			try {
				window.localStorage.setItem(CACHE_KEY, JSON.stringify(branding));
			} catch {
				// Storage can be unavailable; the branding still applies for this visit.
			}
			return branding;
		})
		.catch(() => current) // Keep the cached or built-in look if Salesforce can't be reached.
		.finally(() => { loading = null; });
	return loading;
}

export function useBranding(): Branding | null {
	const [branding, setBranding] = useState(current);
	useEffect(() => {
		const update = () => setBranding(current);
		window.addEventListener(CHANGE_EVENT, update);
		update();
		return () => window.removeEventListener(CHANGE_EVENT, update);
	}, []);
	return branding;
}
