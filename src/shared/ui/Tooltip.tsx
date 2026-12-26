import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import "../../assets/components/Tooltip.css";
import { classNames } from "../lib/index.js";
import {
	calculateTooltipPosition,
	cancelOtherTooltipTimeouts,
	clampTooltipSideTop,
	closeAllTooltips,
	getActiveTooltipId,
	isAncestorTooltip,
	removeTooltipParent,
	removeTooltipTimeoutController,
	setActiveTooltip,
	setTooltipParent,
	setTooltipTimeoutController,
	subscribeActiveTooltip,
	type TooltipId,
	type TooltipPosition,
} from "./tooltipModel.ts";

const CLOSE_DELAY = 90;

export interface TooltipProps {
	content: ReactNode;
	children: ReactNode;
	delay?: number;
	disabled?: boolean;
	className?: string;
	anchorElement?: Element | null;
	interactive?: boolean;
	openOnClick?: boolean;
}

function containsNode(parent: Node | null, child: Node | null): boolean {
	if (!parent || !child) return false;
	return parent === child || parent.contains(child);
}

function isDraggableListDragging(): boolean {
	return Boolean(
		document.body?.classList.contains("prm_draggable_list_dragging") ||
		document.body?.classList.contains("prm_draggable_list_pressing"),
	);
}


function findParentTooltipId(
	element: HTMLElement | null,
	selfId: TooltipId,
): TooltipId | null {
	if (!element?.parentElement) return null;
	let parent = element.parentElement.closest<HTMLElement>("[data-tooltip-id]");
	while (parent && parent.dataset.tooltipId === selfId) {
		parent =
			parent.parentElement?.closest<HTMLElement>("[data-tooltip-id]") || null;
	}
	return parent?.dataset.tooltipId || null;
}

function matchesHover(element: Element | null): boolean {
	if (!element) return false;
	try {
		return element.matches(":hover");
	} catch {
		return false;
	}
}

function isKeyboardFocused(element: Element | null): boolean {
	if (!element) return false;
	try {
		return element.matches(":focus-visible");
	} catch {
		return false;
	}
}

function isPositionEqual(a: TooltipPosition, b: TooltipPosition): boolean {
	return (
		a.top === b.top &&
		a.left === b.left &&
		a.maxWidth === b.maxWidth &&
		a.ready === b.ready
	);
}

function hasHoveredDescendant(ancestorId: TooltipId): boolean {
	try {
		const hoveredElements = document.querySelectorAll<HTMLElement>(
			"[data-tooltip-id]:hover",
		);
		for (const el of hoveredElements) {
			const id = el.dataset.tooltipId;
			if (id && isAncestorTooltip(ancestorId, id)) {
				return true;
			}
		}
	} catch {
		return false;
	}
	return false;
}

export default function Tooltip({
	content,
	children,
	delay = 160,
	disabled = false,
	className,
	anchorElement = null,
	interactive = false,
	openOnClick = false,
}: TooltipProps) {
	const tooltipIdRef = useRef(`tooltip-${Math.random().toString(36).slice(2)}`);
	const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const parentTooltipIdRef = useRef<TooltipId | null>(null);
	const triggerRef = useRef<HTMLSpanElement | null>(null);
	const triggerActiveRef = useRef(false);
	const tooltipRef = useRef<HTMLDivElement | null>(null);
	const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const [isOpen, setIsOpen] = useState(false);
	const [canAnimatePosition, setCanAnimatePosition] = useState(false);
	const skipNextTransitionRef = useRef(false);
	const scrollRafRef = useRef<number | null>(null);
	const [activeId, setActiveId] = useState<TooltipId | null>(
		getActiveTooltipId(),
	);
	const [position, setPosition] = useState<TooltipPosition>({
		top: 0,
		left: 0,
		ready: false,
	});

	const hasContent = Boolean(content);

	const updatePosition = useCallback(
		(anchor: Element, tooltipEl: HTMLElement) => {
			const triggerRect = anchor.getBoundingClientRect();
			// Measure unconstrained layout dimensions via offsetWidth/offsetHeight so:
			// 1. TooltipPopIn's initial transform: scale(0.97) does not skew measurements.
			// 2. Repeated ResizeObserver passes do not oscillate between constrained and unconstrained widths.
			const prevMaxWidth = tooltipEl.style.maxWidth;
			if (prevMaxWidth) tooltipEl.style.maxWidth = "";
			const naturalWidth = tooltipEl.offsetWidth;
			const naturalHeight = tooltipEl.offsetHeight;
			const naturalRect = {
				left: 0,
				top: 0,
				right: naturalWidth,
				bottom: naturalHeight,
				width: naturalWidth,
				height: naturalHeight,
			};
			let next = calculateTooltipPosition(
				triggerRect,
				naturalRect,
				window.innerWidth,
				window.innerHeight,
			);
			// Recompute vertical side clamping using the actual wrapped height when maxWidth is applied.
			if (next.maxWidth !== undefined) {
				tooltipEl.style.maxWidth = `${next.maxWidth}px`;
				const wrappedHeight = tooltipEl.offsetHeight;
				next = {
					...next,
					top: clampTooltipSideTop(triggerRect, wrappedHeight, window.innerHeight),
				};
			}
			tooltipEl.style.maxWidth = prevMaxWidth;
			setPosition((prev) => (isPositionEqual(prev, next) ? prev : next));
		},
		[],
	);

	const closeTooltip = useCallback(() => {
		triggerActiveRef.current = false;
		if (timerRef.current) {
			clearTimeout(timerRef.current);
			timerRef.current = null;
		}
		if (closeTimerRef.current) {
			clearTimeout(closeTimerRef.current);
			closeTimerRef.current = null;
		}
		if (scrollRafRef.current !== null) {
			cancelAnimationFrame(scrollRafRef.current);
			scrollRafRef.current = null;
		}
		skipNextTransitionRef.current = false;
		setCanAnimatePosition(false);
		setPosition({ top: 0, left: 0, ready: false });
		setIsOpen(false);
		if (getActiveTooltipId() === tooltipIdRef.current) {
			setActiveTooltip(parentTooltipIdRef.current || null);
		}
	}, []);

	const cancelOpenTooltip = useCallback(() => {
		if (timerRef.current) {
			clearTimeout(timerRef.current);
			timerRef.current = null;
		}
	}, []);

	const scheduleCloseTooltip = useCallback(() => {
		if (openOnClick) return;
		triggerActiveRef.current = false;
		if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
		closeTimerRef.current = setTimeout(() => {
			const focused = document.activeElement;
			if (
				isKeyboardFocused(focused) &&
				(containsNode(triggerRef.current, focused) ||
					(interactive && containsNode(tooltipRef.current, focused)))
			) {
				return;
			}
			if (
				matchesHover(triggerRef.current) ||
				(interactive && matchesHover(tooltipRef.current)) ||
				(anchorElement && matchesHover(anchorElement))
			) {
				return;
			}
			if (hasHoveredDescendant(tooltipIdRef.current)) {
				return;
			}
			closeTooltip();
		}, CLOSE_DELAY);
	}, [anchorElement, closeTooltip, interactive, openOnClick]);

	const cancelCloseTooltip = useCallback(() => {
		if (closeTimerRef.current) {
			clearTimeout(closeTimerRef.current);
			closeTimerRef.current = null;
		}
	}, []);

	const showTooltip = useCallback(() => {
		if (!openOnClick) {
			const focused = document.activeElement;
			const stillHovered =
				matchesHover(triggerRef.current) ||
				Boolean(anchorElement && matchesHover(anchorElement));
			const stillFocused =
				isKeyboardFocused(focused) &&
				containsNode(triggerRef.current, focused);
			if (!stillHovered && !stillFocused) {
				triggerActiveRef.current = false;
				timerRef.current = null;
				return;
			}
		}
		const parentId = findParentTooltipId(
			triggerRef.current,
			tooltipIdRef.current,
		);
		parentTooltipIdRef.current = parentId;
		setTooltipParent(tooltipIdRef.current, parentId);
		setCanAnimatePosition(false);
		setPosition((prev) => ({ ...prev, ready: false }));
		setIsOpen(true);
		setActiveTooltip(tooltipIdRef.current);
		timerRef.current = null;
	}, [anchorElement, openOnClick]);

	const openTooltip = useCallback(() => {
		if (disabled || !hasContent || isDraggableListDragging()) return;
		cancelOpenTooltip();
		cancelCloseTooltip();
		cancelOtherTooltipTimeouts(tooltipIdRef.current);
		timerRef.current = setTimeout(() => {
			showTooltip();
		}, delay);
	}, [
		cancelCloseTooltip,
		cancelOpenTooltip,
		delay,
		disabled,
		hasContent,
		showTooltip,
	]);

	const handleTriggerEnter = () => {
		if (openOnClick) return;
		if (isDraggableListDragging()) {
			closeTooltip();
			return;
		}
		triggerActiveRef.current = true;
		cancelOtherTooltipTimeouts(tooltipIdRef.current);
		openTooltip();
	};

	const handleTooltipEnter = () => {
		cancelOtherTooltipTimeouts(tooltipIdRef.current);
		cancelCloseTooltip();
	};

	useEffect(() => {
		if (disabled || !hasContent) closeTooltip();
	}, [closeTooltip, disabled, hasContent]);

	useEffect(() => {
		if (
			!triggerActiveRef.current ||
			isOpen ||
			disabled ||
			!hasContent ||
			isDraggableListDragging()
		)
			return;
		if (timerRef.current) {
			clearTimeout(timerRef.current);
			timerRef.current = null;
		}
		if (closeTimerRef.current) {
			clearTimeout(closeTimerRef.current);
			closeTimerRef.current = null;
		}
		cancelOtherTooltipTimeouts(tooltipIdRef.current);
		timerRef.current = setTimeout(() => {
			showTooltip();
		}, delay);
	}, [content, delay, disabled, hasContent, isOpen, showTooltip]);

	useEffect(() => {
		if (!isOpen) return;
		if (!activeId || activeId === tooltipIdRef.current) return;
		if (isAncestorTooltip(tooltipIdRef.current, activeId)) return;
		closeTooltip();
	}, [activeId, closeTooltip, isOpen]);

	useLayoutEffect(() => {
		const anchor = anchorElement || triggerRef.current;
		if (!isOpen || !anchor || !tooltipRef.current) return;
		updatePosition(anchor, tooltipRef.current);
	}, [isOpen, content, anchorElement, updatePosition]);

	useEffect(() => {
		if (!isOpen || !position.ready) {
			setCanAnimatePosition(false);
			return;
		}
		const raf = requestAnimationFrame(() => {
			setCanAnimatePosition(true);
		});
		return () => cancelAnimationFrame(raf);
	}, [isOpen, position.ready]);

	useEffect(() => {
		if (!isOpen) return;
		const tooltipEl = tooltipRef.current;
		const handleScroll = () => {
			const anchor = anchorElement || triggerRef.current;
			const currentTooltip = tooltipRef.current;
			if (!anchor || !currentTooltip) return;
			if (!openOnClick) {
				const rect = anchor.getBoundingClientRect();
				const isDetachedOrHidden =
					!anchor.isConnected ||
					(rect.width === 0 && rect.height === 0) ||
					rect.bottom < 0 ||
					rect.top > window.innerHeight ||
					rect.right < 0 ||
					rect.left > window.innerWidth;
				if (isDetachedOrHidden) {
					closeTooltip();
					return;
				}
			}
			// Snap immediately during scroll to avoid rubber-band lag
			skipNextTransitionRef.current = true;
			currentTooltip.classList.remove("Tooltip__positioned");
			updatePosition(anchor, currentTooltip);
			if (scrollRafRef.current !== null) cancelAnimationFrame(scrollRafRef.current);
			scrollRafRef.current = requestAnimationFrame(() => {
				scrollRafRef.current = null;
				skipNextTransitionRef.current = false;
				if (tooltipRef.current) {
					tooltipRef.current.classList.add("Tooltip__positioned");
				}
			});
		};

		const handleResize = () => {
			const anchor = anchorElement || triggerRef.current;
			if (!anchor || !tooltipRef.current) return;
			updatePosition(anchor, tooltipRef.current);
		};

		let resizeObserver: ResizeObserver | null = null;
		if (tooltipEl && typeof ResizeObserver === "function") {
			resizeObserver = new ResizeObserver(() => {
				const anchor = anchorElement || triggerRef.current;
				if (!anchor || !tooltipRef.current) return;
				updatePosition(anchor, tooltipRef.current);
			});
			resizeObserver.observe(tooltipEl);
		}

		window.addEventListener("scroll", handleScroll, true);
		window.addEventListener("resize", handleResize);
		return () => {
			window.removeEventListener("scroll", handleScroll, true);
			window.removeEventListener("resize", handleResize);
			resizeObserver?.disconnect();
			if (scrollRafRef.current !== null) {
				cancelAnimationFrame(scrollRafRef.current);
				scrollRafRef.current = null;
			}
		};
	}, [isOpen, anchorElement, closeTooltip, openOnClick, updatePosition]);

	useEffect(() => {
		if (!isOpen) return;
		if (openOnClick) {
			const dismiss = (event: PointerEvent) => {
				if (event.target instanceof Node && !containsNode(triggerRef.current, event.target) && !containsNode(tooltipRef.current, event.target)) closeTooltip();
			};
			document.addEventListener("pointerdown", dismiss, true);
			return () => document.removeEventListener("pointerdown", dismiss, true);
		}
		const handlePointerMove = (event: PointerEvent) => {
			if (isDraggableListDragging()) {
				closeTooltip();
				return;
			}

			const trigger = triggerRef.current;
			const anchor = anchorElement;
			const hoveredElement = document.elementFromPoint(
				event.clientX,
				event.clientY,
			);
			const isOverTrigger = containsNode(trigger, hoveredElement);
			const isOverAnchor = anchor && containsNode(anchor, hoveredElement);
			const isOverTooltip =
				interactive && containsNode(tooltipRef.current, hoveredElement);
			const hoveredTooltipContainer =
				hoveredElement?.closest<HTMLElement>("[data-tooltip-id]");
			const hoveredTooltipId = hoveredTooltipContainer?.dataset.tooltipId;
			const isOverDescendant = hoveredTooltipId
				? isAncestorTooltip(tooltipIdRef.current, hoveredTooltipId)
				: false;

			if (
				!isOverTrigger &&
				!isOverAnchor &&
				!isOverTooltip &&
				!isOverDescendant
			) {
				scheduleCloseTooltip();
			} else {
				cancelCloseTooltip();
			}
		};

		const handlePointerDownOutside = (event: PointerEvent) => {
			if (!(event.target instanceof Node)) return;
			const targetElement =
				event.target instanceof Element ? event.target : event.target.parentElement;
			const isOverTrigger = containsNode(triggerRef.current, event.target);
			const isOverAnchor = anchorElement && containsNode(anchorElement, event.target);
			const isOverTooltip = containsNode(tooltipRef.current, event.target);
			const targetTooltipId =
				targetElement?.closest<HTMLElement>("[data-tooltip-id]")?.dataset.tooltipId;
			const isOverDescendant = targetTooltipId
				? isAncestorTooltip(tooltipIdRef.current, targetTooltipId)
				: false;
			if (!isOverTrigger && !isOverAnchor && !isOverTooltip && !isOverDescendant) {
				closeTooltip();
			}
		};

		const handleVisibilityChange = () => {
			if (document.hidden) closeTooltip();
		};

		const handleWindowBlur = () => {
			closeTooltip();
		};

		const handleDocumentMouseLeave = () => {
			closeTooltip();
		};

		document.addEventListener("pointermove", handlePointerMove, true);
		document.addEventListener("pointerdown", handlePointerDownOutside, true);
		document.addEventListener("visibilitychange", handleVisibilityChange);
		window.addEventListener("blur", handleWindowBlur);
		document.documentElement.addEventListener("mouseleave", handleDocumentMouseLeave);
		return () => {
			document.removeEventListener("pointermove", handlePointerMove, true);
			document.removeEventListener("pointerdown", handlePointerDownOutside, true);
			document.removeEventListener("visibilitychange", handleVisibilityChange);
			window.removeEventListener("blur", handleWindowBlur);
			document.documentElement.removeEventListener("mouseleave", handleDocumentMouseLeave);
		};
	}, [
		anchorElement,
		cancelCloseTooltip,
		closeTooltip,
		interactive,
		openOnClick,
		isOpen,
		scheduleCloseTooltip,
	]);

	useEffect(() => {
		const tooltipId = tooltipIdRef.current;
		const handleDragModeChange = (event: Event) => {
			const dragEvent = event as CustomEvent<{ enabled?: boolean }>;
			if (dragEvent.detail?.enabled) closeAllTooltips();
		};
		window.addEventListener(
			"prm-draggable-list-drag-mode",
			handleDragModeChange,
		);
		return () => {
			window.removeEventListener(
				"prm-draggable-list-drag-mode",
				handleDragModeChange,
			);
			if (timerRef.current) clearTimeout(timerRef.current);
			if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
			removeTooltipParent(tooltipId);
			if (getActiveTooltipId() === tooltipId) {
				setActiveTooltip(parentTooltipIdRef.current || null);
			}
		};
	}, []);

	useEffect(() => {
		const tooltipId = tooltipIdRef.current;
		const unsubscribe = subscribeActiveTooltip(setActiveId);
		setTooltipTimeoutController(tooltipId, {
			cancelOpen: cancelOpenTooltip,
			cancelClose: cancelCloseTooltip,
			close: closeTooltip,
		});
		return () => {
			unsubscribe();
			removeTooltipTimeoutController(tooltipId);
			if (getActiveTooltipId() === tooltipId) {
				setActiveTooltip(parentTooltipIdRef.current || null);
			}
		};
	}, [cancelCloseTooltip, cancelOpenTooltip, closeTooltip]);

	return (
		<>
			<span
				data-tooltip-id={tooltipIdRef.current}
				ref={triggerRef}
				onClickCapture={openOnClick ? () => {
					if (isOpen) closeTooltip();
					else if (!disabled && hasContent && !isDraggableListDragging()) showTooltip();
				} : undefined}
				onMouseEnter={handleTriggerEnter}
				onMouseLeave={scheduleCloseTooltip}
				onBlur={scheduleCloseTooltip}
				onFocus={handleTriggerEnter}
				onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); triggerActiveRef.current = false; closeTooltip(); } }}
				className={classNames("Tooltip__trigger", className)}
			>
				{children}
			</span>
			{isOpen && hasContent
				? createPortal(
						<div
							ref={tooltipRef}
							data-modal-owner={openOnClick ? triggerRef.current?.closest(".Modal__card")?.id : undefined}
							onPointerDown={openOnClick ? (event) => event.stopPropagation() : undefined}
							data-tooltip-id={tooltipIdRef.current}
							className={classNames(
								"Tooltip",
								interactive && "Tooltip__interactive",
								canAnimatePosition && !skipNextTransitionRef.current && "Tooltip__positioned",
							)}
							tabIndex={interactive ? 0 : undefined}
							onMouseEnter={handleTooltipEnter}
							onMouseLeave={scheduleCloseTooltip}
							onFocus={cancelCloseTooltip}
							onBlur={scheduleCloseTooltip}
							onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); triggerActiveRef.current = false; closeTooltip(); } }}
							style={{
								top: `${position.top}px`,
								left: `${position.left}px`,
								maxWidth: position.maxWidth ? `${position.maxWidth}px` : undefined,
								visibility: position.ready ? "visible" : "hidden",
							}}
						>
							{content}
						</div>,
						document.body,
					)
				: null}
		</>
	);
}
