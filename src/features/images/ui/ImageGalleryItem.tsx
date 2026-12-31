import type { Dispatch, SetStateAction } from "react";
import { Button, Icon, Tooltip } from "../../../shared/ui/index.js";
import { classNames, lang } from "../../../shared/lib/index.js";
import type { ImageAsset } from "../api/imageApi.ts";
import type { GalleryDragOverTarget, GalleryImage } from "../model/contracts.ts";
import type { ImageGalleryRuntime } from "../model/ImageGalleryRuntime.tsx";
import {
	getBestiaryFolderSourceCodeBadge,
	getGalleryFolderPresentation,
	type GalleryFolderPresentation,
	type GalleryPresentationItem,
} from "../model/imageGalleryPresentation.ts";
import {
	getGalleryFolderDragOverPlan,
	getGalleryFolderDropTarget,
	getGalleryFolderRenameName,
	getGalleryImageSelectionKey,
	type GalleryFolderDragOverPlan,
} from "../model/imageGalleryInteraction.ts";
import type useImageGallery from "../model/useImageGallery.ts";

type ImageGalleryController = ReturnType<typeof useImageGallery>;

interface ImageGalleryItemProps {
	controller: ImageGalleryController;
	formatFolderLabel: (value: string, isBestiaryPath: boolean) => string;
	formatLocationLabel: (label: string) => string;
	highlightedImageName: string;
	item: GalleryPresentationItem;
	itemIndex: number;
	onOpenGlobalResult: (image: GalleryImage) => boolean;
	onSelect?: (image: ImageAsset | null | undefined) => void;
	requestPrompt: ImageGalleryRuntime["requestPrompt"];
	resetContentScope: () => void;
	setPreviewImage: Dispatch<SetStateAction<GalleryImage | null>>;
}

function executeGalleryFolderClick<TEvent>(
	canInteract: boolean,
	event: TEvent,
	onClick: (event: TEvent) => void,
): void {
	if (canInteract) onClick(event);
}

function executeGalleryFolderDragOver(
	event: { preventDefault: () => void },
	plan: GalleryFolderDragOverPlan,
	setDragOverTarget: (target: GalleryDragOverTarget) => void,
): void {
	if (plan.preventDefault) event.preventDefault();
	if (plan.target) setDragOverTarget(plan.target);
}

export default function ImageGalleryItem(props: ImageGalleryItemProps) {
	return props.item.type === "sub" ? (
		<ImageGalleryFolderItem {...props} item={props.item} />
	) : (
		<ImageGalleryImageItem {...props} item={props.item} />
	);
}

function ImageGalleryFolderItem({
	controller,
	formatFolderLabel,
	item,
	itemIndex,
	requestPrompt,
	resetContentScope,
}: ImageGalleryItemProps & {
	item: Extract<GalleryPresentationItem, { type: "sub" }>;
}) {
	const {
		dragSource,
		dragOverTarget,
		handleDragEnd,
		handleDragStart,
		handleDrop,
		handleItemClick,
		handleRenameSub,
		isOfficialSub,
		isProtectedSystemSub,
		isReadonlyPath,
		isReadonlySub,
		selectedCat,
		selectedSource,
		selectedSub,
		selectedSubs,
		setDragOverTarget,
		setSelectedSub,
		subDetails,
		toggleSelect,
	} = controller;
	const { sub } = item;
	const presentation = getGalleryFolderPresentation({
		dragOverTargetId: dragOverTarget?.id,
		hasFiles: Boolean(subDetails[sub]?.hasFiles),
		isBestiaryFolder: isOfficialSub(sub),
		isReadonly: isReadonlySub(sub),
		isSelected: selectedSubs.has(sub),
		selectedSub,
		sub,
	});
	const folderLabel = formatFolderLabel(sub, presentation.isBestiaryFolder);
	const openFolder = () => {
		resetContentScope();
		setSelectedSub(presentation.subcategory);
	};
	const openOnImageWrapClick = isProtectedSystemSub(sub);
	const dragOverPlan = getGalleryFolderDragOverPlan({
		currentTargetId: dragOverTarget?.id,
		isReadonly: presentation.isReadonly,
		sub,
	});

	return (
		<div
			role="group"
			tabIndex={0}
			aria-label={lang.t("Folder: {name}. Press Enter to open.", { name: folderLabel })}
			className={classNames(
				"ImageGallery__item",
				"ImageGallery__item__folder",
				{
					is_selected: presentation.isSelected,
					is_drag_over: presentation.isDragOver,
					is_protected: presentation.isReadonly,
					is_bestiary: presentation.isBestiaryFolder,
					has_files: presentation.hasFiles,
				},
			)}
			onClick={(event) =>
				executeGalleryFolderClick(presentation.canInteract, event, (clickEvent) =>
					handleItemClick(sub, "sub", itemIndex, clickEvent),
				)
			}
			onDoubleClick={openFolder}
			onKeyDown={(event) => {
				if (event.target !== event.currentTarget || event.key !== "Enter") return;
				event.preventDefault();
				openFolder();
			}}
			draggable={presentation.canInteract}
			onDragStart={(event) => handleDragStart(event, sub, "sub")}
			onDragEnd={handleDragEnd}
			onDragOver={(event) => {
				event.stopPropagation();
				if (!dragSource) return;
				executeGalleryFolderDragOver(
					event,
					dragOverPlan,
					setDragOverTarget,
				);
			}}
			onDragLeave={() => setDragOverTarget(null)}
			onDrop={(event) => {
				const target = getGalleryFolderDropTarget({
					slug: selectedSource,
					category: selectedCat.id,
					subcategory: presentation.subcategory,
					isReadonly: isReadonlyPath(presentation.subcategory),
				});
				void handleDrop(event, target);
			}}
		>
			<ImageGalleryFolderVisual
				presentation={presentation}
				folderLabel={folderLabel}
				onOpenFolder={openOnImageWrapClick ? openFolder : undefined}
				sub={sub}
				toggleSelect={toggleSelect}
			/>
			<ImageGalleryFolderName
				folderLabel={folderLabel}
				handleRenameSub={handleRenameSub}
				presentation={presentation}
				requestPrompt={requestPrompt}
				sub={sub}
			/>
		</div>
	);
}

function ImageGalleryFolderVisual({
	presentation,
	folderLabel,
	onOpenFolder,
	sub,
	toggleSelect,
}: {
	presentation: GalleryFolderPresentation;
	folderLabel: string;
	onOpenFolder?: () => void;
	sub: string;
	toggleSelect: ImageGalleryController["toggleSelect"];
}) {
	const sourceCodeBadge = getBestiaryFolderSourceCodeBadge(
		sub,
		presentation.isBestiaryFolder,
	);
	return (
		<div
			className={classNames("ImageGallery__image_wrap", {
				is_clickable: Boolean(onOpenFolder),
			})}
			onClick={
				onOpenFolder
					? (event) => {
							event.stopPropagation();
							onOpenFolder();
						}
					: undefined
			}
		>
			{sourceCodeBadge ? (
				<span className="ImageGallery__folder_icon_wrap" aria-hidden="true">
					<Icon name="folder" size={48} strokeWidth={1.35} />
					<span
						className="ImageGallery__folder_source_code"
						data-size={sourceCodeBadge.size}
					>
						{sourceCodeBadge.label}
					</span>
				</span>
			) : (
				<Icon name={presentation.folderIcon} size={48} />
			)}
			{presentation.hasFiles && (
				<span className="ImageGallery__folder_file_badge" aria-hidden="true">
					<Icon name="file" size={18} />
				</span>
			)}
			{presentation.canInteract && (
				<button
					type="button"
					className="ImageGallery__checkbox"
					aria-label={lang.t("Select folder: {name}", { name: folderLabel })}
					aria-pressed={presentation.isSelected}
					onClick={(event) => toggleSelect(sub, "sub", event)}
				>
					<Icon name={presentation.checkboxIcon} size={12} />
				</button>
			)}
		</div>
	);
}

function ImageGalleryFolderName({
	folderLabel,
	handleRenameSub,
	presentation,
	requestPrompt,
	sub,
}: {
	folderLabel: string;
	handleRenameSub: ImageGalleryController["handleRenameSub"];
	presentation: GalleryFolderPresentation;
	requestPrompt: ImageGalleryRuntime["requestPrompt"];
	sub: string;
}) {
	return (
		<Tooltip content={folderLabel} disabled={!presentation.isBestiaryFolder}>
			<span className="ImageGallery__name">
				<button
					type="button"
					className="ImageGallery__nameBtn"
					onClick={async (event) => {
						if (!presentation.canInteract) return;
						event.stopPropagation();
						const result = await requestPrompt({
							title: lang.t("Rename folder"),
							message: lang.t("Enter a new name:"),
							defaultValue: sub,
						});
						const newName = getGalleryFolderRenameName(result);
						if (newName) void handleRenameSub(sub, newName);
					}}
				>
					{folderLabel}
				</button>
			</span>
		</Tooltip>
	);
}

function ImageGalleryImageItem({
	controller,
	formatLocationLabel,
	highlightedImageName,
	item,
	itemIndex,
	onOpenGlobalResult,
	onSelect,
	requestPrompt,
	setPreviewImage,
}: ImageGalleryItemProps & {
	item: Extract<GalleryPresentationItem, { type: "image" }>;
}) {
	const {
		getCleanName,
		handleDragEnd,
		handleDragStart,
		handleItemClick,
		handleRenameImage,
		isReadonlyImage,
		isSearchResults,
		isAllCategory,
		selectedFilenames,
		selectedSubs,
		toggleSelect,
	} = controller;
	const { image } = item;
	const imageReadonly = isReadonlyImage(image);
	const selectionKey = getGalleryImageSelectionKey(image);
	const isSelected = selectedFilenames.has(selectionKey);
	const showChooseOverlay =
		Boolean(onSelect) &&
		isSelected &&
		selectedFilenames.size === 1 &&
		selectedSubs.size === 0;

	return (
		<Tooltip content={lang.t("Right-click: open fullscreen")}>
			<div
				role="group"
				tabIndex={0}
				aria-label={lang.t("Image: {name}. Press Enter to open.", { name: image.displayName || image.name })}
				data-gallery-image-id={encodeURIComponent(image.name)}
				className={classNames("ImageGallery__item", {
					is_selected: isSelected,
					is_navigated: highlightedImageName === image.name,
					is_protected: imageReadonly,
				})}
				onClick={(event) => {
					event.stopPropagation();
					handleItemClick(selectionKey, "image", itemIndex, event);
				}}
				onDoubleClick={() => onSelect?.(image)}
				onKeyDown={(event) => {
					if (event.target !== event.currentTarget || event.key !== "Enter") return;
					event.preventDefault();
					if (onSelect) onSelect(image);
					else setPreviewImage(image);
				}}
				onContextMenu={(event) => {
					event.preventDefault();
					setPreviewImage(image);
				}}
				draggable={!imageReadonly && (!image.globalSearch || isAllCategory)}
				onDragStart={(event) => {
					if (image.globalSearch && !isAllCategory) {
						event.preventDefault();
						return;
					}
					handleDragStart(event, image, "image");
				}}
				onDragEnd={handleDragEnd}
			>
				<div className="ImageGallery__image_wrap">
					<img src={image.url} alt="" loading="lazy" decoding="async" draggable={false} />
					{showChooseOverlay && (
						<div className="ImageGallery__chooseOverlay">
							<Button
								variant="primary"
								size={Button.SIZES.SMALL}
								icon="check"
								className="ImageGallery__chooseBtn"
								onClick={(event) => {
									event.stopPropagation();
									onSelect?.(image);
								}}
							>
								{lang.t("Choose")}
							</Button>
						</div>
					)}
					{!imageReadonly && (
						<button
							type="button"
							className="ImageGallery__checkbox"
							aria-label={lang.t("Select image: {name}", { name: image.displayName || image.name })}
							aria-pressed={isSelected}
							onClick={(event) => toggleSelect(selectionKey, "image", event)}
						>
							<Icon
								name={isSelected ? "check" : "plus"}
								size={12}
							/>
						</button>
					)}
				</div>
				<Tooltip content={image.displayName || image.name}>
					<span className="ImageGallery__name">
						<button
							type="button"
							className="ImageGallery__nameBtn"
							onClick={async (event) => {
								if (imageReadonly) return;
								event.stopPropagation();
								const currentClean = getCleanName(image.name);
								const newBaseName = await requestPrompt({
									title: lang.t("Rename file"),
									message: lang.t("Enter a new name:"),
									defaultValue: currentClean,
								});
								if (
									typeof newBaseName === "string" &&
									newBaseName &&
									newBaseName !== currentClean
								) {
									const extension = image.name.split(".").pop();
									void handleRenameImage(
										image.name,
										`${newBaseName}.${extension}`,
										image,
									);
								}
							}}
						>
							{getCleanName(image.displayName || image.name)}
						</button>
					</span>
				</Tooltip>
				<ImageGalleryImageLocation
					formatLocationLabel={formatLocationLabel}
					image={image}
					isSearchResults={isSearchResults}
					onOpenGlobalResult={onOpenGlobalResult}
				/>
			</div>
		</Tooltip>
	);
}

function ImageGalleryImageLocation({
	formatLocationLabel,
	image,
	isSearchResults,
	onOpenGlobalResult,
}: {
	formatLocationLabel: (label: string) => string;
	image: GalleryImage;
	isSearchResults: boolean;
	onOpenGlobalResult: (image: GalleryImage) => boolean;
}) {
	if (!isSearchResults || !image.locationLabel) return null;
	const label = formatLocationLabel(image.locationLabel);
	return (
		<Tooltip content={label}>
			<button
				type="button"
				className="ImageGallery__location"
				onClick={(event) => {
					event.stopPropagation();
					onOpenGlobalResult(image);
				}}
			>
				{label}
			</button>
		</Tooltip>
	);
}
