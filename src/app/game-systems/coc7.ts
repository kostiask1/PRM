import { keeperPanels } from "../../pages/encounter/index.js";
import { KeeperReference, DiceText, CocRollTable } from "../../widgets/rules-reference-modal/index.js";
import { creatures } from "../../../shared/game-systems/systems/coc7/creatures.ts";
import { InvestigatorCreatureFields } from "../../features/edit-monster/index.js";
import { CocMonster, CocStats, CocAbilities } from "../../widgets/monster-stat-block/index.js";
import type { MonsterData } from "../../entities/bestiary/index.js";
import { encounter } from "../../../shared/game-systems/systems/coc7/encounter.ts";
import { investigatorSheet } from "../../widgets/campaign-entity-card/index.js";
import { dice } from "../../../shared/game-systems/systems/coc7/dice.ts";
import { buildCocDemoCampaignBundle } from "../../features/campaign-create/index.js";
import cocLayer1Sky from "../../assets/hero/coc-layer-1-sky.webp";
import cocLayer2Cthulhu from "../../assets/hero/coc-layer-2-cthulhu.webp";
import cocLayer3Town from "../../assets/hero/coc-layer-3-town.webp";
import cocLayer3TownDepth from "../../assets/hero/coc-layer-3-town-depth.webp";
import cocLayer4Harbor from "../../assets/hero/coc-layer-4-harbor.webp";
import cocLayer4HarborDepth from "../../assets/hero/coc-layer-4-harbor-depth.webp";
import cocLayer5Foreground from "../../assets/hero/coc-layer-5-foreground.webp";
import cocLayer5ForegroundDepth from "../../assets/hero/coc-layer-5-foreground-depth.webp";
import "../../assets/components/CthulhuWorkspace.css";
export const ui = {
	panels: keeperPanels,
	content: { DiceText, RollTable: CocRollTable },
	reference: KeeperReference,
	dice,
	catalog: {
		rules: creatures,
		Fields: InvestigatorCreatureFields,
		card: { data: (monster: MonsterData) => monster.coc7, Stats: CocStats, Abilities: CocAbilities, Body: CocMonster },
	},
	encounter,
	characters: investigatorSheet,
	theme: { workspaceClass: "CthulhuWorkspace" },
	layeredHero: {
		layers: [
			{ id: "l1", src: cocLayer1Sky },
			{
				id: "l2",
				src: cocLayer2Cthulhu,
				haze: "linear-gradient(to top, color-mix(in srgb, #4f8c7a 20%, transparent), transparent 56%)",
			},
			{
				id: "l3",
				src: cocLayer3Town,
				depthSrc: cocLayer3TownDepth,
				reliefX: 0.004,
				reliefY: 0.0022,
				haze: "linear-gradient(to top, transparent 22%, color-mix(in srgb, #6ba393 36%, transparent) 38%, transparent 56%)",
			},
			{
				id: "l4",
				src: cocLayer4Harbor,
				depthSrc: cocLayer4HarborDepth,
				reliefX: 0.0055,
				reliefY: 0.003,
			},
			{
				id: "l5",
				src: cocLayer5Foreground,
				depthSrc: cocLayer5ForegroundDepth,
				reliefX: 0.0095,
				reliefY: 0.005,
			},
		] as const,
	},
	buildDemoCampaignBundle: buildCocDemoCampaignBundle,
};
