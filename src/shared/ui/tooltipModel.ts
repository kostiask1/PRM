export type TooltipId = string;
export type TooltipSubscriber = (id: TooltipId | null) => void;

export interface TooltipTimeoutController {
	cancelOpen?: () => void;
	cancelClose?: () => void;
	close?: () => void;
}

export interface TooltipPosition {
	top: number;
	left: number;
	maxWidth?: number;
	ready: boolean;
}

export interface TooltipRect {
	left: number;
	top: number;
	right: number;
	bottom: number;
	width: number;
	height: number;
}

const GAP = 8;
const VIEWPORT_MARGIN = 8;
const MIN_SIDE_WIDTH = 320;

let activeTooltipId: TooltipId | null = null;
const activeSubscribers = new Set<TooltipSubscriber>();
const tooltipParentById = new Map<TooltipId, TooltipId | null>();
const tooltipTimeoutControllers = new Map<
	TooltipId,
	TooltipTimeoutController
>();

export function getActiveTooltipId(): TooltipId | null {
	return activeTooltipId;
}

export function subscribeActiveTooltip(
	listener: TooltipSubscriber,
): () => void {
	activeSubscribers.add(listener);
	return () => {
		activeSubscribers.delete(listener);
	};
}

export function setActiveTooltip(id: TooltipId | null): void {
	activeTooltipId = id || null;
	activeSubscribers.forEach((listener) => listener(activeTooltipId));
}

export function setTooltipParent(
	id: TooltipId,
	parentId: TooltipId | null,
): void {
	tooltipParentById.set(id, parentId);
}

export function removeTooltipParent(id: TooltipId): void {
	tooltipParentById.delete(id);
}

export function isAncestorTooltip(
	ancestorId: TooltipId,
	childId: TooltipId,
): boolean {
	let current = tooltipParentById.get(childId) || null;
	while (current) {
		if (current === ancestorId) return true;
		current = tooltipParentById.get(current) || null;
	}
	return false;
}

export function setTooltipTimeoutController(
	id: TooltipId,
	controller: TooltipTimeoutController,
): void {
	tooltipTimeoutControllers.set(id, controller);
}

export function removeTooltipTimeoutController(id: TooltipId): void {
	tooltipTimeoutControllers.delete(id);
}

export function cancelOtherTooltipTimeouts(exceptId: TooltipId): void {
	tooltipTimeoutControllers.forEach((controllers, id) => {
		if (id === exceptId) return;
		controllers.cancelOpen?.();
		controllers.cancelClose?.();
	});
}

export function closeAllTooltips(): void {
	tooltipTimeoutControllers.forEach((controllers) => {
		controllers.cancelOpen?.();
		controllers.cancelClose?.();
		controllers.close?.();
	});
	setActiveTooltip(null);
}

export function clampTooltipSideTop(
	triggerRect: TooltipRect,
	tooltipHeight: number,
	viewportHeight: number,
): number {
	return Math.max(
		VIEWPORT_MARGIN,
		Math.min(
			triggerRect.top + triggerRect.height / 2 - tooltipHeight / 2,
			viewportHeight - tooltipHeight - VIEWPORT_MARGIN,
		),
	);
}

export function calculateTooltipPosition(
	triggerRect: TooltipRect,
	tooltipRect: TooltipRect,
	viewportWidth: number,
	viewportHeight: number,
): TooltipPosition {
	let left = triggerRect.left + triggerRect.width / 2 - tooltipRect.width / 2;
	left = Math.max(
		VIEWPORT_MARGIN,
		Math.min(left, viewportWidth - tooltipRect.width - VIEWPORT_MARGIN),
	);

	// 1. Prefer below the trigger if it fits vertically
	const bottomCandidate = triggerRect.bottom + GAP;
	if (bottomCandidate + tooltipRect.height <= viewportHeight - VIEWPORT_MARGIN) {
		return { top: bottomCandidate, left, ready: true };
	}

	// 2. Try above the trigger if it fits vertically
	const topCandidate = triggerRect.top - tooltipRect.height - GAP;
	if (topCandidate >= VIEWPORT_MARGIN) {
		return { top: topCandidate, left, ready: true };
	}

	// 3. Try to the side (right or left) when vertical placement would overlap the trigger
	const rightSpace = viewportWidth - VIEWPORT_MARGIN - (triggerRect.right + GAP);
	const leftSpace = triggerRect.left - GAP - VIEWPORT_MARGIN;

	if (rightSpace >= tooltipRect.width || leftSpace >= tooltipRect.width) {
		const useRight =
			rightSpace >= tooltipRect.width &&
			(leftSpace < tooltipRect.width || rightSpace >= leftSpace);
		const sideLeft = useRight
			? triggerRect.right + GAP
			: triggerRect.left - tooltipRect.width - GAP;
		return {
			top: clampTooltipSideTop(triggerRect, tooltipRect.height, viewportHeight),
			left: sideLeft,
			ready: true,
		};
	}

	if (Math.max(rightSpace, leftSpace) >= MIN_SIDE_WIDTH) {
		const useRight = rightSpace >= leftSpace;
		const sideMaxWidth = Math.floor(useRight ? rightSpace : leftSpace);
		const sideLeft = useRight ? triggerRect.right + GAP : VIEWPORT_MARGIN;
		return {
			top: clampTooltipSideTop(triggerRect, tooltipRect.height, viewportHeight),
			left: sideLeft,
			maxWidth: sideMaxWidth,
			ready: true,
		};
	}

	// 4. Fallback: clamp vertically inside the viewport
	const fallbackTop = Math.max(
		VIEWPORT_MARGIN,
		viewportHeight - tooltipRect.height - VIEWPORT_MARGIN,
	);
	return { top: fallbackTop, left, ready: true };
}
