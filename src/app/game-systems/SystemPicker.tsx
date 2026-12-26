import { systemHref } from "../../shared/lib/gameSystem.ts";
import { lang } from "../../shared/lib/index.js";
import { Icon, Tooltip } from "../../shared/ui/index.js";
import "./SystemPicker.css";

const systems = [
	{ id: "dnd55", name: "D&D 5.5" },
	{ id: "coc7", name: "Call of Cthulhu 7e" },
] as const;
type SystemId = typeof systems[number]["id"];

export function SystemHero({ active, create }: { active: SystemId; create?: () => void }) {
	return (
		<header className="CampaignHero">
			<div className="CampaignHero__brand">
					<svg
						width="32"
						height="36"
						viewBox="0 0 32 36"
						fill="none"
						stroke="currentColor"
						aria-hidden="true"
					>
						<path d="M16 1 31 9v18l-15 8L1 27V9zM1 9l15-2 15 2-5 16-10 10L6 25zM16 1v6L6 25h20L16 7M1 27l5-2m20 0 5 2" />
					</svg>
					<Tooltip content={<strong>Prepare, Roll, Memorize</strong>}>
						<span tabIndex={0} aria-label="Prepare, Roll, Memorize">PRM</span>
					</Tooltip>
				</div>
			<h1>{lang.t("Choose a game system")}</h1>
			<nav className="SystemPicker" aria-label={lang.t("Game system")}>
				{systems.map(({ id, name }) => (
					<a key={id} href={systemHref(id)} aria-current={active === id ? "page" : undefined}>
						<Icon name={id === "dnd55" ? "dice" : "book"} size={20} />
						{name}
						{active === id && <Icon name="check" size={16} />}
					</a>
				))}
			</nav>
			<button type="button" disabled={!create} onClick={() => create?.()}>＋ {lang.t("New campaign")}</button>
		</header>
	);
}
