import "../../../assets/components/NoteCard.css";
import { classNames, lang } from "../../../shared/lib/index.js";
import { Icon } from "../../../shared/ui/index.js";
import {
	appendNoteImage,
	getNoteCardPresentation,
	getNoteImages,
	removeNoteImageAt,
	replaceNoteImageAt,
	shouldExpandNoteFromCardClick,
} from "../model.ts";
import {
	NoteCardBody,
	NoteCardHeader,
	NoteCardSimplified,
} from "./NoteCardParts.tsx";
import type {
	NoteCardComponent,
	NoteCardCompositionSlots,
	NoteCardProps,
} from "./noteCardComposition.ts";
import { useNoteImagePickerRuntime } from "./NoteImagePickerRuntime.tsx";
import { useNoteImageFileDrop } from "./useNoteImageFileDrop.ts";
import { useSimplifiedNotesEnabled } from "./SimplifiedNotesRuntime.tsx";

const SHORT_TEXT_LENGTH = 50;

type NoteCardInternalProps = NoteCardProps & NoteCardCompositionSlots;

function NoteCard({
	note,
	isLast,
	campaignSlug,
	enableHistory = true,
	collapsible = true,
	onToggleCollapse,
	onTitleChange,
	onTextChange,
	onImagesChange,
	onDelete,
	highlightFields = null,
	EditableField,
	renderMentionText,
}: NoteCardInternalProps) {
	const simplifiedNotesEnabled = useSimplifiedNotesEnabled();
	const imagePickerRuntime = useNoteImagePickerRuntime();
	const presentation = getNoteCardPresentation(
		collapsible ? note : { ...note, collapsed: false },
		isLast,
		simplifiedNotesEnabled,
		SHORT_TEXT_LENGTH,
	);
	const images = getNoteImages(note);
	const canEditImages = Boolean(onImagesChange && imagePickerRuntime);
	const defaultImageName = String(note.title || "").trim() || undefined;

	const handleAddImage = async (initialFile?: File) => {
		if (!onImagesChange || !imagePickerRuntime) return;
		const url = await imagePickerRuntime.pickNoteImage({
			campaignSlug,
			defaultImageName,
			mode: "add",
			...(initialFile ? { initialFile } : {}),
		});
		if (url) onImagesChange(note.id, appendNoteImage(images, url));
	};

	const { isFileDragActive, dropTargetProps } = useNoteImageFileDrop({
		enabled: canEditImages,
		onDropFile: (file) => handleAddImage(file),
	});

	const handleReplaceImage = async (index: number) => {
		if (!onImagesChange || !imagePickerRuntime) return;
		const url = await imagePickerRuntime.pickNoteImage({
			campaignSlug,
			defaultImageName,
			initialImageUrl: images[index],
			mode: "replace",
		});
		if (url) onImagesChange(note.id, replaceNoteImageAt(images, index, url));
	};

	const handleRemoveImage = (index: number) => {
		if (!onImagesChange) return;
		onImagesChange(note.id, removeNoteImageAt(images, index));
	};

	return (
		<div
			className={classNames("NoteCard", {
				is_collapsed: presentation.isCollapsed,
				NoteCard__simplified: simplifiedNotesEnabled,
				is_file_dragging: isFileDragActive,
			})}
			{...dropTargetProps}
			onClick={() => {
				if (
					shouldExpandNoteFromCardClick(
						presentation,
						simplifiedNotesEnabled,
					)
				) {
					onToggleCollapse(note.id);
				}
			}}
		>
			<NoteCardHeader
				visible={presentation.showClassicHeader}
				note={note}
				isLast={isLast}
				canCollapse={collapsible && presentation.canCollapse}
				isCollapsed={presentation.isCollapsed}
				canAddImage={canEditImages}
				enableHistory={enableHistory}
				highlightFields={highlightFields}
				EditableField={EditableField}
				onToggleCollapse={onToggleCollapse}
				onTitleChange={onTitleChange}
				onAddImage={handleAddImage}
				onDelete={onDelete}
			/>
			<NoteCardSimplified
				visible={
					presentation.showSimplifiedActions ||
					(simplifiedNotesEnabled && canEditImages)
				}
				noteId={note.id}
				isLast={isLast}
				canCollapse={collapsible && presentation.canCollapse}
				isCollapsed={presentation.isCollapsed}
				canAddImage={canEditImages}
				shortText={presentation.shortText}
				hasTruncatedPreview={presentation.hasTruncatedPreview}
				renderMentionText={renderMentionText}
				onToggleCollapse={onToggleCollapse}
				onAddImage={handleAddImage}
				onDelete={onDelete}
			/>
			<NoteCardBody
				visible={!presentation.isCollapsed}
				note={note}
				images={images}
				canEditImages={canEditImages}
				campaignSlug={campaignSlug}
				enableHistory={enableHistory}
				highlightFields={highlightFields}
				EditableField={EditableField}
				onTextChange={onTextChange}
				onReplaceImage={handleReplaceImage}
				onRemoveImage={handleRemoveImage}
			/>
			{isFileDragActive && (
				<div className="NoteCard__dropOverlay" aria-hidden="true">
					<Icon name="image" size={20} />
					<span>{lang.t("Drop image to add")}</span>
				</div>
			)}
		</div>
	);
}

export function createNoteCardComponent({
	EditableField,
	renderMentionText,
}: NoteCardCompositionSlots): NoteCardComponent {
	function ConfiguredNoteCard(props: NoteCardProps) {
		return (
			<NoteCard
				{...props}
				EditableField={EditableField}
				renderMentionText={renderMentionText}
			/>
		);
	}

	return ConfiguredNoteCard;
}
