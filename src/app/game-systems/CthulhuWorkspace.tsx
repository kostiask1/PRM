import { useState } from "react";
import { lang } from "../../shared/lib/index.js";
import { Icon } from "../../shared/ui/index.js";
import { useAppDispatch, useAppSelector } from "../model/index.js";
import { useAppBootstrap } from "../model/useAppBootstrap.ts";
import { CthulhuSidebar } from "../../widgets/sidebar/index.js";
import { SystemHero } from "./SystemPicker.tsx";

const sections = [
	["Campaigns", "folder"],
	["Mythos creatures", "heart"],
	["Rituals", "dice"],
	["Mythos tomes", "book"],
	["Rules Reference", "layers"],
	["Gallery", "archive"],
	["Keeper screen", "shield"],
	["Random tables", "dice"],
] as const;

export default function CthulhuWorkspace() {
	const [selected, select] = useState<number>(0);
	const language = useAppSelector((state) => state.localization.language);
	const currentTheme = useAppSelector((state) => state.ui.theme);
	const dispatch = useAppDispatch();
	useAppBootstrap({ dispatch, currentTheme, loadDndCampaigns: false, campaignsReloadVersion: 0, syncEvent: null });

	return (
		<div className="App CthulhuWorkspace" data-lang={language}>
			<CthulhuSidebar onRandomTables={() => select(sections.length - 1)}>
				<nav className="Sidebar__links" aria-label={lang.t("Library")}>
					<h2 className="Sidebar__sectionTitle"><span>{lang.t("Library")}</span></h2>
					{sections.slice(1, -1).map(([label, icon], index) => (
						<button key={label} className="Sidebar__link"
							aria-current={selected === index + 1 ? "page" : undefined} onClick={() => select(index + 1)}>
							<Icon name={icon} size={18} /><span>{lang.t(label)}</span>
						</button>
					))}
				</nav>
			</CthulhuSidebar>
			<button
				type="button"
				disabled
				className="AiAssistantEdgeExpandV2"
				title={lang.t("AI Assistant is not yet available for Call of Cthulhu.")}
				aria-label={lang.t("AI Assistant is not yet available for Call of Cthulhu.")}
			>
				<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
					<polyline points="15 18 9 12 15 6" />
				</svg>
				<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
					<path d="M12 2.5 14.4 9.6 21.5 12 14.4 14.4 12 21.5 9.6 14.4 2.5 12 9.6 9.6 12 2.5Z" />
				</svg>
			</button>
			<main className="MainContent">
				<section className="MainContent__emptyState Panel">
					<SystemHero active="coc7" />
					<div className="CthulhuWorkspace__empty" aria-live="polite">
						<Icon name={sections[selected][1]} size={32} />
						<h2>{lang.t(sections[selected][0])}</h2>
						<p>{selected === 0 ? lang.t("No campaigns") : lang.t("This section is empty.")}</p>
					</div>
				</section>
			</main>
		</div>
	);
}
