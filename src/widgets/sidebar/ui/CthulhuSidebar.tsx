import { SidebarSettingsModalContent } from "./sidebarSettingsComposition.ts";
import { useState, type ReactNode } from "react";
import { lang } from "../../../shared/lib/index.js";
import { Button, Icon, Modal, Tooltip } from "../../../shared/ui/index.js";
import { readResources, type Resource } from "../model/resources.ts";
import ResourceEditor from "./ResourceEditor.tsx";
import SidebarResources from "./SidebarResources.tsx";

const key = "prm.sidebar.resources.coc7";
const empty: Resource[] = [];

export default function CthulhuSidebar({ children, onRandomTables, campaigns, onCreateCampaign }: {
	children: ReactNode;
	campaigns: ReactNode;
	onCreateCampaign: () => void;
	onRandomTables: () => void;
}) {
	const [campaignsCollapsed, setCampaignsCollapsed] = useState(false);
	const [expanded, setExpanded] = useState(false);
	const [mobile, setMobile] = useState(false);
	const [dialog, setDialog] = useState<"Manage links" | "Change log" | "Settings" | null>(null);
	const [versions, setVersions] = useState(() => [readResources(key, empty)]);
	const [position, setPosition] = useState(0);
	const [error, setError] = useState(false);
	const close = () => setDialog(null);
	function move(next: number) {
		try {
			localStorage.setItem(key, JSON.stringify(versions[next]));
			setPosition(next);
			setError(false);
		} catch {
			setError(true);
		}
	}
	return (
		<>
			{campaignsCollapsed && (
				<button
					type="button"
					className="Sidebar__expand"
					title={lang.t("Expand campaigns")}
					aria-label={lang.t("Expand campaigns")}
					onClick={() => setCampaignsCollapsed(false)}
				>
					<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
						<polyline points="15 18 9 12 15 6" />
					</svg>
					<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
						<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14" />
					</svg>
				</button>
			)}
			<button className="App__mobileNavButton" aria-expanded={mobile}
				aria-label={lang.t(mobile ? "Close navigation" : "Open navigation")} onClick={() => setMobile(!mobile)}>
				<Icon name={mobile ? "x" : "menu"} size={22} />
			</button>
			{mobile && <button className="App__sidebarBackdrop" aria-label={lang.t("Close navigation")} onClick={() => setMobile(false)} />}
			<aside className={["Sidebar App__sidebar", mobile && "Sidebar__mobile_open", expanded && "Sidebar__hovered"].filter(Boolean).join(" ")}
				onPointerEnter={() => setExpanded(true)}
				onPointerLeave={() => setExpanded(false)}
				onFocus={() => setExpanded(true)}
				onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setExpanded(false); }}>
				<Button className="Sidebar__touchToggle" variant="ghost" icon={expanded ? "back" : "menu"}
					aria-label={lang.t("Open navigation")} onClick={() => setExpanded(!expanded)} />
				<div className="Sidebar__section Sidebar__section__campaigns">
					<div className="Sidebar__headerSection">
						<h2 className="Sidebar__sectionTitle"><span>{lang.t("Campaigns")}</span></h2>
						<div className="Sidebar__historyActions" role="group" aria-label={lang.t("Application history")}>
							<Button variant="ghost" size={Button.SIZES.SMALL} className="Sidebar__historyJournal" icon="history" title={lang.t("Change log")} aria-label={lang.t("Change log")} onClick={() => setDialog("Change log")} />
							<Button variant="ghost" size={Button.SIZES.SMALL} icon="undo" title={lang.t("Undo")} aria-label={lang.t("Undo")} disabled={!position} onClick={() => move(position - 1)} />
							<Button variant="ghost" size={Button.SIZES.SMALL} icon="redo" title={lang.t("Redo")} aria-label={lang.t("Redo")} disabled={position === versions.length - 1} onClick={() => move(position + 1)} />
							<Button variant="ghost" size={Button.SIZES.SMALL} className="Sidebar__collapse" title={lang.t("Collapse campaigns")} aria-label={lang.t("Collapse campaigns")} onClick={() => setCampaignsCollapsed(true)}>
								<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
							</Button>
						</div>
					</div>
					<div className="Sidebar__campaignActions">
						<Button onClick={() => {setMobile(false); onCreateCampaign();}} variant="create" icon="plus"><span>{lang.t("New campaign")}</span></Button>
					</div>
					<div className="CoC__campaignList" onClick={() => setMobile(false)}>{campaigns}</div>
				</div>
				<div className="CthulhuSidebar__library" onClick={() => setMobile(false)}>{children}</div>
				<SidebarResources resources={versions[position]} onManage={() => setDialog("Manage links")} onOpenPlayerQuestions={() => { setMobile(false); onRandomTables(); }} />
				{error && <p role="alert">{lang.t("Could not save links in this browser.")}</p>}
				<Tooltip content={lang.t("Settings")}>
					<button className="Sidebar__link Sidebar__settings" onClick={() => setDialog("Settings")}>
						<Icon name="settings" size={20} /><span>{lang.t("Settings")}</span>
					</button>
				</Tooltip>
			</aside>
			{dialog === "Settings" ? (
				<Modal title={lang.t("Settings")} className="SettingsModal__modal" type="confirm" showFooter={false} onConfirm={close} onCancel={close}>
					<SidebarSettingsModalContent previewSystem onCancel={close} />
				</Modal>
			) : dialog && <Modal title={lang.t(dialog)} type="confirm" showFooter={false} onConfirm={close} onCancel={close}>
				{dialog === "Manage links" ? (
					<ResourceEditor initial={versions[position]} resourceKey={key} defaultLinks={empty} onCancel={close}
						onSave={(items) => {
							setVersions([...versions.slice(0, position + 1), items]);
							setPosition(position + 1);
							setError(false);
							close();
						}} />
				) : (
					<ol>{versions.map((links, index) => (
						<li key={index} aria-current={index === position ? "step" : undefined}>
							{index === position && "✓ "}{lang.t("Useful resources")} ({links.length}) {links.map(link => link.label).join(", ")}
						</li>
					))}</ol>
				)}
			</Modal>}
		</>
	);
}
