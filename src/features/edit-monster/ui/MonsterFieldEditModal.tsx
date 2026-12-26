import CocFields, { initCocDraft } from "./CocFields.tsx";
import { creatureStats } from "../../../entities/bestiary/cocStats.ts";
import { coc } from "../../../shared/lib/gameSystem.ts";
import {
	type ChangeEvent,
	type ComponentType,
	type KeyboardEvent,
	type ReactNode,
	useEffect,
	useId,
	useRef,
	useState,
} from "react";

import type {
	MonsterData,
	MonsterEntry,
} from "../../../entities/bestiary/index.js";
import {
	formatModifier,
	getAbilityModifier,
} from "../../../entities/reference/index.js";
import { lang } from "../../../shared/lib/index.js";
import {
	Button,
	Modal,
	Select,
	TextInput,
} from "../../../shared/ui/index.js";
import {
	ALIGNMENT_OPTIONS,
	CREATURE_ABILITY_KEYS,
	SIZE_OPTIONS,
	actionFromText,
	addMonsterAction,
	applyParserActionText,
	canInsertParserActionText,
	cloneMonster,
	getCreatureEditableFieldInput,
	getCreatureSelectValue,
	getRuleInsertValue,
	hasStructuredCreatureFieldValue,
	insertParserActionText,
	isRulesReferenceShortcut,
	parseMonsterJson,
	prepareMonsterDraftForSave,
	removeMonsterAction,
	updateCreatureBasicField,
	updateMonsterAction,
	type CreatureActionSection,
	type CreatureAbilityKey,
	type CreatureEditableFieldKey,
	type MonsterEditMode,
	type NamedMonsterData,
	type RuleInsertTarget,
} from "../model.ts";
import type { ParserActionContext } from "../model/parserActions.ts";
import MonsterActionSections from "./MonsterActionSections.tsx";
import MonsterExactDataSection from "./MonsterExactDataSection.tsx";
import MonsterFieldSections from "./MonsterFieldSections.tsx";
import MonsterJsonValueInput from "./MonsterJsonValueInput.tsx";
import MonsterLegendaryGroupEditor from "./MonsterLegendaryGroupEditor.tsx";
import MonsterModifierSections from "./MonsterModifierSections.tsx";
import MonsterParserActionDialog, {
	type MonsterParserReferenceContentProps,
} from "./MonsterParserActionDialog.tsx";
import MonsterSpellcastingSections, {
	type MonsterNestedParserRequest,
} from "./MonsterSpellcastingSections.tsx";
import MonsterTextParsingHelp from "./MonsterTextParsingHelp.tsx";
import "../../../assets/components/MonsterFieldEditModal.css";

export interface MonsterFieldEditModalProps {
	editingMonster?: MonsterData | null;
	title?: ReactNode;
	saveNotice?: ReactNode;
	onCancel: () => void;
	onSave?: (monster: NamedMonsterData) => void | Promise<void>;
	RulesReferenceContent?: ComponentType<MonsterParserReferenceContentProps> | null;
}

interface InputFieldOptions {
	type?: "text" | "number";
	disabled?: boolean;
	supportsParsing?: boolean;
}

interface SelectFieldOption {
	value: string;
	label: string;
}

type RuleInsertTargetInput =
	| { type: "field"; key: CreatureEditableFieldKey }
	| {
			type: "action";
			section: CreatureActionSection;
			index: number;
			part: "name" | "text";
	  };

interface PendingParserFocus {
	targetId: string;
	selectionStart: number;
	selectionEnd: number;
}

type ActiveRuleInsertTarget =
	| RuleInsertTarget
	| (MonsterNestedParserRequest & { type: "nested" });

function getParserTargetId(target: ActiveRuleInsertTarget): string {
	if (target.type === "nested") return target.targetId;
	return target.type === "field"
		? `field-${target.key}`
		: `action-${target.section}-${target.index}-${target.part}`;
}

function getErrorMessage(error: unknown, fallback: string): string {
	return error instanceof Error && error.message ? error.message : fallback;
}

export default function MonsterFieldEditModal({
	editingMonster,
	title = lang.t("Edit creature"),
	saveNotice,
	onCancel,
	onSave,
	RulesReferenceContent = null,
}: MonsterFieldEditModalProps) {
	const [draft, setDraft] = useState<MonsterData | null>(null);
	const [jsonText, setJsonText] = useState("");
	const [editMode, setEditMode] = useState<MonsterEditMode>("fields");
	const [error, setError] = useState("");
	const [isHelpOpen, setIsHelpOpen] = useState(false);
	const [ruleInsertTarget, setRuleInsertTarget] =
		useState<ActiveRuleInsertTarget | null>(null);
	const pendingParserFocusRef = useRef<PendingParserFocus | null>(null);
	const parsingHelpId = useId();

	useEffect(() => {
		const copy = editingMonster ? cloneMonster(editingMonster) : null;
		const nextDraft = coc && copy ? initCocDraft(copy) : copy;
		setDraft(nextDraft);
		setJsonText(nextDraft ? JSON.stringify(nextDraft, null, 2) : "");
		setEditMode("fields");
		setError("");
		setIsHelpOpen(false);
		setRuleInsertTarget(null);
		pendingParserFocusRef.current = null;
	}, [editingMonster]);

	useEffect(() => {
		if (ruleInsertTarget || !pendingParserFocusRef.current) return;
		if (typeof document === "undefined") return;
		const pending = pendingParserFocusRef.current;
		pendingParserFocusRef.current = null;
		const frame = requestAnimationFrame(() => {
			const element = document.querySelector<
				HTMLInputElement | HTMLTextAreaElement
			>(`[data-parser-target="${pending.targetId}"]`);
			if (!element) return;
			element.focus();
			element.setSelectionRange(pending.selectionStart, pending.selectionEnd);
		});
		return () => cancelAnimationFrame(frame);
	}, [ruleInsertTarget]);

	if (!editingMonster || !draft) return null;

	const updateDraft = (
		updater: MonsterData | ((current: MonsterData) => MonsterData),
	) => {
		setDraft((current) => {
			const next =
				typeof updater === "function"
					? updater(current || {})
					: updater;
			setJsonText(JSON.stringify(next || {}, null, 2));
			return next;
		});
	};

	const switchEditMode = (nextMode: MonsterEditMode) => {
		if (nextMode === editMode) return;
		if (nextMode === "fields") {
			const parsed = parseMonsterJson(jsonText);
			if (!parsed.ok) {
				setError(
					parsed.reason === "not-object"
						? lang.t("Monster data must be a JSON object.")
						: parsed.message || lang.t("Invalid JSON."),
				);
				return;
			}
			setDraft(parsed.monster);
			setError("");
			setEditMode("fields");
			return;
		}
		setJsonText(JSON.stringify(draft || {}, null, 2));
		setError("");
		setEditMode("json");
	};

	const updateAction = (
		section: CreatureActionSection,
		index: number,
		updater: (action: MonsterEntry) => MonsterEntry,
	) => {
		updateDraft((current) =>
			updateMonsterAction(current, section, index, updater),
		);
	};
	const addAction = (section: CreatureActionSection) => {
		updateDraft((current) => addMonsterAction(current, section));
	};
	const removeAction = (section: CreatureActionSection, index: number) => {
		updateDraft((current) => removeMonsterAction(current, section, index));
	};
	const updateActionName = (
		event: ChangeEvent<HTMLInputElement>,
		section: CreatureActionSection,
		index: number,
	) => {
		updateAction(section, index, (currentAction) => ({
			...currentAction,
			name: event.target.value,
		}));
	};
	const updateActionText = (
		event: ChangeEvent<HTMLTextAreaElement>,
		section: CreatureActionSection,
		index: number,
	) => {
		updateAction(section, index, (currentAction) =>
			actionFromText(currentAction, event.target.value),
		);
	};

	const openRuleInsertPicker = (
		event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>,
		target: RuleInsertTargetInput,
	) => {
		if (!isRulesReferenceShortcut(event)) return;
		event.preventDefault();
		event.stopPropagation();
		const node = event.currentTarget;
		const nextTarget: RuleInsertTarget = {
			...target,
			selectionStart: node.selectionStart ?? node.value.length,
			selectionEnd:
				node.selectionEnd ?? node.selectionStart ?? node.value.length,
		};
		if (!canInsertParserActionText(draft, nextTarget)) {
			setError(
				lang.t(
					"Place the cursor inside a plain text entry to use parser actions. Structured entries remain unchanged.",
				),
			);
			return;
		}
		setError("");
		setRuleInsertTarget(nextTarget);
	};
	const openActionTextParser = (
		event: KeyboardEvent<HTMLTextAreaElement>,
		section: CreatureActionSection,
		index: number,
	) => {
		openRuleInsertPicker(event, {
			type: "action",
			section,
			index,
			part: "text",
		});
	};
	const openActionNameParser = (
		event: KeyboardEvent<HTMLInputElement>,
		section: CreatureActionSection,
		index: number,
	) => {
		openRuleInsertPicker(event, {
			type: "action",
			section,
			index,
			part: "name",
		});
	};
	const openNestedParser = (request: MonsterNestedParserRequest) => {
		setError("");
		setRuleInsertTarget({ ...request, type: "nested" });
	};

	const applyParserInsert = (text: string) => {
		if (!ruleInsertTarget || !text) {
			setRuleInsertTarget(null);
			return;
		}
		const caretPosition = ruleInsertTarget.selectionStart + text.length;
		pendingParserFocusRef.current = {
			targetId: getParserTargetId(ruleInsertTarget),
			selectionStart: caretPosition,
			selectionEnd: caretPosition,
		};
		if (ruleInsertTarget.type === "nested") {
			ruleInsertTarget.onChange(
				insertParserActionText(ruleInsertTarget.value, ruleInsertTarget, text),
			);
		} else {
			updateDraft((current) =>
				applyParserActionText(current, ruleInsertTarget, text),
			);
		}
		setRuleInsertTarget(null);
	};
	const closeParserActions = () => {
		if (ruleInsertTarget) {
			pendingParserFocusRef.current = {
				targetId: getParserTargetId(ruleInsertTarget),
				selectionStart: ruleInsertTarget.selectionStart,
				selectionEnd: ruleInsertTarget.selectionEnd,
			};
		}
		setRuleInsertTarget(null);
	};

	const saveDraft = () => {
		setError("");
		const result = prepareMonsterDraftForSave({
			draft,
			jsonText,
			editMode,
			source: editingMonster.source,
		});
		if (!result.ok) {
			if (result.reason === "not-object") {
				setError(lang.t("Monster data must be a JSON object."));
			} else if (result.reason === "missing-name") {
				setError(lang.t("Name is required to create an entry."));
			} else {
				setError(result.message || lang.t("Invalid JSON."));
			}
			return;
		}
		if (coc && editMode === "fields") {
			const stats = creatureStats(result.monster.coc7);
			if (stats && (stats.actions.some(a=>!a.name.trim()) || Object.keys(stats.skills ?? {}).some(k=>!k.trim()))) {
				setError(lang.getLanguage()==="uk" ? "Вкажи назви дій і навичок." : "Enter a name for each action and skill.");
				return;
			}
		}
		try {
			const savedMonster = cloneMonster(result.monster);
			if (savedMonster) onSave?.(savedMonster);
		} catch (saveError) {
			setError(getErrorMessage(saveError, lang.t("Unknown error")));
		}
	};

	const toggleParsingHelp = () => {
		setIsHelpOpen((current) => !current);
	};

	const renderInputField = (
		key: CreatureEditableFieldKey,
		label: string,
		options: InputFieldOptions = {},
	) => (
		<label
			key={key}
			className={`MonsterFieldEditModal__field${options.disabled ? " is_disabled" : ""}`}
		>
			<span className="MonsterFieldEditModal__field_label">
				{lang.t(label)}
			</span>
			<TextInput
				type={options.type || "text"}
				disabled={options.disabled}
				value={getCreatureEditableFieldInput(draft, key)}
				onChange={(event) =>
					updateDraft((current) =>
						updateCreatureBasicField(current, key, event.target.value),
					)
				}
				{...(options.supportsParsing
					? {
							onKeyDown: (event: KeyboardEvent<HTMLInputElement>) =>
								openRuleInsertPicker(event, { type: "field", key }),
							title: lang.t("Ctrl+K — Insert parsed content"),
							"data-parser-target": `field-${key}`,
						}
					: {})}
			/>
		</label>
	);

	const renderStructuredValueField = (key: string, label: string) => (
		<div key={key} className="MonsterFieldEditModal__field">
			<span className="MonsterFieldEditModal__field_label">{lang.t(label)}</span>
			<MonsterJsonValueInput
				ariaLabel={lang.t("Exact JSON value for {field}", { field: key })}
				value={draft[key]}
				onChange={(value) =>
					updateDraft((current) => ({ ...current, [key]: value }))
				}
			/>
			<span className="MonsterFieldEditModal__field_hint">
				{lang.t(
					"This value has a nested structure, so it is edited as JSON to preserve every condition and note.",
				)}
			</span>
		</div>
	);

	const renderSelectField = (
		key: "size" | "alignment",
		label: string,
		options: readonly SelectFieldOption[],
	) => {
		if (hasStructuredCreatureFieldValue(draft, key)) {
			return renderStructuredValueField(key, label);
		}
		const currentValue = getCreatureSelectValue(draft, key);
		const fullOptions = options.some((option) => option.value === currentValue)
			? options
			: [
					...options,
					{
						value: currentValue,
						label: currentValue || lang.t("Custom"),
					},
				];

		return (
			<label key={key} className="MonsterFieldEditModal__field">
				<span className="MonsterFieldEditModal__field_label">
					{lang.t(label)}
				</span>
				<Select
					value={currentValue}
					onChange={(event) =>
						updateDraft((current) =>
							updateCreatureBasicField(current, key, event.target.value),
						)
					}
				>
					{fullOptions.map((option) => (
						<option key={option.value} value={option.value}>
							{lang.t(option.label)}
						</option>
					))}
				</Select>
			</label>
		);
	};

	const renderTextField = (
		key: CreatureEditableFieldKey,
		label: string,
		rows = 3,
		supportsParsing = false,
	) => (
		<label key={key} className="MonsterFieldEditModal__field">
			<span className="MonsterFieldEditModal__field_label">
				{lang.t(label)}
			</span>
			<textarea
				className="Input Input__textarea MonsterFieldEditModal__textarea"
				rows={rows}
				value={getCreatureEditableFieldInput(draft, key)}
				onChange={(event) =>
					updateDraft((current) =>
						updateCreatureBasicField(current, key, event.target.value),
					)
				}
				{...(supportsParsing
					? {
							onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) =>
								openRuleInsertPicker(event, { type: "field", key }),
							title: lang.t("Ctrl+K — Insert parsed content"),
							"data-parser-target": `field-${key}`,
						}
					: {})}
			/>
		</label>
	);

	const renderStructuredAwareTextField = (
		key: CreatureEditableFieldKey,
		label: string,
		rows = 3,
		supportsParsing = false,
	) =>
		hasStructuredCreatureFieldValue(draft, key)
			? renderStructuredValueField(key, label)
			: renderTextField(key, label, rows, supportsParsing);

	const renderAbilityField = (ability: CreatureAbilityKey) => {
		const value = getCreatureEditableFieldInput(draft, ability);
		const parsedScore = Number.parseInt(value, 10);
		const modifier =
			value.trim() && !Number.isNaN(parsedScore)
				? formatModifier(getAbilityModifier(parsedScore))
				: "—";

		return (
			<label
				key={ability}
				className="MonsterFieldEditModal__ability_field"
			>
				<span className="MonsterFieldEditModal__ability_label">
					{ability.toUpperCase()}
				</span>
				<span className="MonsterFieldEditModal__ability_modifier">
					{modifier}
				</span>
				<TextInput
					type="number"
					className="MonsterFieldEditModal__ability_input"
					aria-label={ability.toUpperCase()}
					value={value}
					onChange={(event) =>
						updateDraft((current) =>
							updateCreatureBasicField(
								current,
								ability,
								event.target.value,
							),
						)
					}
				/>
			</label>
		);
	};

	const ruleInsertValue = ruleInsertTarget
		? ruleInsertTarget.type === "nested"
			? ruleInsertTarget.value
			: getRuleInsertValue(draft, ruleInsertTarget)
		: "";
	const selectedText = ruleInsertTarget
		? ruleInsertValue.slice(
				ruleInsertTarget.selectionStart,
				ruleInsertTarget.selectionEnd,
			)
		: "";
	const parserActionContext: ParserActionContext =
		ruleInsertTarget?.type === "nested"
			? ruleInsertTarget.context
			: ruleInsertTarget?.type === "action"
			? ruleInsertTarget.part === "name"
				? "action-name"
				: "rich-text"
			: ruleInsertTarget?.key === "ac"
				? "armor-class"
				: ruleInsertTarget?.key === "senses"
					? "senses"
					: "rich-text";

	return (
		<Modal
			title={ruleInsertTarget ? lang.t("Insert parsed content") : title}
			headerActions={
				ruleInsertTarget || (coc && draft.coc7) ? null : (
					<Button
						variant="ghost"
						size={Button.SIZES.SMALL}
						icon="help"
						className={`MonsterFieldEditModal__help_button${isHelpOpen ? " is_active" : ""}`}
						title={lang.t(
							isHelpOpen ? "Hide text parsing help" : "Show text parsing help",
						)}
						aria-label={lang.t(
							isHelpOpen ? "Hide text parsing help" : "Show text parsing help",
						)}
						aria-controls={parsingHelpId}
						aria-expanded={isHelpOpen}
						onClick={toggleParsingHelp}
					/>
				)
			}
			onConfirm={() => {}}
			onCancel={ruleInsertTarget ? closeParserActions : onCancel}
			showFooter={false}
			className="MonsterFieldEditModal__modal"
			overlayClassName="MonsterFieldEditModal__overlay"
		>
				<div className="MonsterFieldEditModal">
					{ruleInsertTarget ? (
						<MonsterParserActionDialog
							context={parserActionContext}
							selectedText={selectedText}
							onCancel={closeParserActions}
							onInsert={applyParserInsert}
							RulesReferenceContent={RulesReferenceContent}
						/>
					) : isHelpOpen ? (
						<>
							<MonsterTextParsingHelp id={parsingHelpId} />
							<div className="MonsterFieldEditModal__footer">
								<Button variant="primary" onClick={() => setIsHelpOpen(false)}>
									{lang.t("Back to creature editing")}
								</Button>
							</div>
						</>
					) : (
						<>
							{error && (
								<div className="MonsterFieldEditModal__error">{error}</div>
							)}
							{saveNotice && <p className="muted">{saveNotice}</p>}
							<div className="MonsterFieldEditModal__mode_switch">
								<Button
									variant={editMode === "fields" ? "primary" : "ghost"}
									size={Button.SIZES.SMALL}
									onClick={() => switchEditMode("fields")}
								>
									{lang.t("Fields")}
								</Button>
								<Button
									variant={editMode === "json" ? "primary" : "ghost"}
									size={Button.SIZES.SMALL}
									onClick={() => switchEditMode("json")}
								>
									JSON
								</Button>
							</div>
							{editMode === "fields" && coc && draft.coc7 ? <CocFields draft={draft} update={updateDraft}/> : editMode === "fields" ? (
								<MonsterFieldSections
									nameField={renderInputField("name", "Name")}
									metaFields={
										<>
											{renderSelectField("size", "Size", SIZE_OPTIONS)}
											{renderInputField("type", "Type")}
											{renderSelectField(
												"alignment",
												"Alignment",
												ALIGNMENT_OPTIONS,
											)}
										</>
									}
									sourceField={renderInputField("source", "Source", {
										disabled: true,
									})}
									statFields={
										<>
											{renderInputField("hpAverage", "Average HP", {
												type: "number",
											})}
											{renderInputField("hpFormula", "HP Formula")}
											{renderInputField("hpSpecial", "Special HP", {
												supportsParsing: true,
											})}
											{renderInputField("ac", "Armor Class", {
												supportsParsing: true,
											})}
											{renderTextField("speed", "Speed", 2)}
										</>
									}
									defenseFields={
										<>
											{renderStructuredAwareTextField(
												"vulnerable",
												"Damage Vulnerabilities",
												2,
											)}
											{renderStructuredAwareTextField(
												"resist",
												"Damage Resistances",
												2,
											)}
											{renderStructuredAwareTextField(
												"immune",
												"Damage Immunities",
												2,
											)}
											{renderStructuredAwareTextField(
												"conditionImmune",
												"Condition Immunities",
												2,
											)}
										</>
									}
									descriptionFields={
										<>
										{renderStructuredAwareTextField("senses", "Senses", 2, true)}
										{renderStructuredAwareTextField("languages", "Languages", 2)}
											{renderInputField("cr", "Challenge Rating")}
										</>
									}
								loreField={renderStructuredAwareTextField("desc", "Description", 4, true)}
									modifierFields={
										<MonsterModifierSections
											draft={draft}
											onChange={updateDraft}
										/>
									}
									referenceFields={
										<MonsterLegendaryGroupEditor
											draft={draft}
											onChange={updateDraft}
										/>
									}
									abilityFields={CREATURE_ABILITY_KEYS.map(
										renderAbilityField,
									)}
									exactDataSection={
										<MonsterExactDataSection
											draft={draft}
											onChange={updateDraft}
										/>
									}
									spellcastingSections={
										<MonsterSpellcastingSections
											draft={draft}
											onChange={updateDraft}
											onOpenParser={openNestedParser}
										/>
									}
									actionSections={
										<MonsterActionSections
											draft={draft}
											onAddAction={addAction}
											onActionNameChange={updateActionName}
											onActionNameKeyDown={openActionNameParser}
											onActionTextChange={updateActionText}
											onActionTextKeyDown={openActionTextParser}
											onRemoveAction={removeAction}
										/>
									}
								/>
							) : (
								<textarea
									className="Input Input__textarea MonsterFieldEditModal__json"
									value={jsonText}
									onChange={(event) => {
										const text = event.target.value;
										setJsonText(text);
										const parsed = parseMonsterJson(text);
										if (parsed.ok) {
											setDraft(parsed.monster);
											setError("");
										} else if (parsed.reason === "invalid-json") {
											setError(lang.t("Invalid JSON."));
										}
									}}
								/>
							)}
							<div className="MonsterFieldEditModal__footer">
								<Button variant="ghost" onClick={onCancel}>
									{lang.t("Cancel")}
								</Button>
								<Button variant="primary" onClick={saveDraft}>
									{lang.t("Save")}
								</Button>
							</div>
						</>
					)}
				</div>
		</Modal>
	);
}
