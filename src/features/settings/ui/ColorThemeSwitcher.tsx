import type { CSSProperties } from "react";
import "../../../assets/components/ColorThemeSwitcher.css";
import { classNames, lang } from "../../../shared/lib/index.js";
import { Icon } from "../../../shared/ui/index.js";
import {
	THEME_DEFINITIONS,
	normalizeTheme,
	type Theme,
	type ThemeDefinition,
} from "../model/theme.ts";

export interface ColorThemeSwitcherProps {
	theme: Theme;
	onChange: (theme: Theme) => void;
}

const LIGHT_THEMES = THEME_DEFINITIONS.filter(
	(definition) => definition.colorScheme === "light",
);
const DARK_THEMES = THEME_DEFINITIONS.filter(
	(definition) => definition.colorScheme === "dark",
);

function createSwatchStyle(definition: ThemeDefinition): CSSProperties {
	return {
		"--swatch-bg": definition.preview.bg,
		"--swatch-sidebar": definition.preview.sidebar,
		"--swatch-panel": definition.preview.panel,
		"--swatch-border": definition.preview.border,
		"--swatch-text": definition.preview.text,
		"--swatch-accent": definition.preview.accent,
	} as CSSProperties;
}

function ThemeGroup({
	title,
	icon,
	themes,
	activeTheme,
	onSelect,
}: {
	title: string;
	icon: "sun" | "moon";
	themes: readonly ThemeDefinition[];
	activeTheme: Theme;
	onSelect: (theme: Theme) => void;
}) {
	return (
		<div className="ColorThemeSwitcher__group">
			<div className="ColorThemeSwitcher__groupHeader">
				<Icon name={icon} size={14} />
				<span>{title}</span>
			</div>
			<div className="ColorThemeSwitcher__grid">
				{themes.map((definition) => {
					const isActive = activeTheme === definition.id;
					const label = lang.t(definition.labelKey);
					return (
						<button
							key={definition.id}
							type="button"
							role="radio"
							aria-checked={isActive}
							className={classNames("ColorThemeSwitcher__card", {
								"ColorThemeSwitcher__card--active": isActive,
							})}
							style={createSwatchStyle(definition)}
							onClick={() => onSelect(definition.id)}
						>
							<span className="ColorThemeSwitcher__preview" aria-hidden="true">
								<span className="ColorThemeSwitcher__previewSidebar">
									<span className="ColorThemeSwitcher__previewSidebarDot" />
									<span className="ColorThemeSwitcher__previewSidebarLine" />
									<span className="ColorThemeSwitcher__previewSidebarLine ColorThemeSwitcher__previewSidebarLine--short" />
								</span>
								<span className="ColorThemeSwitcher__previewMain">
									<span className="ColorThemeSwitcher__previewHeader">
										<span className="ColorThemeSwitcher__previewTitleBar" />
										<span className="ColorThemeSwitcher__previewAccentPill" />
									</span>
									<span className="ColorThemeSwitcher__previewPanel">
										<span className="ColorThemeSwitcher__previewLine" />
										<span className="ColorThemeSwitcher__previewLine ColorThemeSwitcher__previewLine--muted" />
									</span>
								</span>
							</span>
							<span className="ColorThemeSwitcher__footer">
								<span className="ColorThemeSwitcher__name">{label}</span>
								<span className="ColorThemeSwitcher__check" aria-hidden="true">
									{isActive ? <Icon name="check" size={13} /> : null}
								</span>
							</span>
						</button>
					);
				})}
			</div>
		</div>
	);
}

export default function ColorThemeSwitcher({
	theme: currentTheme,
	onChange,
}: ColorThemeSwitcherProps) {
	const activeTheme = normalizeTheme(currentTheme);

	return (
		<div
			className="ColorThemeSwitcher"
			role="radiogroup"
			aria-label={lang.t("Theme")}
		>
			<ThemeGroup
				title={lang.t("Light themes")}
				icon="sun"
				themes={LIGHT_THEMES}
				activeTheme={activeTheme}
				onSelect={onChange}
			/>
			<ThemeGroup
				title={lang.t("Dark themes")}
				icon="moon"
				themes={DARK_THEMES}
				activeTheme={activeTheme}
				onSelect={onChange}
			/>
		</div>
	);
}
