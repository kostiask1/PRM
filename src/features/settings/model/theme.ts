import {
	THEMES,
	THEME_DEFINITIONS,
	THEME_IDS,
	getThemeColorScheme,
	getThemeDefinition,
	isDarkTheme,
	isSupportedTheme,
	normalizeTheme,
	type Theme,
	type ThemeColorScheme,
	type ThemeDefinition,
	type ThemePreviewColors,
} from "../../../shared/lib/index.js";

export {
	THEMES,
	THEME_DEFINITIONS,
	THEME_IDS,
	getThemeColorScheme,
	getThemeDefinition,
	isDarkTheme,
	isSupportedTheme,
	normalizeTheme,
	type Theme,
	type ThemeColorScheme,
	type ThemeDefinition,
	type ThemePreviewColors,
};

export function getNextTheme(theme: Theme): Theme {
	return isDarkTheme(theme) ? THEMES.LIGHT : THEMES.DARK;
}

export function getThemeToggleIcon(theme: Theme): "moon" | "sun" {
	return isDarkTheme(theme) ? "sun" : "moon";
}

export function applyTheme(theme: unknown): void {
	if (typeof document === "undefined") return;
	const normalized = normalizeTheme(theme);
	document.documentElement.setAttribute("data-theme", normalized);
	document.documentElement.setAttribute(
		"data-color-scheme",
		getThemeColorScheme(normalized),
	);
}
