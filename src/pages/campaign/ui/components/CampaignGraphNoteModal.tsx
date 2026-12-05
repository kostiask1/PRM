import { useEffect, useRef, useState } from "react";

import {
	EditableField,
	type EditableFieldChangeEvent,
} from "../../../../features/editor/ui/index.js";
import { useNoteImageFileDrop, useNoteImagePickerRuntime } from "../../../../features/notes/ui/index.js";
import {
	classNames,
	lang,
	normalizeNoteImages,
	type SharedNote,
} from "../../../../shared/lib/index.js";
import { Button, Icon, Modal, Tooltip } from "../../../../shared/ui/index.js";

interface GraphNoteDraft extends Record<string, unknown> {
	title: string;
	text: string;
	images?: string[];
}

interface CampaignGraphNoteModalProps {
	note: SharedNote;
	simplifiedNotes: boolean;
	campaignSlug: string;
	onSave: (updates: GraphNoteDraft) => void | Promise<void>;
}

function toGraphNoteDraft(note: SharedNote): GraphNoteDraft {
	const images = normalizeNoteImages(note.images);
	return {
		title: typeof note.title === "string" ? note.title : "",
		text: typeof note.text === "string" ? note.text : "",
		...(images.length > 0 ? { images } : {}),
	};
}

export function CampaignGraphNoteModal({
	note,
	simplifiedNotes,
	campaignSlug,
	onSave,
}: CampaignGraphNoteModalProps) {
	const imagePickerRuntime = useNoteImagePickerRuntime();
	const [draft, setDraft] = useState<GraphNoteDraft>(() => toGraphNoteDraft(note));
	const [previewUrl, setPreviewUrl] = useState<string | null>(null);
	const didMountRef = useRef(false);

	useEffect(() => {
		setDraft(toGraphNoteDraft(note));
	}, [note]);

	useEffect(() => {
		if (!didMountRef.current) {
			didMountRef.current = true;
			return undefined;
		}

		const timer = setTimeout(() => {
			void onSave(draft);
		}, 450);

		return () => clearTimeout(timer);
	}, [draft, onSave]);

	const updateDraft = (updates: Partial<GraphNoteDraft>) => {
		setDraft((previous) => ({ ...previous, ...updates }));
	};

	const images = normalizeNoteImages(draft.images);
	const defaultImageName = draft.title.trim() || undefined;
	const imageAlt = draft.title.trim() || lang.t("Note images");

	const handleAddImage = async (initialFile?: File) => {
		if (!imagePickerRuntime) return;
		const url = await imagePickerRuntime.pickNoteImage({
			campaignSlug,
			defaultImageName,
			mode: "add",
			...(initialFile ? { initialFile } : {}),
		});
		if (!url) return;
		updateDraft({ images: [...images, url] });
	};

	const { isFileDragActive, dropTargetProps } = useNoteImageFileDrop({
		enabled: Boolean(imagePickerRuntime),
		onDropFile: (file) => handleAddImage(file),
	});

	const handleReplaceImage = async (index: number) => {
		if (!imagePickerRuntime) return;
		const url = await imagePickerRuntime.pickNoteImage({
			campaignSlug,
			defaultImageName,
			initialImageUrl: images[index],
			mode: "replace",
		});
		if (!url) return;
		updateDraft({
			images: images.map((item, currentIndex) =>
				currentIndex === index ? url : item,
			),
		});
	};

	const handleRemoveImage = (index: number) => {
		const nextImages = images.filter(
			(_item, currentIndex) => currentIndex !== index,
		);
		updateDraft({ images: nextImages.length > 0 ? nextImages : undefined });
	};

	return (
		<div
			className={classNames("CampaignNotesGraph__noteModal", {
				is_file_dragging: isFileDragActive,
			})}
			{...dropTargetProps}
		>
			{!simplifiedNotes && (
				<EditableField
					value={draft.title || ""}
					enableHistory={false}
					onChange={(event: EditableFieldChangeEvent) =>
						updateDraft({ title: String(event.target.value) })
					}
					placeholder={lang.t("New note")}
					className="CampaignNotesGraph__noteTitle"
				/>
			)}
			<EditableField
				type="textarea"
				value={draft.text || ""}
				enableHistory={false}
				onChange={(event: EditableFieldChangeEvent) =>
					updateDraft({ text: String(event.target.value) })
				}
				placeholder={lang.t("Note text...")}
				campaignSlug={campaignSlug}
				className="CampaignNotesGraph__noteText"
			/>
			{images.length > 0 && (
				<div className="NoteCard__images">
					{images.map((url, index) => (
						<div key={`${index}:${url}`} className="NoteCard__imageItem">
							<Tooltip
								content={lang.t("Right-click: replace image via gallery")}
								disabled={!imagePickerRuntime}
							>
								<button
									type="button"
									className="NoteCard__imageButton"
									aria-label={imageAlt}
									onClick={() => setPreviewUrl(url)}
									onContextMenu={
										imagePickerRuntime
											? (event) => {
													event.preventDefault();
													void handleReplaceImage(index);
												}
											: undefined
									}
								>
									<img src={url} alt={imageAlt} loading="lazy" />
								</button>
							</Tooltip>
							<Button
								variant="danger"
								size={Button.SIZES.SMALL}
								icon="x"
								className="NoteCard__imageDelete"
								aria-label={lang.t("Remove image")}
								title={lang.t("Remove image")}
								onClick={() => handleRemoveImage(index)}
							/>
						</div>
					))}
				</div>
			)}
			{imagePickerRuntime && (
				<div className="CampaignNotesGraph__noteActions">
					<Button
						variant="ghost"
						size={Button.SIZES.SMALL}
						icon="image"
						onClick={() => {
							void handleAddImage();
						}}
					>
						{lang.t("Add image")}
					</Button>
				</div>
			)}
			{previewUrl && (
				<Modal
					title={draft.title.trim() || lang.t("Image")}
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
			{isFileDragActive && (
				<div className="NoteCard__dropOverlay" aria-hidden="true">
					<Icon name="image" size={20} />
					<span>{lang.t("Drop image to add")}</span>
				</div>
			)}
		</div>
	);
}
