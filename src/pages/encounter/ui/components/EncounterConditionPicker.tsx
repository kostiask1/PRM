import { coc } from "../../../../shared/lib/gameSystem.ts";
import { ConditionPicker } from "../../../../widgets/rules-reference-modal/ui/CocConditions.tsx";
import { conditionEntry } from "../../../../widgets/rules-reference-modal/model/cocConditions.ts";
import { lang } from "../../../../shared/lib/index.js";
import { Modal } from "../../../../shared/ui/index.js";
import type { ReferenceSelection, ReferenceTabId } from "../../../../widgets/rules-reference-modal/index.js";
import { EncounterRulesReferenceContent } from "./EncounterBestiary.tsx";

const ENCOUNTER_CONDITION_PICKER_TABS: ReferenceTabId[] = ["conditions", "diseases"];

export default function EncounterConditionPicker({ onClose, onSelect }: {
	onClose: () => void;
	onSelect: (selection: ReferenceSelection) => void;
}) {
	if (coc) return <ConditionPicker close={onClose} select={entry=>onSelect({
		tabId:"conditions",item:{name:entry.name},name:conditionEntry(entry),tag:"condition",
	})}/>;
	return (
		<Modal title={lang.t("Rules Reference")} type="custom" showFooter={false} onConfirm={() => {}} onCancel={onClose}>
			<EncounterRulesReferenceContent
				initialTab="conditions"
				forceTab
				visibleTabs={ENCOUNTER_CONDITION_PICKER_TABS}
				selectableTabs={ENCOUNTER_CONDITION_PICKER_TABS}
				selectionActionLabel={lang.t("Add condition")}
				onSelectReference={onSelect}
			/>
		</Modal>
	);
}
