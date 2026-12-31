import { useCallback, useEffect, useRef, useState } from "react";

export interface ListScrollVisibilityInput {
	listTop: number;
	listBottom: number;
	listScrollTop: number;
	listScrollHeight: number;
	listClientHeight: number;
	itemTop: number;
	itemBottom: number;
}

export function getScrollTopForVisibleListItem({
	listTop,
	listBottom,
	listScrollTop,
	listScrollHeight,
	listClientHeight,
	itemTop,
	itemBottom,
}: ListScrollVisibilityInput): number | null {
	if (listScrollHeight <= listClientHeight) return null;
	if (itemTop < listTop) {
		return Math.max(0, listScrollTop - (listTop - itemTop));
	}
	if (itemBottom > listBottom) {
		const maxScrollTop = Math.max(0, listScrollHeight - listClientHeight);
		return Math.min(maxScrollTop, listScrollTop + (itemBottom - listBottom));
	}
	return null;
}

function scrollListItemIntoViewIfNeeded(
	listElement: HTMLElement | null | undefined,
	activeIndex: number,
): void {
	if (!listElement || activeIndex < 0) return;
	const listItem = listElement.children[activeIndex];
	if (!(listItem instanceof HTMLElement)) return;
	const listRect = listElement.getBoundingClientRect();
	const itemRect = listItem.getBoundingClientRect();
	const nextScrollTop = getScrollTopForVisibleListItem({
		listTop: listRect.top,
		listBottom: listRect.bottom,
		listScrollTop: listElement.scrollTop,
		listScrollHeight: listElement.scrollHeight,
		listClientHeight: listElement.clientHeight,
		itemTop: itemRect.top,
		itemBottom: itemRect.bottom,
	});
	if (nextScrollTop !== null) {
		listElement.scrollTop = nextScrollTop;
	}
}

export function getActiveScrollItemIndex(
	cardTops: readonly number[],
	thresholdTop: number,
	offset = 24,
): number {
	if (cardTops.length === 0) return -1;
	let activeIndex = 0;
	for (let index = 0; index < cardTops.length; index += 1) {
		if (cardTops[index] <= thresholdTop + offset) {
			activeIndex = index;
		}
	}
	return activeIndex;
}

export interface SmoothScrollOptions {
	durationMs?: number;
	onComplete?: () => void;
}

interface ActiveScrollAnimation {
	rafId: number;
	startTop: number;
	targetTop: number;
	startTime: number;
	durationMs: number;
	cleanup: () => void;
	onComplete?: () => void;
}

const activeScrollAnimations = new WeakMap<HTMLElement, ActiveScrollAnimation>();

export function computeEaseOutCubicScrollTop(
	startTop: number,
	targetTop: number,
	progress: number,
): number {
	const t = Math.max(0, Math.min(1, progress));
	const eased = 1 - (1 - t) ** 3;
	return startTop + (targetTop - startTop) * eased;
}

function resolveScrollContainer(detailContainer: HTMLElement): HTMLElement | null {
	if (
		detailContainer.scrollHeight > detailContainer.clientHeight &&
		/(auto|scroll)/.test(getComputedStyle(detailContainer).overflowY)
	) {
		return detailContainer;
	}
	return (
		detailContainer.closest<HTMLElement>(".Panel__body") ??
		(document.scrollingElement as HTMLElement | null)
	);
}

export function smoothScrollCardIntoView(
	detailContainer: HTMLElement,
	targetCard: HTMLElement | null | undefined,
	options?: SmoothScrollOptions,
): void {
	if (!targetCard) return;
	const scrollContainer = resolveScrollContainer(detailContainer);
	if (!scrollContainer) return;
	const isDocumentScroller =
		scrollContainer === document.scrollingElement ||
		scrollContainer === document.documentElement ||
		scrollContainer === document.body;
	const rawTarget = isDocumentScroller
		? window.scrollY + targetCard.getBoundingClientRect().top
		: scrollContainer.scrollTop +
			(targetCard.getBoundingClientRect().top - scrollContainer.getBoundingClientRect().top);
	const maxScrollTop = Math.max(0, scrollContainer.scrollHeight - scrollContainer.clientHeight);
	const targetTop = Math.max(0, Math.min(maxScrollTop, rawTarget));
	const durationMs = options?.durationMs ?? 240;
	const prefersReducedMotion =
		typeof window !== "undefined" &&
		Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
	const existing = activeScrollAnimations.get(scrollContainer);

	if (prefersReducedMotion || durationMs <= 0 || Math.abs(targetTop - scrollContainer.scrollTop) < 1) {
		if (existing) {
			existing.cleanup();
			activeScrollAnimations.delete(scrollContainer);
		}
		scrollContainer.scrollTop = targetTop;
		options?.onComplete?.();
		return;
	}

	if (existing) {
		existing.startTop = scrollContainer.scrollTop;
		existing.targetTop = targetTop;
		existing.startTime = performance.now();
		existing.durationMs = durationMs;
		existing.onComplete = options?.onComplete;
		return;
	}

	const cancel = () => {
		const current = activeScrollAnimations.get(scrollContainer);
		if (!current) return;
		current.cleanup();
		activeScrollAnimations.delete(scrollContainer);
	};

	const animation: ActiveScrollAnimation = {
		rafId: 0,
		startTop: scrollContainer.scrollTop,
		targetTop,
		startTime: performance.now(),
		durationMs,
		onComplete: options?.onComplete,
		cleanup: () => {
			cancelAnimationFrame(animation.rafId);
			window.removeEventListener("wheel", cancel);
			window.removeEventListener("touchstart", cancel);
			window.removeEventListener("pointerdown", cancel);
		},
	};

	window.addEventListener("wheel", cancel, { passive: true });
	window.addEventListener("touchstart", cancel, { passive: true });
	window.addEventListener("pointerdown", cancel, { passive: true });
	activeScrollAnimations.set(scrollContainer, animation);

	const step = (now: number) => {
		const t = (now - animation.startTime) / animation.durationMs;
		scrollContainer.scrollTop = computeEaseOutCubicScrollTop(
			animation.startTop,
			animation.targetTop,
			t,
		);
		if (t < 1) {
			animation.rafId = requestAnimationFrame(step);
			return;
		}
		animation.cleanup();
		activeScrollAnimations.delete(scrollContainer);
		animation.onComplete?.();
	};

	animation.rafId = requestAnimationFrame(step);
}

export interface ListArrowNavigationInput {
	key?: string;
	ctrlKey?: boolean;
	metaKey?: boolean;
	altKey?: boolean;
	shiftKey?: boolean;
	defaultPrevented?: boolean;
	isBlockedTarget?: boolean;
	hasOpenModal?: boolean;
	currentIndex: number;
	itemCount: number;
}

export function isArrowListNavigationBlockedTarget(
	target: EventTarget | null,
): boolean {
	if (!(target instanceof HTMLElement)) return false;
	return (
		["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) ||
		target.isContentEditable ||
		Boolean(
			target.closest(
				"[contenteditable='true'], [data-list-drag-handle='true'], [role='listbox'], [role='menu'], [role='combobox']",
			),
		)
	);
}

export function getNextListItemIndexFromArrowKey(
	input: ListArrowNavigationInput,
): number | null {
	if (
		input.defaultPrevented ||
		input.isBlockedTarget ||
		input.hasOpenModal ||
		input.ctrlKey ||
		input.metaKey ||
		input.altKey ||
		input.shiftKey ||
		input.itemCount <= 1
	) {
		return null;
	}
	const direction =
		input.key === "ArrowDown" ? 1 : input.key === "ArrowUp" ? -1 : 0;
	if (direction === 0) return null;
	const safeIndex =
		input.currentIndex >= 0 && input.currentIndex < input.itemCount
			? input.currentIndex
			: 0;
	return (safeIndex + direction + input.itemCount) % input.itemCount;
}

export interface UseListArrowNavigationOptions<T> {
	items: readonly T[];
	selectedIndex: number;
	containerRef?: { readonly current: HTMLElement | null } | null;
	onSelectIndex: (index: number, item: T) => void;
	scrollItemIntoView?: (index: number, container: HTMLElement) => void;
}

export function useListArrowNavigation<T>(
	options: UseListArrowNavigationOptions<T>,
): void {
	const { containerRef } = options;
	const optionsRef = useRef(options);
	optionsRef.current = options;
	useEffect(() => {
		if (!containerRef) return undefined;
		const handleKeyDown = (event: KeyboardEvent) => {
			const container = containerRef.current;
			const current = optionsRef.current;
			if (!container || current.items.length <= 1 || container.getClientRects().length === 0) return;
			const nextIndex = getNextListItemIndexFromArrowKey({
				key: event.key,
				ctrlKey: event.ctrlKey,
				metaKey: event.metaKey,
				altKey: event.altKey,
				shiftKey: event.shiftKey,
				defaultPrevented: event.defaultPrevented,
				isBlockedTarget: isArrowListNavigationBlockedTarget(event.target),
				hasOpenModal: Boolean(document.querySelector(".Modal__overlay")),
				currentIndex: current.selectedIndex,
				itemCount: current.items.length,
			});
			if (nextIndex === null) return;
			event.preventDefault();
			current.onSelectIndex(nextIndex, current.items[nextIndex]);
			current.scrollItemIntoView?.(nextIndex, container);
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [containerRef]);
}

export function useHashItemSelection<T>(
	items: readonly T[],
	getKey: (item: T, index: number) => string,
	matchesHash: (item: T, hash: string) => boolean,
	matchesPreviousKey?: (item: T, key: string) => boolean,
	selectionRequest?: { id: string | number } | null,
	detailRef?: { readonly current: HTMLElement | null } | null,
) {
	const [selectedKey, setSelectedKey] = useState<string | null>(null);
	const [hash, setHash] = useState(() => typeof window === "undefined" ? "" : window.location.hash);
	const appliedHash = useRef("");
	const manualSelectUntilRef = useRef(0);
	const itemsRef = useRef(items);
	const getKeyRef = useRef(getKey);
	itemsRef.current = items;
	getKeyRef.current = getKey;
	const selectKey = useCallback((key: string | null) => {
		manualSelectUntilRef.current = Date.now() + 1000;
		setSelectedKey(key);
	}, []);
	useEffect(() => { if (selectionRequest) setSelectedKey(String(selectionRequest.id)); }, [selectionRequest]);
	useEffect(() => {
		const update = () => setHash(window.location.hash);
		window.addEventListener("hashchange", update);
		return () => window.removeEventListener("hashchange", update);
	}, []);
	useEffect(() => {
		if (!hash) { appliedHash.current = ""; return; }
		if (appliedHash.current === hash) return;
		const index = items.findIndex((item) => matchesHash(item, hash));
		if (index < 0) return;
		appliedHash.current = hash;
		setSelectedKey(getKey(items[index], index));
	}, [hash, items, getKey, matchesHash]);
	useEffect(() => {
		if (selectedKey !== null || selectionRequest || items.length === 0) return;
		if (hash && items.some((item) => matchesHash(item, hash))) return;
		setSelectedKey(getKey(items[0], 0));
	}, [items, getKey, hash, matchesHash, selectedKey, selectionRequest]);
	const selectedIndex = items.findIndex((item, index) => selectedKey !== null && (getKey(item, index) === selectedKey || matchesPreviousKey?.(item, selectedKey)));
	const selected = items[selectedIndex < 0 ? 0 : selectedIndex];
	useListArrowNavigation({
		items,
		selectedIndex,
		containerRef: detailRef,
		onSelectIndex: (nextIndex, item) => {
			selectKey(getKeyRef.current(item, nextIndex));
		},
		scrollItemIntoView: (nextIndex, container) => {
			const cards = Array.from(container.children).filter(
				(child): child is HTMLElement => child instanceof HTMLElement,
			);
			smoothScrollCardIntoView(container, cards[nextIndex]);
			const listSibling = container.parentElement?.querySelector<HTMLElement>(
				".CampaignEntitySection__list, .CampaignNotesSection__list",
			);
			scrollListItemIntoViewIfNeeded(listSibling, nextIndex);
		},
	});
	useEffect(() => {
		if (selectedIndex < 0 || selectedKey === null) return;
		const currentKey = getKey(items[selectedIndex], selectedIndex);
		if (currentKey !== selectedKey) setSelectedKey(currentKey);
	}, [items, getKey, selectedIndex, selectedKey]);
	useEffect(() => {
		if (!detailRef) return undefined;
		const handleScroll = (event: Event) => {
			if (Date.now() < manualSelectUntilRef.current) return;
			const container = detailRef.current;
			const currentItems = itemsRef.current;
			if (!container || currentItems.length === 0 || container.getClientRects().length === 0) return;
			if (event.target instanceof Node && event.target !== document && !event.target.contains(container)) return;
			const cards = Array.from(container.children).filter(
				(child): child is HTMLElement => child instanceof HTMLElement,
			);
			if (cards.length === 0) return;
			const listSibling = container.parentElement?.querySelector<HTMLElement>(
				".CampaignEntitySection__list, .CampaignNotesSection__list",
			);
			const scrollParent = event.target === container
				? container
				: container.closest<HTMLElement>(".Panel__body");
			const isBottom = scrollParent
				? scrollParent.scrollTop + scrollParent.clientHeight >= scrollParent.scrollHeight - 24
				: typeof window !== "undefined" && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 24;
			const thresholdTop = Math.max(
				container.getBoundingClientRect().top,
				listSibling ? listSibling.getBoundingClientRect().top : -Infinity,
				scrollParent && scrollParent !== container
					? scrollParent.getBoundingClientRect().top + 48
					: -Infinity,
			);
			const activeIndex = isBottom
				? cards.length - 1
				: getActiveScrollItemIndex(
					cards.map((card) => card.getBoundingClientRect().top),
					thresholdTop,
					24,
				);
			if (activeIndex >= 0 && activeIndex < currentItems.length) {
				const nextKey = getKeyRef.current(currentItems[activeIndex], activeIndex);
				setSelectedKey((prev) => (prev === nextKey ? prev : nextKey));
				scrollListItemIntoViewIfNeeded(listSibling, activeIndex);
			}
		};
		window.addEventListener("scroll", handleScroll, { capture: true, passive: true });
		return () => window.removeEventListener("scroll", handleScroll, { capture: true });
	}, [detailRef]);
	return { selected, setSelectedKey: selectKey };
}
