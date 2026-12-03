export const THEMES = Object.freeze({
	LIGHT: "light",
	LIGHT_PARCHMENT: "light-parchment",
	LIGHT_SLATE: "light-slate",
	DARK: "dark",
	DARK_OBSIDIAN: "dark-obsidian",
	DARK_SLATE: "dark-slate",
	DARK_MIDNIGHT: "dark-midnight",
	DARK_TAVERN: "dark-tavern",
	DARK_CRIMSON: "dark-crimson",
	DARK_ASH: "dark-ash",
	DARK_ABYSS: "dark-abyss",
	DARK_ONYX: "dark-onyx",
} as const);

export type Theme = (typeof THEMES)[keyof typeof THEMES];
export type ThemeColorScheme = "light" | "dark";

export interface ThemePreviewColors {
	bg: string;
	sidebar: string;
	panel: string;
	border: string;
	text: string;
	accent: string;
}

export interface ThemeDefinition {
	id: Theme;
	labelKey: string;
	colorScheme: ThemeColorScheme;
	preview: ThemePreviewColors;
}

export const THEME_DEFINITIONS: readonly ThemeDefinition[] = Object.freeze([
	{
		id: THEMES.LIGHT,
		labelKey: "Sage Emerald",
		colorScheme: "light",
		preview: {
			bg: "#f7f8f6",
			sidebar: "#152925",
			panel: "#ffffff",
			border: "#e2e8e2",
			text: "#20332d",
			accent: "#24745b",
		},
	},
	{
		id: THEMES.LIGHT_PARCHMENT,
		labelKey: "Warm Parchment",
		colorScheme: "light",
		preview: {
			bg: "#f6f1e6",
			sidebar: "#241c15",
			panel: "#fdfaf2",
			border: "#dcd1bc",
			text: "#2c2319",
			accent: "#9a6520",
		},
	},
	{
		id: THEMES.LIGHT_SLATE,
		labelKey: "Nordic Paper",
		colorScheme: "light",
		preview: {
			bg: "#f4f6f9",
			sidebar: "#18202c",
			panel: "#ffffff",
			border: "#d7e0ea",
			text: "#1b2430",
			accent: "#2b6cb0",
		},
	},
	{
		id: THEMES.DARK,
		labelKey: "Carbon Emerald",
		colorScheme: "dark",
		preview: {
			bg: "#111414",
			sidebar: "#161b1a",
			panel: "#1c2321",
			border: "#313e3a",
			text: "#edf2f0",
			accent: "#52cfa2",
		},
	},
	{
		id: THEMES.DARK_OBSIDIAN,
		labelKey: "Obsidian Gold",
		colorScheme: "dark",
		preview: {
			bg: "#121110",
			sidebar: "#181614",
			panel: "#1e1b18",
			border: "#3a342d",
			text: "#f2ede4",
			accent: "#d9a441",
		},
	},
	{
		id: THEMES.DARK_SLATE,
		labelKey: "Nordic Slate",
		colorScheme: "dark",
		preview: {
			bg: "#0f1216",
			sidebar: "#151a21",
			panel: "#1b212a",
			border: "#323d4d",
			text: "#edf2f7",
			accent: "#60a5fa",
		},
	},
	{
		id: THEMES.DARK_MIDNIGHT,
		labelKey: "Arcane Midnight",
		colorScheme: "dark",
		preview: {
			bg: "#10101a",
			sidebar: "#161625",
			panel: "#1d1d30",
			border: "#383859",
			text: "#efeff8",
			accent: "#a78bfa",
		},
	},
	{
		id: THEMES.DARK_TAVERN,
		labelKey: "Dark Tavern",
		colorScheme: "dark",
		preview: {
			bg: "#161210",
			sidebar: "#1e1815",
			panel: "#251f1b",
			border: "#473c35",
			text: "#f5ece3",
			accent: "#e08a5b",
		},
	},
	{
		id: THEMES.DARK_CRIMSON,
		labelKey: "Crimson Grimoire",
		colorScheme: "dark",
		preview: {
			bg: "#121012",
			sidebar: "#191518",
			panel: "#211c20",
			border: "#423840",
			text: "#f3eef0",
			accent: "#d96b78",
		},
	},
	{
		id: THEMES.DARK_ASH,
		labelKey: "Moonlit Ash",
		colorScheme: "dark",
		preview: {
			bg: "#111214",
			sidebar: "#17191c",
			panel: "#1c1e22",
			border: "#363a42",
			text: "#f0f2f5",
			accent: "#cbd5e1",
		},
	},
	{
		id: THEMES.DARK_ABYSS,
		labelKey: "Abyssal Ocean",
		colorScheme: "dark",
		preview: {
			bg: "#0c161d",
			sidebar: "#101d26",
			panel: "#14232e",
			border: "#284152",
			text: "#e8f3f8",
			accent: "#2dd4bf",
		},
	},
	{
		id: THEMES.DARK_ONYX,
		labelKey: "Pure Onyx",
		colorScheme: "dark",
		preview: {
			bg: "#09090b",
			sidebar: "#101014",
			panel: "#141418",
			border: "#2b2b33",
			text: "#f4f4f5",
			accent: "#38bdf8",
		},
	},
]);

export const THEME_IDS: readonly Theme[] = Object.freeze(
	THEME_DEFINITIONS.map((item) => item.id),
);

const THEME_BY_ID = new Map<string, ThemeDefinition>(
	THEME_DEFINITIONS.map((item) => [item.id, item]),
);

const DEFAULT_THEME_DEFINITION = THEME_DEFINITIONS[0];

export function isSupportedTheme(value: unknown): value is Theme {
	return typeof value === "string" && THEME_BY_ID.has(value);
}

export function normalizeTheme(theme: unknown): Theme {
	return isSupportedTheme(theme) ? theme : THEMES.LIGHT;
}

export function getThemeDefinition(theme: unknown): ThemeDefinition {
	return THEME_BY_ID.get(normalizeTheme(theme)) ?? DEFAULT_THEME_DEFINITION;
}

export function getThemeColorScheme(theme: unknown): ThemeColorScheme {
	return getThemeDefinition(theme).colorScheme;
}

export function isDarkTheme(theme: unknown): boolean {
	return getThemeColorScheme(theme) === "dark";
}
