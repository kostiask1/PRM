import { useEffect, useState } from "react";
import { classNames, lang } from "../../../shared/lib/index.js";
import {
	Button,
	CollapseToggleButton,
	Modal,
	Tooltip,
} from "../../../shared/ui/index.js";
import {
	isNoteCardFieldHighlighted,
	type NoteCardNote,
	type NoteId,
} from "../model.ts";
import type {
	NoteCardEditableFieldSlot,
	NoteCardMentionRenderer,
} from "./noteCardComposition.ts";

export interface NoteCardHeaderProps {
	visible: boolean;
	note: NoteCardNote;
	isLast: boolean;
	canCollapse: boolean;
	isCollapsed: boolean;
	canAddImage: boolean;
	enableHistory: boolean;
	highlightFields: readonly string[] | null;
	onToggleCollapse: (noteId: NoteId) => void;
	onTitleChange: (noteId: NoteId, value: string) => void;
	onAddImage: () => void | Promise<void>;
	onDelete: (noteId: NoteId) => void;
	EditableField: NoteCardEditableFieldSlot;
}

export function NoteCardHeader({
	visible,
	note,
	isLast,
	canCollapse,
	isCollapsed,
	canAddImage,
	enableHistory,
	highlightFields,
	onToggleCollapse,
	onTitleChange,
	onAddImage,
	onDelete,
	EditableField,
}: NoteCardHeaderProps) {
	if (!visible) return null;
	return (
		<div
			className="NoteCard__header"
			onClick={() => {
				if (canCollapse) onToggleCollapse(note.id);
			}}
		>
			{canCollapse && (
				<CollapseToggleButton
					size={Button.SIZES.SMALL}
					collapsed={isCollapsed}
					onClick={() => onToggleCollapse(note.id)}
				/>
			)}
			<EditableField
				aria-label={lang.t("Note title")}
				data-history-field="title"
				value={note.title || ""}
				enableHistory={enableHistory}
				onChange={(event) => onTitleChange(note.id, event.target.value)}
				placeholder={lang.t("New note")}
				className={classNames(
					"NoteCard__title",
					isNoteCardFieldHighlighted(highlightFields, "title") &&
						"is_ai_changed_field",
				)}
			/>
			{canAddImage && (
				<Button
					variant="ghost"
					icon="image"
					aria-label={lang.t("Add image")}
					size={Button.SIZES.SMALL}
					iconSize={14}
					onClick={(event) => {
						event.stopPropagation();
						void onAddImage();
					}}
					title={lang.t("Add image")}
				/>
			)}
			{!isLast && (
				<Button
					variant="danger"
					icon="trash"
					aria-label={lang.t("Delete note")}
					size={Button.SIZES.SMALL}
					iconSize={14}
					onClick={(event) => {
						event.stopPropagation();
						onDelete(note.id);
					}}
					title={lang.t("Delete note")}
				/>
			)}
		</div>
	);
}

export interface NoteCardSimplifiedProps {
	visible: boolean;
	noteId: NoteId;
	isLast: boolean;
	canCollapse: boolean;
	isCollapsed: boolean;
	canAddImage: boolean;
	shortText: string;
	hasTruncatedPreview: boolean;
	onToggleCollapse: (noteId: NoteId) => void;
	onAddImage: () => void | Promise<void>;
	onDelete: (noteId: NoteId) => void;
	renderMentionText: NoteCardMentionRenderer;
}

export function NoteCardSimplified({
	visible,
	noteId,
	isLast,
	canCollapse,
	isCollapsed,
	canAddImage,
	shortText,
	hasTruncatedPreview,
	onToggleCollapse,
	onAddImage,
	onDelete,
	renderMentionText,
}: NoteCardSimplifiedProps) {
	if (!visible) return null;
	if (isLast && !canAddImage) return null;
	return (
		<>
			{isCollapsed && (
				<span>
					{renderMentionText(shortText)}
					{hasTruncatedPreview && "..."}
				</span>
			)}
			<div className="NoteCard__simpleActions">
				{!isLast && canCollapse && (
					<CollapseToggleButton
						size={Button.SIZES.SMALL}
						collapsed={isCollapsed}
						onClick={() => onToggleCollapse(noteId)}
						title={
							isCollapsed ? lang.t("Expand note") : lang.t("Collapse note")
						}
						className="NoteCard__actionButton"
					/>
				)}
				{canAddImage && (
					<Button
						variant="ghost"
						icon="image"
						size={Button.SIZES.SMALL}
						iconSize={14}
						aria-label={lang.t("Add image")}
						onClick={(event) => {
							event.stopPropagation();
							void onAddImage();
						}}
						title={lang.t("Add image")}
						className="NoteCard__actionButton"
					/>
				)}
				{!isLast && (
					<Button
						variant="ghost"
						icon="trash"
						size={Button.SIZES.SMALL}
						iconSize={14}
						onClick={(event) => {
							event.stopPropagation();
							onDelete(noteId);
						}}
						title={lang.t("Delete note")}
						className="NoteCard__actionButton NoteCard__actionButton_danger"
					/>
				)}
			</div>
		</>
	);
}

interface NoteCardImageItemProps {
	url: string;
	index: number;
	alt: string;
	canEditImages: boolean;
	onPreview: (url: string) => void;
	onReplace: (index: number) => void | Promise<void>;
	onRemove: (index: number) => void;
}

function NoteCardImageItem({
	url,
	index,
	alt,
	canEditImages,
	onPreview,
	onReplace,
	onRemove,
}: NoteCardImageItemProps) {
	const [hasError, setHasError] = useState(false);

	useEffect(() => {
		setHasError(false);
	}, [url]);

	if (hasError) {
		return (
			<div className="NoteCard__imageItem NoteCard__imageMissing">
				<span className="NoteCard__imageMissingTitle" title={url}>
					{lang.t("Image not found")}
				</span>
				{canEditImages && (
					<div className="NoteCard__imageMissingActions">
						<Button
							variant="ghost"
							size={Button.SIZES.SMALL}
							icon="image"
							aria-label={lang.t("Replace image")}
							title={lang.t("Replace image")}
							onClick={(event) => {
								event.stopPropagation();
								void onReplace(index);
							}}
						/>
						<Button
							variant="danger"
							size={Button.SIZES.SMALL}
							icon="x"
							aria-label={lang.t("Remove image")}
							title={lang.t("Remove image")}
							onClick={(event) => {
								event.stopPropagation();
								onRemove(index);
							}}
						/>
					</div>
				)}
			</div>
		);
	}

	return (
		<div className="NoteCard__imageItem">
			<Tooltip
				content={lang.t("Right-click: replace image via gallery")}
				disabled={!canEditImages}
			>
				<button
					type="button"
					className="NoteCard__imageButton"
					aria-label={alt}
					onClick={(event) => {
						event.stopPropagation();
						onPreview(url);
					}}
					onContextMenu={
						canEditImages
							? (event) => {
									event.preventDefault();
									event.stopPropagation();
									void onReplace(index);
								}
							: undefined
					}
				>
					<img
						src={url}
						alt={alt}
						loading="lazy"
						onError={() => setHasError(true)}
					/>
				</button>
			</Tooltip>
			{canEditImages && (
				<Button
					variant="danger"
					size={Button.SIZES.SMALL}
					icon="x"
					className="NoteCard__imageDelete"
					aria-label={lang.t("Remove image")}
					title={lang.t("Remove image")}
					onClick={(event) => {
						event.stopPropagation();
						onRemove(index);
					}}
				/>
			)}
		</div>
	);
}

export interface NoteCardBodyProps {
	visible: boolean;
	note: NoteCardNote;
	images: readonly string[];
	canEditImages: boolean;
	campaignSlug?: string | null;
	enableHistory: boolean;
	highlightFields: readonly string[] | null;
	onTextChange: (noteId: NoteId, value: string) => void;
	onReplaceImage: (index: number) => void | Promise<void>;
	onRemoveImage: (index: number) => void;
	EditableField: NoteCardEditableFieldSlot;
}

export function NoteCardBody({
	visible,
	note,
	images,
	canEditImages,
	campaignSlug,
	enableHistory,
	highlightFields,
	onTextChange,
	onReplaceImage,
	onRemoveImage,
	EditableField,
}: NoteCardBodyProps) {
	const [previewUrl, setPreviewUrl] = useState<string | null>(null);
	if (!visible) return null;
	const imageAlt = String(note.title || "").trim() || lang.t("Note images");

	return (
		<div className="NoteCard__content">
			<EditableField
				aria-label={lang.t("Note text")}
				data-history-field="text"
				type="textarea"
				value={note.text}
				enableHistory={enableHistory}
				onChange={(event) => onTextChange(note.id, event.target.value)}
				placeholder={lang.t("Note text...")}
				campaignSlug={campaignSlug}
				className={
					isNoteCardFieldHighlighted(highlightFields, "text")
						? "is_ai_changed_field"
						: ""
				}
			/>
			{images.length > 0 && (
				<div className="NoteCard__images">
					{images.map((url, index) => (
						<NoteCardImageItem
							key={`${index}:${url}`}
							url={url}
							index={index}
							alt={imageAlt}
							canEditImages={canEditImages}
							onPreview={setPreviewUrl}
							onReplace={onReplaceImage}
							onRemove={onRemoveImage}
						/>
					))}
				</div>
			)}
			{previewUrl && (
				<Modal
					title={String(note.title || "").trim() || lang.t("Image")}
					type="custom"
					className="NoteCard__imageModal"
					onConfirm={() => setPreviewUrl(null)}
					onCancel={() => setPreviewUrl(null)}
					showFooter={false}
				>
					<div
						className="NoteCard__imageModalContent"
						onClick={() => setPreviewUrl(null)}
					>
						<img src={previewUrl} alt={imageAlt} />
					</div>
				</Modal>
			)}
		</div>
	);
}
