import React, { useEffect, useRef } from "react";
import ReactList from "react-list";

import { getSourceFullName } from "../../../entities/reference/index.js";
import { classNames, formatBytes, lang } from "../../../shared/lib/index.js";
import { Icon, Modal, type IconName } from "../../../shared/ui/index.js";
import type { ImageAsset } from "../api/imageApi.ts";
import {
	GALLERY_ITEM_SIZE_DEFAULT,
	type GalleryPresentationItem,
} from "../model/imageGalleryPresentation.ts";
import { getGalleryImageSelectionKey } from "../model/imageGalleryInteraction.ts";
import { useImageGalleryRuntime } from "../model/ImageGalleryRuntime.tsx";
import { ALL_GALLERY_CATEGORY } from "../imageGalleryConfig.js";
import ImageGalleryItem from "./ImageGalleryItem.tsx";
import {
	ImageGalleryDialogs,
	ImageGalleryFooter,
	ImageGalleryGrid,
	ImageGalleryNavigation,
	ImageGallerySearch,
	ImageGalleryStatsAndActions,
} from "./ImageGallerySections.tsx";
import type { ImageGalleryUiController } from "./useImageGalleryUiController.ts";

const SUB_LABELS: Readonly<Record<string, string>> = {
	npc: "NPC",
	players: "Players",
};

function getImageGalleryModalTitle(isSelectionMode: boolean): string {
	return lang.t(isSelectionMode ? "Choose an image" : "Image gallery");
}

function formatBestiaryFolderLabel(
	value: string,
	isBestiaryPath: boolean,
): string {
	const label = lang.t(SUB_LABELS[value] || value);
	return isBestiaryPath ? getSourceFullName(label) : label;
}

function formatImageLocationLabel(label: string): string {
	return String(label || "")
		.split("/")
		.map((part) => getSourceFullName(part))
		.join("/");
}

function ImageGallerySidebar({
	controller,
}: {
	controller: ImageGalleryUiController;
}) {
	const {
		galleryController,
		resetContentScope,
		sourceSizes,
	} = controller;
	const {
		campaigns,
		categories,
		contentScope,
		dragSource,
		dragOverTarget,
		handleDrop,
		selectedSource,
		setDragOverTarget,
		setSelectedSource,
	} = galleryController;
	const isAllSourcesHighlighted = contentScope === "all";
	const dropCategory = categories.find((category) => category.id === dragSource?.category);
	const dropHint = dragSource ? lang.t("Drop in {category}", { category: dropCategory ? lang.t(dropCategory.label) : dragSource.category }) : "";
	const sidebarRef = useRef<HTMLElement>(null);
	useEffect(() => {
		const sidebar = sidebarRef.current;
		if (!sidebar) return;
		const revealSelected = () => {
			const selected = sidebar.querySelector<HTMLElement>('.ImageGallery__sourceButton[aria-pressed="true"]');
			if (!selected) return;
			const container = sidebar.getBoundingClientRect();
			const item = selected.getBoundingClientRect();
			if (item.left < container.left) sidebar.scrollLeft += item.left - container.left;
			else if (item.right > container.right) sidebar.scrollLeft += item.right - container.right;
			if (item.top < container.top) sidebar.scrollTop += item.top - container.top;
			else if (item.bottom > container.bottom) sidebar.scrollTop += item.bottom - container.bottom;
		};
		revealSelected();
		const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(revealSelected);
		observer?.observe(sidebar);
		window.addEventListener("resize", revealSelected);
		return () => {
			observer?.disconnect();
			window.removeEventListener("resize", revealSelected);
		};
	}, [selectedSource, campaigns]);
	return (
		<aside ref={sidebarRef} className="ImageGallery__sidebar">
			<button
				type="button"
				aria-pressed={selectedSource === "general"}
				className={classNames("ImageGallery__sourceButton", {
					is_active: isAllSourcesHighlighted || selectedSource === "general",
					is_drag_over: dragOverTarget?.type === "source" && dragOverTarget.id === "general",
				})}
				onClick={() => {
					resetContentScope();
					setSelectedSource("general");
				}}
				onDragOver={(event) => {
					if (!dragSource || dragSource.slug === "general") return;
					event.preventDefault();
					if (dragOverTarget?.type !== "source" || dragOverTarget.id !== "general") {
						setDragOverTarget({ type: "source", id: "general" });
					}
				}}
				onDragLeave={() => setDragOverTarget(null)}
				onDrop={(event) => {
					if (!dragSource || dragSource.slug === "general") { event.preventDefault(); event.stopPropagation(); return; }
					void handleDrop(event, {
						slug: "general",
						category: dragSource.category,
						subcategory: "",
						readonly: false,
					});
				}}
			>
				<Icon name="database" size={16} />
				<span>{lang.t("General")}</span>
				<span className="ImageGallery__sourceButton__size">
					{dragOverTarget?.type === "source" && dragOverTarget.id === "general" ? dropHint : formatBytes(sourceSizes.general ?? 0)}
				</span>
			</button>
			<div className="ImageGallery__sidebar_divider">{lang.t("Campaigns")}</div>
			{campaigns.map((campaign) => (
				<button
					key={campaign.slug}
					type="button"
					aria-pressed={selectedSource === campaign.slug}
					className={classNames("ImageGallery__sourceButton", {
						is_active: isAllSourcesHighlighted || selectedSource === campaign.slug,
						is_drag_over: dragOverTarget?.type === "source" && dragOverTarget.id === campaign.slug,
					})}
					onClick={() => {
						resetContentScope();
						setSelectedSource(campaign.slug);
					}}
					onDragOver={(event) => {
						if (!dragSource || dragSource.slug === campaign.slug) return;
						event.preventDefault();
						if (dragOverTarget?.type !== "source" || dragOverTarget.id !== campaign.slug) {
							setDragOverTarget({ type: "source", id: campaign.slug });
						}
					}}
					onDragLeave={() => setDragOverTarget(null)}
					onDrop={(event) => {
						if (!dragSource || dragSource.slug === campaign.slug) { event.preventDefault(); event.stopPropagation(); return; }
						void handleDrop(event, {
							slug: campaign.slug,
							category: dragSource.category,
							subcategory: "",
							readonly: false,
						});
					}}
				>
					<Icon name="map" size={16} />
					<span>{campaign.name}</span>
					<span className="ImageGallery__sourceButton__size">
						{dragOverTarget?.type === "source" && dragOverTarget.id === campaign.slug ? dropHint : formatBytes(sourceSizes[campaign.slug] ?? 0)}
					</span>
				</button>
			))}
		</aside>
	);
}

function ImageGalleryTabs({ controller }: { controller: ImageGalleryUiController }) {
	const { galleryController, resetContentScope } = controller;
	const {
		categories,
		contentScope,
		dragSource,
		dragOverTarget,
		handleDrop,
		selectedCat,
		selectedSource,
		setDragOverTarget,
		setSelectedCat,
		setSelectedSub,
	} = galleryController;
	const isAllCategoriesHighlighted =
		contentScope === "source" || contentScope === "all";
	return (
		<header className="ImageGallery__tabs">
			<button type="button" aria-pressed={selectedCat.id === ALL_GALLERY_CATEGORY.id}
				className={classNames("ImageGallery__tabButton", { is_active: isAllCategoriesHighlighted || selectedCat.id === ALL_GALLERY_CATEGORY.id })}
				onClick={() => { resetContentScope(); setSelectedCat(ALL_GALLERY_CATEGORY); setSelectedSub(""); }}
				onDragOver={(event) => event.stopPropagation()}
				onDrop={(event) => { event.preventDefault(); event.stopPropagation(); }}>
				<Icon name="layers" size={14} /><span>{lang.t(ALL_GALLERY_CATEGORY.label)}</span>
			</button>
			{categories.map((category) => (
				<button
					key={category.id}
					type="button"
					aria-pressed={selectedCat.id === category.id}
					className={classNames("ImageGallery__tabButton", {
						is_active: isAllCategoriesHighlighted || selectedCat.id === category.id,
						is_drag_over: dragOverTarget?.type === "cat" && dragOverTarget.id === category.id,
					})}
					onClick={() => {
						resetContentScope();
						setSelectedCat(category);
						setSelectedSub("");
					}}
					onDragOver={(event) => {
						if (!dragSource || (dragSource.slug === selectedSource && dragSource.category === category.id && !dragSource.subcategory)) return;
						event.preventDefault();
						if (dragOverTarget?.type !== "cat" || dragOverTarget.id !== category.id) {
							setDragOverTarget({ type: "cat", id: category.id });
						}
					}}
					onDragLeave={() => setDragOverTarget(null)}
					onDrop={(event) => {
						if (!dragSource || (dragSource.slug === selectedSource && dragSource.category === category.id && !dragSource.subcategory)) { event.preventDefault(); event.stopPropagation(); return; }
						void handleDrop(event, {
							slug: selectedSource,
							category: category.id,
							subcategory: "",
							readonly: false,
						});
					}}
				>
					<Icon name={category.icon as IconName} size={14} />
					<span>{lang.t(category.label)}</span>
				</button>
			))}
		</header>
	);
}

function ImageGalleryToolbar({
	controller,
	onSelect,
}: {
	controller: ImageGalleryUiController;
	onSelect?: (image: ImageAsset | null | undefined) => void;
}) {
	const { galleryController } = controller;
	const selectedImage = galleryController.selectedFilenames.size === 1 && galleryController.selectedSubs.size === 0
		? controller.galleryItems.find((item) => item.type === "image" && galleryController.selectedFilenames.has(getGalleryImageSelectionKey(item.image)))
		: undefined;
	const destination = galleryController.moveFeedback;
	const destinationSource = destination?.slug === "general"
		? lang.t("General")
		: galleryController.campaigns.find((campaign) => campaign.slug === destination?.slug)?.name || destination?.slug;
	const destinationCategory = galleryController.categories.find((category) => category.id === destination?.category);
	const destinationLabel = destination
		? [destinationSource, destinationCategory ? lang.t(destinationCategory.label) : destination.category, destination.subcategory].filter(Boolean).join(" / ")
		: "";
	return (
		<div className="ImageGallery__toolbar">
			<ImageGalleryNavigation
				canNavigateBack={controller.canNavigateBack}
				canNavigateForward={controller.canNavigateForward}
				controller={controller.galleryController}
				formatFolderLabel={formatBestiaryFolderLabel}
				navigateHistory={controller.navigateHistory}
				resetContentScope={controller.resetContentScope}
			/>
			<ImageGallerySearch
				canShowDatabaseTokens={controller.canShowDatabaseTokens}
				controller={controller.galleryController}
			/>
			<ImageGalleryStatsAndActions
				controller={controller.galleryController}
				onOpenMove={controller.openMoveModal}
				onSelect={onSelect && selectedImage?.type === "image" ? () => onSelect(selectedImage.image) : undefined}
				isSelectionMode={Boolean(onSelect)}
			/>
			{destination && <div className="ImageGallery__moveFeedback" role="status">{lang.t("Items moved to {destination}.", { destination: destinationLabel })}</div>}
		</div>
	);
}

function ImageGalleryItems({
	controller,
	onSelect,
}: {
	controller: ImageGalleryUiController;
	onSelect?: (image: ImageAsset | null | undefined) => void;
}) {
	const { requestPrompt } = useImageGalleryRuntime();
	const {
		galleryColumns,
		galleryController,
		galleryItems,
		galleryListRef,
		galleryRowCount,
		galleryViewportRef,
		highlightedImageName,
		openGlobalResultPath,
		resetContentScope,
		setPreviewImage,
	} = controller;
	const renderGalleryItem = (
		item: GalleryPresentationItem,
		itemIndex: number,
	) => (
		<ImageGalleryItem
			controller={galleryController}
			formatFolderLabel={formatBestiaryFolderLabel}
			formatLocationLabel={formatImageLocationLabel}
			highlightedImageName={highlightedImageName}
			item={item}
			itemIndex={itemIndex}
			onOpenGlobalResult={openGlobalResultPath}
			onSelect={onSelect}
			requestPrompt={requestPrompt}
			resetContentScope={resetContentScope}
			setPreviewImage={setPreviewImage}
		/>
	);
	const renderGalleryRow = (rowIndex: number, key: number | string) => {
		const start = rowIndex * galleryColumns;
		const rowItems = galleryItems.slice(start, start + galleryColumns);
		const rowKey = rowItems.map((item) => item.key).join("|") || key;
		return (
			<div
				key={rowKey}
				className="ImageGallery__row"
				style={
					{ "--gallery-columns": galleryColumns } as React.CSSProperties &
						Record<"--gallery-columns", number>
				}
			>
				{rowItems.map((item, index) => (
					<React.Fragment key={item.key}>
						{renderGalleryItem(item, start + index)}
					</React.Fragment>
				))}
			</div>
		);
	};
	return (
		<ImageGalleryGrid
			controller={galleryController}
			viewportRef={galleryViewportRef}
		>
			{(galleryController.loading || galleryRowCount === 0) && (
				<p className="ImageGallery__empty" role="status">
					{galleryController.loading
						? lang.t("Loading...")
						: galleryController.searchQuery.trim()
							? lang.t("No results")
							: lang.t("This folder is empty.")}
				</p>
			)}
			{!galleryController.loading && galleryRowCount > 0 && (
				<ReactList
					ref={galleryListRef}
					itemRenderer={renderGalleryRow}
					length={galleryRowCount}
					threshold={400}
					itemSizeEstimator={() => {
						const row = galleryViewportRef.current?.querySelector(
							".ImageGallery__row",
						);
						return row?.getBoundingClientRect().height || 170;
					}}
					type="uniform"
				/>
			)}
		</ImageGalleryGrid>
	);
}

function ImageGalleryLayout({
	controller,
	onSelect,
}: {
	controller: ImageGalleryUiController;
	onSelect?: (image: ImageAsset | null | undefined) => void;
}) {
	return (
		<div
			className="ImageGallery"
			style={
				{
					"--gallery-item-scale":
						controller.galleryItemSize / GALLERY_ITEM_SIZE_DEFAULT,
				} as React.CSSProperties & Record<"--gallery-item-scale", number>
			}
		>
			<ImageGallerySidebar controller={controller} />
			<main className="ImageGallery__main">
				<ImageGalleryTabs controller={controller} />
				<ImageGalleryToolbar controller={controller} onSelect={onSelect} />
				<ImageGalleryItems controller={controller} onSelect={onSelect} />
				<ImageGalleryFooter
					itemSize={controller.galleryItemSize}
					onChange={controller.setGalleryItemSize}
					onReset={controller.resetGalleryItemSize}
					onStep={controller.stepGalleryItemSize}
					progressPercent={controller.galleryItemSizeProgress}
					scalePercent={controller.galleryItemScalePercent}
				/>
			</main>
		</div>
	);
}

function GalleryDialogs({ controller }: { controller: ImageGalleryUiController }) {
	return <ImageGalleryDialogs
		availableSources={controller.availableSources}
		controller={controller.galleryController}
		displayImages={controller.displayImages}
		isMoveOpen={controller.isMoveModalOpen}
		moveTarget={controller.moveTarget}
		navigatePreview={controller.navigatePreview}
		previewImage={controller.previewImage}
		previewNavigation={controller.previewNavigation}
		setIsMoveOpen={controller.setIsMoveModalOpen}
		setMoveTarget={controller.setMoveTarget}
		setPreviewImage={controller.setPreviewImage}
	/>;
}

export function ImageGalleryEmbeddedView({ controller }: { controller: ImageGalleryUiController }) {
	return <div className="ImageGallery__embedded">
		<ImageGalleryLayout controller={controller} />
		<GalleryDialogs controller={controller} />
	</div>;
}

export function ImageGalleryView({
	controller,
	onClose,
	onSelect,
}: {
	controller: ImageGalleryUiController;
	onClose: () => void;
	onSelect?: (image: ImageAsset | null | undefined) => void;
}) {
	return (
		<Modal
			title={getImageGalleryModalTitle(typeof onSelect === "function")}
			onConfirm={onClose}
			onCancel={onClose}
			showFooter={false}
			type="custom"
		>
			<ImageGalleryLayout controller={controller} onSelect={onSelect} />
			<GalleryDialogs controller={controller} />
		</Modal>
	);
}
