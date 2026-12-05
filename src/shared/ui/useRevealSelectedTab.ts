import { useEffect, useRef } from "react";

function shouldUseReducedMotion(): boolean {
	if (typeof document !== "undefined") {
		const rootDataset = document.documentElement?.dataset;
		if (rootDataset?.motion === "reduced" || rootDataset?.powerSave === "active") {
			return true;
		}
	}
	if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
		return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
	}
	return false;
}

export function useRevealSelectedTab(value: string) {
	const tabsRef = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const container = tabsRef.current;
		if (!container) return;
		const reveal = (allowSmooth: boolean) => {
			const selected = container.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]');
			if (!selected) return;
			const bounds = container.getBoundingClientRect();
			const tabBounds = selected.getBoundingClientRect();
			let nextLeft: number | null = null;
			if (tabBounds.left < bounds.left) {
				nextLeft = container.scrollLeft + (tabBounds.left - bounds.left);
			} else if (tabBounds.right > bounds.right) {
				nextLeft = container.scrollLeft + (tabBounds.right - bounds.right);
			}
			if (nextLeft === null) return;
			const left = Math.max(0, nextLeft);
			const behavior: ScrollBehavior = !allowSmooth || shouldUseReducedMotion() ? "auto" : "smooth";
			if (typeof container.scrollTo === "function") {
				container.scrollTo({ left, behavior });
			} else {
				container.scrollLeft = left;
			}
		};
		reveal(true);
		if (typeof ResizeObserver === "undefined") return;
		let lastWidth = container.clientWidth;
		const observer = new ResizeObserver(() => {
			if (container.clientWidth === lastWidth) return;
			lastWidth = container.clientWidth;
			reveal(false);
		});
		observer.observe(container);
		return () => observer.disconnect();
	}, [value]);
	return tabsRef;
}
