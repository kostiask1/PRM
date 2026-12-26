import { coc } from "../../../shared/lib/gameSystem.ts";
import { lang } from "../../../shared/lib/index.js";
import BackupLibrary from "./BackupLibrary.tsx";
import DriveSync, { DriveAccount } from "./DriveSync.tsx";
import { createElement, useMemo } from "react";
import { EditableField } from "../../../features/editor/ui/index.js";
import {
	createSettingsModalContentComponent,
	type SettingsModalContentProps,
	type SettingsModalRuntime,
} from "../../../features/settings/ui/index.js";
import { useSidebarRuntime } from "./SidebarRuntime.tsx";

const SidebarConfiguredSettingsModalContent =
	createSettingsModalContentComponent({ EditableField });

function useSidebarSettingsModalRuntime(): SettingsModalRuntime {
	const {
		activeCampaignSlug,
		autoApplyAiChanges,
		availableLanguages,
		currentLanguage,
		currentTheme,
		patchUiSettings,
		setCampaigns,
		setLanguage,
		simplifiedNotesEnabled,
		showAllCardNotes,
		setCardNotesViewMode,
		storedAiBasePrompt,
		storedCampaignAiBasePrompts,
		storedCampaignImagePromptBasePrompts,
		storedCampaigns,
		storedIgnoreSourcesList,
		storedImagePromptBasePrompt,
		autoCollapseSidebar,
		useSearchDebounce,
		animationMode,
		syncSoundEnabled,
	} = useSidebarRuntime();

	return useMemo<SettingsModalRuntime>(
		() => ({
			currentLanguage,
			availableLanguages,
			currentTheme,
			simplifiedNotesEnabled,
			showAllCardNotes,
			setCardNotesViewMode,
			storedCampaigns,
			activeCampaignSlug,
			storedAiBasePrompt,
			storedImagePromptBasePrompt,
			storedCampaignAiBasePrompts,
			storedCampaignImagePromptBasePrompts,
			storedIgnoreSourcesList,
			autoApplyAiChanges,
			autoCollapseSidebar,
			useSearchDebounce,
			animationMode,
			syncSoundEnabled,
			setLanguage,
			patchUiSettings,
			setCampaigns,
		}),
		[
			currentLanguage,
			availableLanguages,
			currentTheme,
			simplifiedNotesEnabled,
			showAllCardNotes,
			setCardNotesViewMode,
			storedCampaigns,
			activeCampaignSlug,
			storedAiBasePrompt,
			storedImagePromptBasePrompt,
			storedCampaignAiBasePrompts,
			storedCampaignImagePromptBasePrompts,
			storedIgnoreSourcesList,
			autoApplyAiChanges,
			autoCollapseSidebar,
			useSearchDebounce,
			animationMode,
			syncSoundEnabled,
			setLanguage,
			patchUiSettings,
			setCampaigns,
		],
	);
}

export function SidebarSettingsModalContent({
	previewSystem,
	initialAi, initialDrive,
	archiveControls,
	onCancel,
}: Omit<SettingsModalContentProps, "runtime"> & { previewSystem?: boolean }) {
	const runtime = useSidebarSettingsModalRuntime();
	return createElement(SidebarConfiguredSettingsModalContent, {
		initialAi, initialDrive,
		archiveControls,
		onCancel,
		driveControls: (section, navigate) => {
			if (coc) {
				if (section === "drive") return createElement("p", null, lang.t("Drive sync is not yet available for Call of Cthulhu."));
				return createElement(BackupLibrary, { children:null, locked:false, openDrive: () => navigate("drive") });
			}
			return previewSystem ? createElement(DriveAccount) : createElement(DriveSync, { section, navigate });
		},
		runtime: previewSystem ? { ...runtime, previewSystem } : runtime,
	});
}
