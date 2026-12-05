export interface DragDataTransferLike {
	types?: ArrayLike<string> | Iterable<string> | null;
	files?: FileList | File[] | null;
}

export interface ChatFileDropState {
	isSending?: boolean;
	isGalleryPickerOpen?: boolean;
	hasDiffModal?: boolean;
}

/**
 * Checks whether a native/React drag DataTransfer payload carries external files.
 */
export function hasDraggedFiles(
	dataTransfer?: DragDataTransferLike | null,
): boolean {
	if (!dataTransfer) return false;
	if (dataTransfer.types) {
		for (const type of Array.from(dataTransfer.types)) {
			if (type === "Files") return true;
		}
	}
	return Boolean(dataTransfer.files && dataTransfer.files.length > 0);
}

/**
 * Returns true when the AI chat panel can receive dropped files without colliding
 * with active streaming or portal modals above the panel.
 */
export function canAcceptChatFileDrop(state: ChatFileDropState): boolean {
	return !state.isSending && !state.isGalleryPickerOpen && !state.hasDiffModal;
}
