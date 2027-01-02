import { useCreatureCatalog } from "../../../../entities/bestiary/index.js";
import { useEncounterRules } from "../../../../shared/ui/index.js";
import { KeeperImage } from "./KeeperImage.tsx";
import { Fragment } from "react";
import { useBoardTabs, usePanelCatalog } from "./PanelCatalog.ts";
import { EditableField, Input } from "../../../../features/editor/ui/index.js";
import {
	createNoteCardComponent,
	SimplifiedNotesProvider,
} from "../../../../features/notes/ui/index.js";
import { renderMentionText } from "../../../../features/entity-link/index.js";
import {
	getNoteListLabel,
	isNoteEmpty,
	lang,
	type SharedNote,
} from "../../../../shared/lib/index.js";
import { sessionApi } from "../../../../entities/session/index.js";
import { GridSettings } from "./GridSettings.ts";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ImageGallery } from "../../../../features/images/index.js";
import {
	campaignApi,
	type CampaignEntityRecord,
	type CharacterData,
	type LocationData,
} from "../../../../entities/campaign/index.js";
import {
	CharacterCard,
	LocationCard,
} from "../../../../widgets/campaign-entity-card/index.js";
import { Button, Icon, Modal, Tooltip } from "../../../../shared/ui/index.js";
import { WebEmbedTile } from "./WebEmbedTile.tsx";
import { PanelSearch } from "./PanelSearch.tsx";
import { PanelScroll } from "./PanelScroll.tsx";
import {
	SpellCard,
	renderSpellCardContent,
} from "../../../../widgets/spells-browser/index.js";
import { MonsterStatBlock } from "../../../../widgets/monster-stat-block/index.js";
import type { BestiaryMonster } from "../../../../entities/bestiary/index.js";
import { EncounterMonsterEditorModal, EncounterRulesReferenceContent } from "./EncounterBestiary.tsx";
import {
	getConditionByName,
	getCreatureByName,
	getDiseaseByName,
	getSenseByName,
	getSkillByName,
	getSpellByName,
	getVariantRuleByName,
} from "../../../../features/rules-reference/model.js";
import type { EncounterViewParticipant as Monster } from "../../model/contracts.ts";
import { useEncounterPageRuntime } from "../../model/EncounterPageRuntime.tsx";
import type { useEncounterPageController } from "../../model/useEncounterPageController.ts";
import {
	MAX_BOARD_COLS,
	MAX_BOARD_ROWS,
	SYSTEM_PHASE_IDS,
	findFreeCell,
	getWebEmbedDisplayName,
	isParticipantInPhase,
	normalizeBoardState,
	normalizeWebEmbedUrl,
	planResizeBoardWithRemoval,
	resizeBoard,
	fits,
	linkPhaseTile,
	prunePhaseTileLinks,
	species,
	emptyPlayerPhase,
	tileAtPointer,
	planTileChange,
	unlinkPhaseTile,
	type Board,
	type Tile,
} from "../../model/board.ts";
import { usePhaseTileLinks } from "../../model/usePhaseTileLinks.ts";
import { Phases, InitiativeControl, Trackers, type Patch } from "./BoardControls.tsx";
import { PhaseTileLinksOverlay } from "./PhaseTileLinksOverlay.tsx";
import "../../../../assets/components/EncounterBoard.css";

const EncounterNote = createNoteCardComponent({
	EditableField,
	renderMentionText,
});

type NotePickerItem = {
	id: string;
	label: string;
	scope: "session" | "scene" | "campaign";
	scopeLabel?: string;
	note: SharedNote;
};

type Props = {
	controller: ReturnType<typeof useEncounterPageController>;
	header: (
		gridColumns: number,
		settings: {
			updateViewMode(mode: "grid" | "single"): void;
			updateGridColumns(columns: number): void;
		},
		boardMode: "grid" | "single",
		turnControls: ReactNode,
	) => ReactNode;
	error: ReactNode;
	turns: ReactNode;
	participants: (board: Board, patch: Patch, tracker: (m: Monster) => ReactNode) => ReactNode;
	detail: (mode: "grid" | "single", monsters: Monster[], cols: number) => ReactNode;
};
export default function BoardView({
	controller,
	header,
	error,
	turns,
	participants,
	detail,
}: Props) {
	const { view, gridMonsters } = controller;
	const { requestConfirmation } = useEncounterPageRuntime();
	const encounter = view.encounter!;

	const average = Math.max(1, Math.round(Number(view.initiativeStats.average)) || 11);
	const b = normalizeBoardState(encounter.dmBoard as Partial<Board>, gridMonsters);
	if (!b.manualDC) b.dc = average;
	const skip = emptyPlayerPhase(encounter.monsters, b.dc);
	if (b.active === skip) b.active = skip === "p1" ? "p2" : "p1";
	const [cell, setCell] = useState<{ x: number; y: number } | null>(null);
	const [dragOverCell, setDragOverCell] = useState<string | null>(null);
	const [gallery, setGallery] = useState(false);
	const [entityPicker, setEntityPicker] = useState<{
		kind: "npc" | "characters" | "locations";
		items: CampaignEntityRecord[];
	}>();
	const [notePicker, setNotePicker] = useState<{
		loading: boolean;
		sessionNotes: NotePickerItem[];
		campaignNotes: NotePickerItem[];
	} | null>(null);
	const [webPicker, setWebPicker] = useState<{
		url: string;
		title: string;
		error: string;
	} | null>(null);
	const [editingTileId, editTile] = useState<string>();
	const editingTile = editingTileId ? b.tiles.find(t=>t.id===editingTileId) : undefined;
	const panels = usePanelCatalog();
	const tabs = useBoardTabs();
	const BoardTerms = panels?.Terms ?? Fragment;
	const categories = panels?.categories ?? tabs;
	const [category, setCategory] = useState("");

	const [preview, setPreview] = useState<ReturnType<typeof planTileChange> | null>(null);
	const boardRef = useRef<HTMLDivElement | null>(null);
	const dragCleanup = useRef<(() => void) | null>(null);
	useEffect(() => () => dragCleanup.current?.(), []);
	const [notice, warn] = useState("");
	const patch: Patch = (values, delay) => view.updateBoard({ ...b, ...values }, delay);
	const single = b.single;
	const isGridFull = !single && !findFreeCell(b, 1, 1);
	const canAddColumn = !single && !b.locked && b.cols < MAX_BOARD_COLS;
	const canAddRow = !single && !b.locked && b.rows < MAX_BOARD_ROWS;
	const phaseLinks = usePhaseTileLinks({
		board: b,
		boardRef,
		enabled: b.custom && !single,
		suspended: Boolean(preview),
		onLinkTile: (phaseId, tileId) => patch({ phases: linkPhaseTile(b, phaseId, tileId).phases }),
		onUnlinkTile: (phaseId, tileId) =>
			patch({ phases: unlinkPhaseTile(b, phaseId, tileId).phases }),
	});
	useEffect(() => {
		if (!notice) return;
		const t = setTimeout(() => warn(""), 3200);
		return () => clearTimeout(t);
	}, [notice]);
	const resize = (cols: number, rows: number) => {
		if (b.locked) return;
		try {
			patch(resizeBoard(b, cols, rows));
		} catch {
			try {
				const plan = planResizeBoardWithRemoval(b, cols, rows);
				if (plan.removed.length === 0) {
					warn(lang.t("Not enough room. Close or shrink a panel first."));
					return;
				}
				void requestConfirmation({
					title: lang.t("Resize grid"),
					message: lang.t(
						"Shrinking the grid will remove {count} panel(s) that do not fit. Continue?",
						{ count: plan.removed.length },
					),
				}).then((confirmed) => {
					if (confirmed) patch(plan.board);
				});
			} catch {
				warn(lang.t("Not enough room. Close or shrink a panel first."));
			}
		}
	};
	function change(tile: Tile, delay = 0) {
		if (!fits(b, tile)) return warn(lang.t("Free adjacent cells first."));
		patch({ tiles: b.tiles.map((t) => (t.id === tile.id ? tile : t)) }, delay);
	}
	function drag(event: React.PointerEvent<HTMLButtonElement>, tile: Tile, resize: boolean) {
		if (event.button !== 0 || b.locked || dragCleanup.current) return;
		event.preventDefault();
		event.stopPropagation();
		const el = event.currentTarget;
		const grid = el.closest(".EncounterBoard__grid") as HTMLElement;
		const style = getComputedStyle(grid);
		const gapX = parseFloat(style.columnGap) || 0,
			gapY = parseFloat(style.rowGap) || 0;
		const columns = style.gridTemplateColumns.split(" ").map(parseFloat);
		const rows = style.gridTemplateRows.split(" ").map(parseFloat);
		function track(offset: number, sizes: number[], gap: number) {
			for (let i = 0; i < sizes.length; i++) {
				if (offset < sizes[i] + gap / 2) return i;
				offset -= sizes[i] + gap;
			}
			return sizes.length - 1;
		}
		const panel = el.closest(".EncounterBoard__tile") as HTMLElement;
		const bounds = panel.getBoundingClientRect();
		let ghost: HTMLElement | undefined;
		function moveGhost(e: PointerEvent) {
			if (!ghost) {
				ghost = panel.cloneNode(true) as HTMLElement;
				ghost.inert = true;
				ghost.classList.add("EncounterBoard__ghost");
				ghost.setAttribute("aria-hidden", "true");
				ghost.querySelectorAll("[id]").forEach((node) => node.removeAttribute("id"));
				ghost.querySelectorAll("iframe").forEach((node) => node.remove());
				ghost.style.width = bounds.width + "px";
				ghost.style.height = bounds.height + "px";
				document.body.appendChild(ghost);
				const scroll = ghost.querySelector(".EncounterBoard__scroll");
				if (scroll)
					scroll.scrollTop = panel.querySelector(".EncounterBoard__scroll")?.scrollTop ?? 0;
			}
			ghost.style.transform =
				"translate3d(" +
				(bounds.left + e.clientX - event.clientX) +
				"px," +
				(bounds.top + e.clientY - event.clientY) +
				"px,0)";
		}
		const plan = (e: PointerEvent) => {
			const rect = grid.getBoundingClientRect();
			const x = track(
				e.clientX - rect.left - grid.clientLeft + grid.scrollLeft,
				columns,
				gapX,
			);
			const y = track(e.clientY - rect.top - grid.clientTop + grid.scrollTop, rows, gapY);
			const candidate = tileAtPointer(b, tile, x, y, resize);
			const result = planTileChange(b, tile, candidate, !resize);
			if (
				e.clientX < rect.left ||
				e.clientX > rect.right ||
				e.clientY < rect.top ||
				e.clientY > rect.bottom
			)
				result.valid = false;
			return result;
		};
		const clear = () => {
			el.onpointermove = el.onpointerup = el.onpointercancel = el.onlostpointercapture = null;
			ghost?.remove();
			dragCleanup.current = null;
			setPreview(null);
		};
		el.setPointerCapture(event.pointerId);
		dragCleanup.current = clear;
		el.onpointermove = (e) => {
			if (!resize) moveGhost(e);
			setPreview(plan(e));
		};
		el.onpointercancel = el.onlostpointercapture = clear;
		el.onpointerup = (e) => {
			clear();
			if (Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) < 3) return;
			const result = plan(e);
			if (result.valid) patch({ tiles: result.tiles });
			else warn(lang.t("Not enough free cells."));
		};
	}
	function close() {
		setCell(null);
		setCategory("");
		setEntityPicker(undefined);
		setNotePicker(null);
		setWebPicker(null);
		setGallery(false);
	}
	function openEntityPicker(kind: "npc" | "characters" | "locations") {
		const slug = controller.renderContext!.campaign.slug;
		if (!slug) return;
		campaignApi
			.getEntities(slug, kind)
			.then((items) => setEntityPicker({ kind, items: items ?? [] }))
			.catch(() => warn(lang.t("Cannot load NPCs")));
	}
	function mapNotePickerItems(
		notes: unknown,
		scope: NotePickerItem["scope"],
		prefix: string,
		scopeLabel?: string,
	): NotePickerItem[] {
		if (!Array.isArray(notes)) return [];
		return (notes as SharedNote[])
			.filter((note) => note && typeof note === "object" && !isNoteEmpty(note))
			.map((note, index) => ({
				id: `${prefix}:${String(note.id ?? index)}`,
				label: getNoteListLabel(note) || lang.t("Notes"),
				scope,
				scopeLabel,
				note,
			}));
	}
	function openNotePicker() {
		const { campaign, sessionId } = controller.renderContext!;
		const campaignNotes = mapNotePickerItems(campaign.notes, "campaign", "campaign");
		const shouldLoadSession = Boolean(campaign.slug && sessionId);
		setNotePicker({
			loading: shouldLoadSession,
			sessionNotes: [],
			campaignNotes,
		});
		if (!shouldLoadSession) return;
		sessionApi
			.getSession(campaign.slug, String(sessionId))
			.then((session) => {
				const data =
					session && typeof session.data === "object" && session.data !== null
						? (session.data as Record<string, unknown>)
						: {};
				const sessionNotes = [
					...mapNotePickerItems(data.notes, "session", "session"),
					...(Array.isArray(data.scenes)
						? data.scenes.flatMap((scene, sceneIndex) => {
								if (!scene || typeof scene !== "object") return [];
								const sceneRecord = scene as Record<string, unknown>;
								const sceneName =
									typeof sceneRecord.name === "string" && sceneRecord.name.trim()
										? sceneRecord.name.trim()
										: lang.t("Scene notes");
								return mapNotePickerItems(
									sceneRecord.notes,
									"scene",
									`scene:${String(sceneRecord.id ?? sceneIndex)}`,
									sceneName,
								);
							})
						: []),
				];
				setNotePicker((prev) => (prev ? { ...prev, loading: false, sessionNotes } : null));
			})
			.catch(() => {
				setNotePicker((prev) => (prev ? { ...prev, loading: false } : null));
				warn(lang.t("Cannot load session notes"));
			});
	}
	function addExistingNote(item: NotePickerItem) {
		add("notes", item.label || lang.t("Notes"), undefined, {
			title: item.note.title || undefined,
			text: item.note.text || "",
			images:
				Array.isArray(item.note.images) && item.note.images.length
					? [...item.note.images]
					: undefined,
		});
	}
	function addAtCell(
		targetCell: { x: number; y: number },
		kind: string,
		name: string,
		data?: Record<string, unknown>,
		extra?: Partial<Pick<Tile, "title" | "text" | "images">>,
	) {
		const tile = { ...targetCell, w: 1, h: 1, kind, name, data, ...extra, id: crypto.randomUUID() };
		if (fits(b, tile)) {
			patch({ tiles: [...b.tiles, tile], hidden: b.hidden.filter((n) => n !== name) });
			return true;
		}
		return false;
	}
	function add(
		kind: string,
		name: string,
		data?: Record<string, unknown>,
		extra?: Partial<Pick<Tile, "title" | "text" | "images">>,
	) {
		if (!cell) return;
		if (!addAtCell(cell, kind, name, data, extra)) {
			warn(lang.t("Could not add item to panel."));
		}
		close();
	}
	async function handleCellDrop(
		event: React.DragEvent<HTMLButtonElement>,
		targetCell: { x: number; y: number },
	) {
		event.preventDefault();
		setDragOverCell(null);
		if (b.locked) return;

		const participantPayload = event.dataTransfer.getData("application/x-prm-participant");
		if (participantPayload) {
			try {
				const parsed = JSON.parse(participantPayload) as { name?: unknown };
				const name = typeof parsed?.name === "string" ? parsed.name.trim() : "";
				if (!name) return;
				addAtCell(targetCell, "live", name);
			} catch {
				warn(lang.t("Could not add item to panel."));
			}
			return;
		}

		const imagePayload = event.dataTransfer.getData("application/x-prm-image");
		if (imagePayload) {
			try {
				const parsed = JSON.parse(imagePayload) as { name?: unknown; url?: unknown };
				const url = typeof parsed?.url === "string" ? parsed.url.trim() : "";
				if (!url) return;
				const name =
					typeof parsed?.name === "string" && parsed.name.trim()
						? parsed.name.trim()
						: lang.t("Image");
				addAtCell(targetCell, "image", name, { url });
			} catch {
				warn(lang.t("Could not add item to panel."));
			}
			return;
		}

		const rulesLinkPayload = event.dataTransfer.getData("application/x-prm-rules-link");
		if (rulesLinkPayload) {
			try {
				const parsed = JSON.parse(rulesLinkPayload) as {
					type?: unknown;
					name?: unknown;
					tab?: unknown;
				};
				const rawType = typeof parsed?.type === "string" ? parsed.type : "";
				const rawName = typeof parsed?.name === "string" ? parsed.name.trim() : "";
				const rawTab = typeof parsed?.tab === "string" ? parsed.tab.trim() : undefined;
				if (!rawName) return;

				if (panels?.resolveRuleLink) {
					const panelItem = await panels.resolveRuleLink(
						{ type: rawType, name: rawName, tab: rawTab },
						new AbortController().signal,
					);
					if (panelItem) {
						addAtCell(targetCell, panelItem.kind, panelItem.name, panelItem.data);
						return;
					}
					if (rawType !== "creature" && rawType !== "bestiary") {
						warn(lang.t("Could not find item: {name}", { name: rawName }));
						return;
					}
				}

				const config: Record<
					string,
					{ kind: string; load: (value: string) => Promise<unknown> }
				> = {
					spell: { kind: "spells", load: getSpellByName },
					creature: { kind: "bestiary", load: getCreatureByName },
					bestiary: { kind: "bestiary", load: getCreatureByName },
					condition: { kind: "conditions", load: getConditionByName },
					status: { kind: "conditions", load: getConditionByName },
					disease: { kind: "diseases", load: getDiseaseByName },
					skill: { kind: "skills", load: getSkillByName },
					sense: { kind: "senses", load: getSenseByName },
					variantrule: { kind: "variantrules", load: getVariantRuleByName },
				};
				const entry = config[rawType];
				if (!entry) return;
				const resolved = await entry.load(rawName);
				if (!resolved || typeof resolved !== "object") {
					warn(lang.t("Could not find item: {name}", { name: rawName }));
					return;
				}
				const record = resolved as Record<string, unknown>;
				const resolvedName =
					typeof record.name === "string" && record.name.trim() ? record.name : rawName;
				addAtCell(targetCell, entry.kind, resolvedName, record);
			} catch {
				warn(lang.t("Could not add item to panel."));
			}
			return;
		}

		const uriList = event.dataTransfer.getData("text/uri-list");
		const uriCandidate = uriList
			.split(/\r?\n/)
			.map((line) => line.trim())
			.find((line) => line.length > 0 && !line.startsWith("#"));
		const plainText = event.dataTransfer.getData("text/plain").trim();
		const normalizedUrl = normalizeWebEmbedUrl(uriCandidate || plainText);
		if (normalizedUrl) {
			if (
				!addAtCell(
					targetCell,
					"web",
					getWebEmbedDisplayName(normalizedUrl),
					{ url: normalizedUrl },
				)
			) {
				warn(lang.t("Could not add item to panel."));
			}
			return;
		}
		if (uriCandidate) {
			warn(lang.t("Enter a valid http:// or https:// URL."));
		}
	}
	const phases = (
		<Phases
			skip={skip}
			b={b}
			patch={patch}
			monsters={encounter.monsters}
			begin={view.beginPhase}
			canLinkTiles={b.custom && !single && b.tiles.length > 0}
			linkingPhaseId={phaseLinks.linkingPhaseId}
			highlightedPhaseIds={phaseLinks.highlightedPhaseIds}
			onStartPhaseLink={phaseLinks.startLinkDrag}
			onPhaseHoverChange={phaseLinks.setHoveredPhaseId}
			onPhaseFocusVisibleChange={phaseLinks.setFocusedPhaseId}
		/>
	);
	const { rules: creatureRules } = useCreatureCatalog();
	const initiative = !useEncounterRules().groupInitiative ? null : <InitiativeControl b={b} patch={patch} average={average} />;
	const tracker = (m: Monster) => <Trackers skip={skip} b={b} m={m} patch={patch} />;
	const list = () => participants(b, patch, tracker);
	function remove(t: Tile) {
		const nextTiles = b.tiles.filter((v) => v.id !== t.id);
		patch({
			tiles: nextTiles,
			phases: prunePhaseTileLinks(b.phases, nextTiles),
			hidden: t.kind === "live" ? [...b.hidden, t.name] : b.hidden,
		});
	}
	function content(t: Tile) {
		const zoomProps = {
			zoom:t.zoom,
			onZoom:(zoom:Tile["zoom"]) => change({...t,zoom}, 300),
		};
		if (panels && t.data && panels.matches(t.data)) return <panels.Tile {...zoomProps} name={t.name} data={t.data}/>;
		if (t.kind === "live")
			return detail("grid", gridMonsters.filter((m) => species(m) === t.name).slice(0, 1), 1);
		if (t.kind === "tracker") return <div className="EncounterBoard__embedded">{list()}</div>;
		if (t.kind === "bestiary")
			return <MonsterStatBlock monster={t.data as BestiaryMonster} layoutMode="grid"
				onFieldEdit={t.data ? ()=>editTile(t.id) : undefined}
				onTokenImageChange={(_,imageUrl)=>change({...t,data:{...creatureRules.setToken(t.data ?? {}, imageUrl),_panelToken:true}})}/>;
		if (t.kind === "spells")
			return t.data ? (
				<SpellCard spell={t.data as import("../../../../entities/spell/index.js").SpellData} />
			) : null;
		if (t.kind === "image")
			return <KeeperImage {...zoomProps} name={t.name} src={String(t.data?.url || "")}/>;
		if (t.kind === "web")
			return (
				<WebEmbedTile
					name={t.name}
					url={String(t.data?.url || "")}
					locked={b.locked}
					interactionDisabled={Boolean(preview || phaseLinks.linkingPhaseId)}
					onChange={({ name, url }) =>
						change({ ...t, name, data: { ...t.data, url } })
					}
				/>
			);
		if (t.kind === "npc" || t.kind === "characters")
			return (
				<CharacterCard
					character={t.data as CharacterData}
					campaignSlug={controller.renderContext!.campaign.slug}
					type={t.kind}
					viewMode="modal"
					showDeleteButton={false}
					showHeader={false}
					onChange={(_, next) => change({ ...t, data: next as Record<string, unknown> }, 300)}
				/>
			);
		if (t.kind === "locations")
			return (
				<LocationCard
					location={t.data as LocationData}
					campaignSlug={controller.renderContext!.campaign.slug}
					viewMode="modal"
					showDeleteButton={false}
					showHeader={false}
					onChange={(_, next) => change({ ...t, data: next as Record<string, unknown> }, 300)}
				/>
			);
		if (t.kind === "notes")
			return (
				<SimplifiedNotesProvider simplifiedNotesEnabled>
					<EncounterNote
						note={t.title ? { ...t, text: [t.title, t.text].filter(Boolean).join("\n\n") } : t}
						isLast
						campaignSlug={controller.renderContext!.campaign.slug}
						collapsible={false}
						onToggleCollapse={() => {}}
						onTitleChange={(_, title) => change({ ...t, title }, 300)}
						onTextChange={(_, text) => change({ ...t, title: undefined, text }, 300)}
						onImagesChange={(_, images) => change({ ...t, images })}
						onDelete={() => remove(t)}
					/>
				</SimplifiedNotesProvider>
			);
		return (
			<div className="EncounterBoard__note">
				<b className="EncounterBoard__ruleTitle">{t.name.split("|")[0]}</b>
				{renderSpellCardContent(
					t.data?.entries ?? t.data?.entry ?? t.data?.desc ?? t.data?.description ?? t.data,
					"",
					{},
				)}
			</div>
		);
	}
	const restoreButtons = () => gridMonsters
		.filter((m) => b.hidden.includes(species(m)))
		.map((m) => {
			const rawName = String(m.name ?? "");
			const displayName = rawName.replace(/\s+#\d+$/, "").trim() || rawName;
			return (
				<button key={m.instanceId} onClick={() => add("live", species(m))}>
					{lang.t("Restore")} · {displayName}
				</button>
			);
		});

	return (
		<BoardTerms>
			<div
				ref={boardRef}
				onPointerLeave={phaseLinks.clearHover}
				className={
					"EncounterBoard" +
					(b.custom ? " EncounterBoard__custom" : "") +
					(phaseLinks.linkingPhaseId ? " is_linking_phase" : "") +
					(phaseLinks.isDisconnecting ? " is_disconnecting_phase_link" : "")
				}
			>
				<GridSettings.Provider
					value={{
						rows: b.rows,
						resize,
						locked: b.locked,
						toggleLock: () => patch({ locked: !b.locked }),
						initiativeControl: initiative,
					}}
				>
					{header(
						b.cols,
						{
							updateViewMode: (mode) => {
								patch({ single: mode === "single" });
							},
							updateGridColumns: (n) => resize(n, b.rows),
						},
						single ? "single" : "grid",
						b.custom ? phases : turns,
					)}
				</GridSettings.Provider>

				{error}
				<div className="EncounterBoard__workspace">
					{single && <aside>{list()}</aside>}
					{single ? (
						detail("single", gridMonsters, 1)
					) : (
						<div
							className={
								"EncounterBoard__gridFrame" +
								(canAddColumn ? " has_addColumn" : "") +
								(canAddRow ? " has_addRow" : "") +
								(!isGridFull ? " is_edgeAddCompact" : "")
							}
						>
							<div
								className="EncounterBoard__grid"
								style={{
									gridTemplateColumns: "repeat(" + b.cols + ",minmax(0,1fr))",
									gridTemplateRows: "repeat(" + b.rows + ",minmax(0,1fr))",
								}}
							>
							{preview?.preview.map((t) => (
								<div
									key={"preview-" + t.id}
									aria-hidden="true"
									className={"EncounterBoard__preview" + (preview.valid ? "" : " is_invalid")}
									style={{
										gridColumn:
											Math.max(0, Math.min(b.cols - t.w, t.x)) + 1 + " / span " + t.w,
										gridRow: Math.max(0, Math.min(b.rows - t.h, t.y)) + 1 + " / span " + t.h,
									}}
								/>
							))}
							{Array.from({ length: b.cols * b.rows }, (_, i) => {
								const x = i % b.cols,
									y = Math.floor(i / b.cols);
								const tile = b.tiles.find((t) => t.x === x && t.y === y);
								if (
									!tile &&
									b.tiles.some((t) => x >= t.x && x < t.x + t.w && y >= t.y && y < t.y + t.h)
								)
									return null;
								const pos = {
									gridColumn: x + 1 + " / span " + (tile?.w || 1),
									gridRow: y + 1 + " / span " + (tile?.h || 1),
								};
								if (!tile) {
									const cellKey = `${x},${y}`;
									const isDropTarget = dragOverCell === cellKey;
									return (
										<button
											key={"empty" + i}
											style={pos}
											disabled={b.locked}
											className={
												"EncounterBoard__empty" + (isDropTarget ? " is_dropTarget" : "")
											}
											aria-label={lang.t("Add panel")}
											onClick={() => setCell({ x, y })}
											onDragOver={(event) => {
												if (b.locked) return;
												const types = event.dataTransfer.types;
												if (
													types.includes("application/x-prm-participant") ||
													types.includes("application/x-prm-rules-link") ||
													types.includes("application/x-prm-image") ||
													types.includes("text/uri-list") ||
													types.includes("text/plain")
												) {
													event.preventDefault();
													event.dataTransfer.dropEffect = "copy";
													if (dragOverCell !== cellKey) setDragOverCell(cellKey);
												}
											}}
											onDragLeave={() => {
												if (dragOverCell === cellKey) setDragOverCell(null);
											}}
											onDrop={(event) => void handleCellDrop(event, { x, y })}
										>
											<Tooltip content={lang.t("Add panel")} delay={500}>+</Tooltip>
										</button>
									);
								}
								const t = tile;
								const isPhaseActiveLinked = phaseLinks.activeLinkedTileIds.has(t.id);
								const isPhaseHoverLinked = phaseLinks.hoverLinkedTileIds.has(t.id);
								const isLinkTarget = phaseLinks.linkTargetTileId === t.id;
								const isCustomPhaseLinked =
									b.custom &&
									b.phases.some(
										(p) =>
											!SYSTEM_PHASE_IDS.has(p.id) &&
											Array.isArray(p.tileIds) &&
											p.tileIds.includes(t.id),
									);
								const isPhaseInactiveLinked =
									isCustomPhaseLinked &&
									!isPhaseActiveLinked &&
									!isPhaseHoverLinked &&
									editingTileId !== t.id;
								const isTileTurnDone = (() => {
									if (!b.custom || t.kind !== "live") return false;
									if (isPhaseActiveLinked || isPhaseHoverLinked || editingTileId === t.id) {
										return false;
									}
									const tileParticipants = encounter.monsters.filter(
										(m) =>
											species(m) === t.name &&
											(m.participantType === "character" || Number(m.currentHp ?? 1) > 0),
									);
									if (tileParticipants.length === 0) return false;
									const activeTileParticipants = tileParticipants.filter((m) =>
										isParticipantInPhase(m, b.dc, b.active),
									);
									if (activeTileParticipants.length === 0) return true;
									const actedSet = new Set(b.acted ?? []);
									return activeTileParticipants.every((m) =>
										actedSet.has(String(m.instanceId ?? m.id ?? "")),
									);
								})();
								return (
									<section
										key={t.id}
										data-tile-id={t.id}
										className={
											"EncounterBoard__tile" +
											(t.y === 0 && t.x + t.w === b.cols ? " EncounterBoard__corner" : "") +
											(isPhaseActiveLinked ? " is_phaseActiveLinked" : "") +
											(isPhaseHoverLinked ? " is_phaseHoverLinked" : "") +
											(isPhaseInactiveLinked ? " is_phaseInactiveLinked" : "") +
											(isLinkTarget ? " is_linkTarget" : "") +
											(isTileTurnDone ? " is_turnDone" : "")
										}
										style={pos}
										onPointerEnter={() => phaseLinks.setHoveredTileId(t.id)}
										onPointerLeave={() => phaseLinks.setHoveredTileId(null)}
									>
										<div
											className="EncounterBoard__line EncounterBoard__handle"
											hidden={b.locked}
										>
											{!b.locked && (
												<>
													<button
														aria-label={lang.t("Move panel")}
														className="EncounterBoard__move"
														onPointerDown={(event) => drag(event, t, false)}
													>
														<Tooltip content={lang.t("Move panel")} delay={500}>
															{"\u2725"}
														</Tooltip>
													</button>
													<button
														aria-label={lang.t("Resize panel")}
														className="EncounterBoard__resize"
														onPointerDown={(event) => drag(event, t, true)}
													>
														<Tooltip content={lang.t("Resize panel")} delay={500}>
															{"\u2922"}
														</Tooltip>
													</button>
													<button
														className="EncounterBoard__close"
														aria-label={lang.t("Close panel")}
														onClick={() => remove(t)}
													>
														<Tooltip content={lang.t("Close panel")} delay={500}>
															×
														</Tooltip>
													</button>
												</>
											)}
										</div>
										<PanelScroll>{content(t)}</PanelScroll>
									</section>
								);
							})}
							</div>
							{canAddColumn && (
								<button
									type="button"
									className="EncounterBoard__edgeAdd EncounterBoard__edgeAdd_column"
									aria-label={lang.t("Add column")}
									onClick={() => resize(b.cols + 1, b.rows)}
								>
									<Tooltip content={lang.t("Add column")} delay={500}>
										<Icon name="plus" size={14} />
									</Tooltip>
								</button>
							)}
							{canAddRow && (
								<button
									type="button"
									className="EncounterBoard__edgeAdd EncounterBoard__edgeAdd_row"
									aria-label={lang.t("Add row")}
									onClick={() => resize(b.cols, b.rows + 1)}
								>
									<Tooltip content={lang.t("Add row")} delay={500}>
										<Icon name="plus" size={14} />
									</Tooltip>
								</button>
							)}
						</div>
					)}
				</div>
				{b.custom && !single && (
					<PhaseTileLinksOverlay
						geometry={phaseLinks.geometry}
						onSocketPointerDown={phaseLinks.startSocketInteraction}
						onSocketKeyboardUnlink={phaseLinks.unlinkByKeyboard}
						onSocketHoverChange={phaseLinks.setHoveredSocket}
						onSocketFocusChange={phaseLinks.setFocusedSocket}
					/>
				)}
			</div>
			{notice && (
				<div role="status" className="EncounterBoard__notice">
					{notice}
				</div>
			)}
			{editingTile && <EncounterMonsterEditorModal
				editingMonster={editingTile.data as BestiaryMonster}
				title={lang.t("Edit encounter creature")}
				saveNotice={lang.getLanguage()==="uk" ? "Зміни стосуються лише цієї панелі." : "Changes apply only to this panel."}
				onCancel={()=>editTile(undefined)}
				onSave={monster=>{
					change({...editingTile,name:String(monster.name),data:{...monster}});
					editTile(undefined);
				}}
			/>}
			{gallery && (
				<ImageGallery
					isOpen
					onClose={()=>setGallery(false)}
					onSelect={(img) => {
						if (img) add("image", img.displayName || img.name, { url: img.url });
					}}
				/>
			)}
			{cell && !gallery && (
				<Modal
					type="custom"
					title={
						notePicker
							? lang.t("Notes")
							: webPicker
								? lang.t("Web page")
								: lang.t("Add panel")
					}
					className={
						category ? undefined : "EncounterBoard__editorModal EncounterBoard__panelModal KeeperPanelModal"
					}
					showFooter={false}
					onConfirm={() => {}}
					onCancel={close}
				>
					{webPicker ? (
						<div className="EncounterBoard__form">
							<button onClick={() => setWebPicker(null)}>← {lang.t("Back")}</button>
							<form
								className="EncounterBoard__editor"
								noValidate
								onSubmit={(e) => {
									e.preventDefault();
									const normalized = normalizeWebEmbedUrl(webPicker.url);
									if (!normalized) {
										setWebPicker({
											...webPicker,
											error: lang.t("Enter a valid http:// or https:// URL."),
										});
										return;
									}
									add(
										"web",
										webPicker.title.trim() || getWebEmbedDisplayName(normalized),
										{ url: normalized },
									);
								}}
							>
								<label>
									{lang.t("Page URL")}
									<Input
										autoFocus
										required
										inputMode="url"
										placeholder="https://example.com/"
										value={webPicker.url}
										onChange={(e) =>
											setWebPicker({
												...webPicker,
												url: e.target.value,
												error: "",
											})
										}
									/>
								</label>
								<label>
									{lang.t("Panel title (optional)")}
									<Input
										placeholder={lang.t("Web page")}
										value={webPicker.title}
										onChange={(e) =>
											setWebPicker({
												...webPicker,
												title: e.target.value,
											})
										}
									/>
								</label>
								{webPicker.error && (
									<div role="alert" className="EncounterBoard__webError">
										{webPicker.error}
									</div>
								)}
								<small>
									{lang.t(
										"Some websites forbid embedding in an iframe via security headers. If a site refuses to connect, you can open it in a new tab from the panel bar.",
									)}
								</small>
								<div className="EncounterBoard__editorActions">
									<Button variant="ghost" type="button" onClick={() => setWebPicker(null)}>
										{lang.t("Cancel")}
									</Button>
									<Button
										variant="primary"
										type="submit"
										onClick={(e) => e.currentTarget.form?.requestSubmit()}
									>
										{lang.t("Add panel")}
									</Button>
								</div>
							</form>
						</div>
					) : notePicker ? (
						<div className="EncounterBoard__form EncounterBoard__notePicker">
							<button onClick={()=>setNotePicker(null)}>← {lang.t("Back")}</button>
							<button
								className="EncounterBoard__active EncounterBoard__pickerItem"
								onClick={() => add("notes", lang.t("Notes"))}
							>
								<span>{lang.t("New note")}</span>
								<small>{lang.t("Only in this encounter")}</small>
							</button>
							{(notePicker.loading || notePicker.sessionNotes.length > 0) && (
								<div className="EncounterBoard__pickerSection">
									<div className="EncounterBoard__pickerHeading">
										{lang.t("Session notes")}
									</div>
									{notePicker.loading ? (
										<div className="EncounterBoard__pickerEmpty">{lang.t("Loading...")}</div>
									) : (
										<div className="EncounterBoard__pickerList">
											{notePicker.sessionNotes.map((item) => (
												<button
													key={item.id}
													className="EncounterBoard__pickerItem"
													onClick={() => addExistingNote(item)}
												>
													<span>{item.label}</span>
													{item.scopeLabel && <small>{item.scopeLabel}</small>}
												</button>
											))}
										</div>
									)}
								</div>
							)}
							{notePicker.campaignNotes.length > 0 && (
								<div className="EncounterBoard__pickerSection">
									<div className="EncounterBoard__pickerHeading">
										{lang.t("Campaign notes")}
									</div>
									<div className="EncounterBoard__pickerList">
										{notePicker.campaignNotes.map((item) => (
											<button
												key={item.id}
												className="EncounterBoard__pickerItem"
												onClick={() => addExistingNote(item)}
											>
												<span>{item.label}</span>
											</button>
										))}
									</div>
								</div>
							)}
							{!notePicker.loading &&
								!notePicker.sessionNotes.length &&
								!notePicker.campaignNotes.length && (
									<div className="EncounterBoard__pickerEmpty">
										{lang.t("No notes in campaign or session yet")}
									</div>
								)}
						</div>
					) : entityPicker ? (
						<div className="EncounterBoard__form">
							<button onClick={()=>setEntityPicker(undefined)}>← {lang.t("Back")}</button>
							{!entityPicker.items.length &&
								lang.t(
									entityPicker.kind === "locations"
										? "No locations yet"
										: entityPicker.kind === "characters"
											? "No characters yet"
											: "No NPCs in this campaign.",
								)}
							{entityPicker.items.map((entity, i) => {
								const name =
									entity.name ||
									[entity.firstName, entity.lastName].filter(Boolean).join(" ") ||
									entity.slug ||
									entityPicker.kind;
								return (
									<button key={i} onClick={() => add(entityPicker.kind, name, entity)}>
										{name}
									</button>
								);
							})}
						</div>
					) : category ? (() => {
						const backButton = (
							<div className="EncounterBoard__line"><button onClick={() => setCategory("")}>← {lang.t("Back")}</button></div>
						);
						return panels ? <panels.Picker tab={panels.categories[category]} add={add} tabsPrefix={backButton} /> : <EncounterRulesReferenceContent
							forceTab
							initialTab={tabs?.[category]}
							onSelectReference={(s) => add(s.tabId, s.name, s.item)}
							selectionActionLabel={lang.t("Add panel")}
							tabsPrefix={backButton}
						/>;
					})() : (
						<div className="EncounterBoard__form">
							<PanelSearch slug={controller.renderContext!.campaign.slug} add={add} />
							<div className="EncounterBoard__groupTitle">{lang.t("Encounter")}</div>
							<div className="EncounterBoard__line">
								<button
									className="EncounterBoard__active"
									onClick={() => add("tracker", "Initiative Tracker")}
								>
									{lang.t("Initiative Tracker")}
								</button>
								<button
									onClick={() => setWebPicker({ url: "", title: "", error: "" })}
								>
									{lang.t("Web page")}
								</button>
							</div>
							<div className="EncounterBoard__groupTitle">{lang.t("Campaign")}</div>
							<div className="EncounterBoard__line">
								<button onClick={() => setGallery(true)}>{lang.t("Gallery")}</button>
								<button
									disabled={!controller.renderContext!.campaign.slug}
									onClick={() => openEntityPicker("npc")}
								>
									{lang.t("NPC")}
								</button>
								<button
									disabled={!controller.renderContext!.campaign.slug}
									onClick={() => openEntityPicker("characters")}
								>
									{lang.t("Characters")}
								</button>
								<button
									disabled={!controller.renderContext!.campaign.slug}
									onClick={() => openEntityPicker("locations")}
								>
									{lang.t("Locations")}
								</button>
								<button onClick={openNotePicker}>{lang.t("Notes")}</button>
							</div>
							{categories && <>
								<div className="EncounterBoard__groupTitle">{lang.t("Rules")}</div>
								<div className="KeeperPickerGrid">
									{Object.keys(categories).map(name => (
										<button key={name} onClick={() => setCategory(name)}>{lang.t(name)}</button>
									))}
								</div>
							</>}
							{restoreButtons()}
						</div>
					)}
				</Modal>
			)}
		</BoardTerms>
	);
}
