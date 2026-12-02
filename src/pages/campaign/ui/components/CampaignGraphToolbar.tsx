import type { CSSProperties } from "react";
import { useEffect, useRef, useState } from "react";

import {
	Button,
	Icon,
	usePointerDownOutsideDismissal,
} from "../../../../shared/ui/index.js";
import { lang } from "../../../../shared/lib/index.js";
import type { CampaignGraphGroupingMode } from "../../graph.js";
import {
	CAMPAIGN_GRAPH_FILTERS,
	CAMPAIGN_GRAPH_GROUPING_MODES,
	type CampaignGraphConnectionMode,
	type CampaignGraphEnabledFilters,
	type CampaignGraphFilterId,
} from "../../model/campaignGraphPresentation.ts";

type GraphCssProperties = CSSProperties & Record<`--${string}`, string | number>;

interface CampaignGraphToolbarProps {
	query: string;
	onQueryChange: (value: string) => void;
	visibleNodeCount: number;
	totalNodeCount: number;
	onRelayout: () => void;
	connectionMode: CampaignGraphConnectionMode;
	onConnectionModeChange: (mode: CampaignGraphConnectionMode) => void;
	groupingMode: CampaignGraphGroupingMode;
	onGroupingModeChange: (mode: CampaignGraphGroupingMode) => void;
	canUsePlanetary: boolean;
	centeredNodeLabel: string | null;
	onExitPlanetary: () => void;
	selectedNodeLabel: string | null;
	selectedNodeColor: string | null;
	isSelectedCentered: boolean;
	selectedCanOpen: boolean;
	onToggleSelectedPlanetary?: () => void;
	onOpenSelected?: () => void;
	enabledFilters: CampaignGraphEnabledFilters;
	typeCounts: Partial<Record<CampaignGraphFilterId, number>>;
	filterColors: Readonly<Record<CampaignGraphFilterId, string>>;
	onToggleFilter: (filterId: CampaignGraphFilterId) => void;
}

export function CampaignGraphToolbar({
	query,
	onQueryChange,
	visibleNodeCount,
	totalNodeCount,
	onRelayout,
	connectionMode,
	onConnectionModeChange,
	groupingMode,
	onGroupingModeChange,
	canUsePlanetary,
	centeredNodeLabel,
	onExitPlanetary,
	selectedNodeLabel,
	selectedNodeColor,
	isSelectedCentered,
	selectedCanOpen,
	onToggleSelectedPlanetary,
	onOpenSelected,
	enabledFilters,
	typeCounts,
	filterColors,
	onToggleFilter,
}: CampaignGraphToolbarProps) {
	const [isFiltersOpen, setIsFiltersOpen] = useState(false);
	const filtersWrapRef = useRef<HTMLDivElement>(null);
	const filterTriggerRef = useRef<HTMLButtonElement>(null);

	usePointerDownOutsideDismissal({
		containerRef: filtersWrapRef,
		isOpen: isFiltersOpen,
		setIsOpen: setIsFiltersOpen,
	});

	useEffect(() => {
		if (!isFiltersOpen) return undefined;
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "Escape") return;
			event.stopPropagation();
			setIsFiltersOpen(false);
			filterTriggerRef.current?.focus();
		};
		document.addEventListener("keydown", handleKeyDown);
		return () => document.removeEventListener("keydown", handleKeyDown);
	}, [isFiltersOpen]);

	const enabledFilterCount = CAMPAIGN_GRAPH_FILTERS.filter(
		(filter) => enabledFilters[filter.id] !== false,
	).length;
	const hasActiveFilterChanges =
		enabledFilterCount < CAMPAIGN_GRAPH_FILTERS.length ||
		connectionMode === "all";
	const showBottomContext = Boolean(
		selectedNodeLabel &&
			((canUsePlanetary && onToggleSelectedPlanetary) ||
				(selectedCanOpen && onOpenSelected)),
	);

	return (
		<div
			className="CampaignNotesGraph__toolbar"
			role="toolbar"
			aria-label={lang.t("Campaign graph")}
		>
			<div className="CampaignNotesGraph__hudTop">
				<div className="CampaignNotesGraph__hudLeftWrap" ref={filtersWrapRef}>
					<div className="CampaignNotesGraph__hudIsland is_search">
						<label className="CampaignNotesGraph__searchWrap">
							<span className="CampaignNotesGraph__visuallyHidden">
								{lang.t("Search graph...")}
							</span>
							<input
								className="CampaignNotesGraph__search"
								value={query}
								onChange={(event) => onQueryChange(event.target.value)}
								placeholder={lang.t("Search graph...")}
							/>
							<span className="CampaignNotesGraph__visibleCount">
								{visibleNodeCount}/{totalNodeCount}
							</span>
						</label>
						<Button
							ref={filterTriggerRef}
							variant="ghost"
							size={Button.SIZES.SMALL}
							icon="filter"
							onClick={() => setIsFiltersOpen((previous) => !previous)}
							className={`CampaignNotesGraph__filtersTrigger${hasActiveFilterChanges ? " is_filtered" : ""}`}
							aria-expanded={isFiltersOpen}
							aria-haspopup="dialog"
							aria-pressed={isFiltersOpen}
						>
							{lang.t("Filters")}
							{enabledFilterCount < CAMPAIGN_GRAPH_FILTERS.length && (
								<span className="CampaignNotesGraph__filtersBadge">
									{enabledFilterCount}/{CAMPAIGN_GRAPH_FILTERS.length}
								</span>
							)}
						</Button>
					</div>

					{isFiltersOpen && (
						<div
							className="CampaignNotesGraph__filtersPopover"
							role="dialog"
							aria-label={lang.t("Filters")}
						>
							<div className="CampaignNotesGraph__popoverSection">
								<span className="CampaignNotesGraph__popoverLabel">
									{lang.t("Connections")}
								</span>
								<div
									className="CampaignNotesGraph__connectionModes"
									role="group"
									aria-label={lang.t("Connection mode")}
								>
									{(["direct", "all"] as const).map((mode) => (
										<Button
											key={mode}
											variant="ghost"
											size={Button.SIZES.SMALL}
											onClick={() => onConnectionModeChange(mode)}
											className="CampaignNotesGraph__segmentBtn"
											aria-pressed={connectionMode === mode}
										>
											{lang.t(mode === "direct" ? "Direct" : "All")}
										</Button>
									))}
								</div>
							</div>

							<div className="CampaignNotesGraph__popoverSection">
								<span className="CampaignNotesGraph__popoverLabel">
									{lang.t("Node types")}
								</span>
								<div className="CampaignNotesGraph__filters">
									{CAMPAIGN_GRAPH_FILTERS.map((filter) => {
										const count = typeCounts[filter.id] ?? 0;
										return (
											<Button
												key={filter.id}
												variant="ghost"
												size={Button.SIZES.SMALL}
												onClick={() => onToggleFilter(filter.id)}
												className={`CampaignNotesGraph__filter${count === 0 ? " is_empty" : ""}`}
												style={
													{
														"--filter-color": filterColors[filter.id],
													} as GraphCssProperties
												}
												aria-pressed={enabledFilters[filter.id]}
											>
												<span
													className="CampaignNotesGraph__filterDot"
													aria-hidden="true"
												/>
												<span>{lang.t(filter.label)}</span>
												<span className="CampaignNotesGraph__filterCount">
													{count}
												</span>
											</Button>
										);
									})}
								</div>
							</div>
						</div>
					)}
				</div>

				<div className="CampaignNotesGraph__hudRightStack">
					<div className="CampaignNotesGraph__hudIsland is_layout">
						<span className="CampaignNotesGraph__hudLabel">
							{lang.t("Group")}
						</span>
						<div
							className="CampaignNotesGraph__groupingModes"
							role="group"
							aria-label={lang.t("Grouping mode")}
						>
							{CAMPAIGN_GRAPH_GROUPING_MODES.map((mode) => (
								<Button
									key={mode.id}
									variant="ghost"
									size={Button.SIZES.SMALL}
									onClick={() => onGroupingModeChange(mode.id)}
									className="CampaignNotesGraph__segmentBtn"
									aria-pressed={groupingMode === mode.id}
								>
									{lang.t(mode.label)}
								</Button>
							))}
						</div>
						<span
							className="CampaignNotesGraph__hudSeparator"
							role="separator"
							aria-orientation="vertical"
						/>
						<Button
							variant="ghost"
							size={Button.SIZES.SMALL}
							icon="restore"
							onClick={onRelayout}
							className="CampaignNotesGraph__hudIconBtn"
							title={lang.t("Arrange graph")}
							aria-label={lang.t("Arrange graph")}
						/>
						<Button
							variant="ghost"
							size={Button.SIZES.SMALL}
							icon="help"
							className="CampaignNotesGraph__hudIconBtn"
							title={lang.t(
								"Drag nodes to arrange them. Double-click or use the arrow to open an item.",
							)}
							aria-label={lang.t("Graph help")}
						/>
					</div>

					{groupingMode === "planetary" && centeredNodeLabel && (
						<div className="CampaignNotesGraph__centerBadge">
							<Icon name="orbit" size={14} />
							<span>
								{lang.t("Center")}: <strong>{centeredNodeLabel}</strong>
							</span>
							<Button
								variant="ghost"
								size={Button.SIZES.SMALL}
								icon="x"
								onClick={onExitPlanetary}
								className="CampaignNotesGraph__centerExit"
								title={lang.t("Exit planetary view")}
								aria-label={lang.t("Exit planetary view")}
							/>
						</div>
					)}
				</div>
			</div>

			{showBottomContext && (
				<div className="CampaignNotesGraph__hudBottom">
					<div className="CampaignNotesGraph__hudIsland is_context">
						<span
							className="CampaignNotesGraph__contextDot"
							style={
								selectedNodeColor
									? ({ "--graph-node-color": selectedNodeColor } as GraphCssProperties)
									: undefined
							}
							aria-hidden="true"
						/>
						<strong className="CampaignNotesGraph__contextTitle">
							{selectedNodeLabel}
						</strong>
						{canUsePlanetary && onToggleSelectedPlanetary && (
							<Button
								variant={isSelectedCentered ? "primary" : "ghost"}
								size={Button.SIZES.SMALL}
								icon="orbit"
								onClick={onToggleSelectedPlanetary}
								className="CampaignNotesGraph__contextBtn"
								aria-pressed={isSelectedCentered}
							>
								{lang.t(
									isSelectedCentered
										? "Exit planetary view"
										: "Planetary view",
								)}
							</Button>
						)}
						{selectedCanOpen && onOpenSelected && (
							<Button
								variant="ghost"
								size={Button.SIZES.SMALL}
								icon="forward"
								onClick={onOpenSelected}
								className="CampaignNotesGraph__contextBtn"
							>
								{lang.t("Open")}
							</Button>
						)}
					</div>
				</div>
			)}
		</div>
	);
}
