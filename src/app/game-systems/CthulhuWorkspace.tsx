import Reference from "./Reference.tsx";
import { useCocCampaigns } from "./Campaigns.tsx";
import "./CoC.css";
import { useState } from "react";
import { lang } from "../../shared/lib/index.js";
import { Button, Icon } from "../../shared/ui/index.js";
import ProjectGuide from "../routing/ProjectGuide.tsx";
import { CthulhuSidebar } from "../../widgets/sidebar/index.js";
import { SystemHero } from "./SystemPicker.tsx";

const sections = [
	["Campaigns", "folder"],
	["Bestiary", "skull"],
	["Rituals", "magic"],
	["Mythos tomes", "book"],
	["Rules Reference", "list"],
	["Gallery", "image"],
	["Keeper screen", "swords"],
	["Random tables", "dice"],
] as const;

export default function CthulhuWorkspace() {
	const [selected, setSelected] = useState(0);
	const editor = useCocCampaigns();
	function select(index: number) {
		if (!editor.canLeave()) return;
		editor.reset();
		setSelected(index);
	}
	return (
		<>
			{editor.dialog}
			<CthulhuSidebar onCreateCampaign={editor.createCampaign}
				campaigns={editor.list.map(item => <button key={item.slug} className="Sidebar__link" aria-current={editor.campaign?.slug === item.slug ? "page" : undefined} title={item.name} onClick={() => editor.open(item)}>
					<Icon name={item.completed ? "check" : "folder"} size={16} /><span>{item.name}</span>
				</button>)}
				onRandomTables={() => select(sections.length - 1)}>
				<nav className="Sidebar__links" aria-label={lang.t("Library")}>
					<h2 className="Sidebar__sectionTitle"><span>{lang.t("Library")}</span></h2>
					{sections.slice(1, -1).map(([label, icon], index) => (
						<button key={label} className="Sidebar__link"
							aria-current={!editor.campaign && selected === index + 1 ? "page" : undefined} onClick={() => select(index + 1)}>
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
			{editor.view ?? (selected === 1 || selected === 4 ? <section className="Panel CoC">
				<header className="Panel__header"><Button icon="back" title={lang.t("Back")} onClick={() => select(0)} variant="ghost" /><h2>{lang.t(sections[selected][0])}</h2></header>
				<div className="CoC__body"><Reference key={selected} bestiary={selected === 1} /></div>
			</section> : <section className="MainContent__emptyState Panel">
				<SystemHero active="coc7" create={editor.createCampaign} />
				{editor.error && <p role="alert">{editor.error}</p>}
				{selected === 0 ? <ProjectGuide /> : <div className="CthulhuWorkspace__empty" aria-live="polite">
					<button className="Button" onClick={() => select(0)}><Icon name="back" size={16} />{lang.t("Back")}</button>
					<h2>{lang.t(sections[selected][0])}</h2>
					<p>{lang.t("This section is empty.")}</p>
				</div>}
			</section>)}
		</>
	);
}
