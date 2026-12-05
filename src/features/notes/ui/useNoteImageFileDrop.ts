import {
	useCallback,
	useEffect,
	useRef,
	useState,
	type DragEvent,
} from "react";
import {
	extractFirstDroppedNoteImageFile,
	hasDraggedNoteImageCandidate,
} from "../model.ts";

export interface UseNoteImageFileDropOptions {
	enabled: boolean;
	onDropFile: (file: File) => void | Promise<void>;
}

export function useNoteImageFileDrop({
	enabled,
	onDropFile,
}: UseNoteImageFileDropOptions) {
	const [isFileDragActive, setIsFileDragActive] = useState(false);
	const dragDepthRef = useRef(0);

	const resetFileDrag = useCallback(() => {
		dragDepthRef.current = 0;
		setIsFileDragActive(false);
	}, []);

	useEffect(() => {
		if (!enabled) {
			resetFileDrag();
		}
	}, [enabled, resetFileDrag]);

	useEffect(() => {
		const handleWindowDragReset = () => {
			resetFileDrag();
		};
		window.addEventListener("dragend", handleWindowDragReset);
		window.addEventListener("drop", handleWindowDragReset);
		window.addEventListener("blur", handleWindowDragReset);
		return () => {
			window.removeEventListener("dragend", handleWindowDragReset);
			window.removeEventListener("drop", handleWindowDragReset);
			window.removeEventListener("blur", handleWindowDragReset);
		};
	}, [resetFileDrag]);

	const onDragEnter = useCallback(
		(event: DragEvent<HTMLElement>) => {
			if (!enabled || !hasDraggedNoteImageCandidate(event.dataTransfer)) return;
			event.preventDefault();
			event.stopPropagation();
			dragDepthRef.current += 1;
			setIsFileDragActive(true);
		},
		[enabled],
	);

	const onDragOver = useCallback(
		(event: DragEvent<HTMLElement>) => {
			if (!enabled || !hasDraggedNoteImageCandidate(event.dataTransfer)) return;
			event.preventDefault();
			event.stopPropagation();
			if (event.dataTransfer) {
				event.dataTransfer.dropEffect = "copy";
			}
			if (dragDepthRef.current === 0) {
				dragDepthRef.current = 1;
			}
			setIsFileDragActive(true);
		},
		[enabled],
	);

	const onDragLeave = useCallback(
		(event: DragEvent<HTMLElement>) => {
			if (
				!hasDraggedNoteImageCandidate(event.dataTransfer) &&
				dragDepthRef.current === 0
			) {
				return;
			}
			event.preventDefault();
			event.stopPropagation();
			const related = event.relatedTarget as Node | null;
			if (related && !event.currentTarget.contains(related)) {
				resetFileDrag();
				return;
			}
			dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
			if (dragDepthRef.current === 0) {
				setIsFileDragActive(false);
			}
		},
		[resetFileDrag],
	);

	const onDrop = useCallback(
		(event: DragEvent<HTMLElement>) => {
			const file = extractFirstDroppedNoteImageFile(event.dataTransfer);
			const hasCandidate = hasDraggedNoteImageCandidate(event.dataTransfer);
			resetFileDrag();
			if (!enabled || (!hasCandidate && !file)) return;
			event.preventDefault();
			event.stopPropagation();
			if (file) {
				void onDropFile(file);
			}
		},
		[enabled, onDropFile, resetFileDrag],
	);

	return {
		isFileDragActive,
		dropTargetProps: {
			onDragEnter,
			onDragOver,
			onDragLeave,
			onDrop,
		},
	};
}
