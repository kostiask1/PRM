import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
	type ReactNode,
} from "react";
import {
	ImageDropzone,
	ImageGallery,
	resolveImageAssetLocation,
} from "../../features/images/index.js";
import {
	NoteImagePickerRuntimeProvider,
	type NoteImagePickerRequest,
	type NoteImagePickerRuntime,
} from "../../features/notes/ui/index.js";
import { lang } from "../../shared/lib/index.js";
import { Modal } from "../../shared/ui/index.js";

interface PendingNoteImagePicker {
	request: NoteImagePickerRequest;
	resolve: (url: string | null) => void;
}

export default function NoteImagePickerHost({
	children,
}: {
	children?: ReactNode;
}) {
	const [pending, setPending] = useState<PendingNoteImagePicker | null>(null);
	const pendingRef = useRef<PendingNoteImagePicker | null>(null);
	pendingRef.current = pending;

	const finish = useCallback((url: string | null) => {
		const active = pendingRef.current;
		if (!active) return;
		pendingRef.current = null;
		setPending(null);
		active.resolve(url);
	}, []);

	const pickNoteImage = useCallback<NoteImagePickerRuntime["pickNoteImage"]>(
		(request) =>
			new Promise((resolve) => {
				if (pendingRef.current) {
					pendingRef.current.resolve(null);
				}
				const next: PendingNoteImagePicker = { request, resolve };
				pendingRef.current = next;
				setPending(next);
			}),
		[],
	);

	useEffect(() => {
		return () => {
			if (pendingRef.current) {
				pendingRef.current.resolve(null);
				pendingRef.current = null;
			}
		};
	}, []);

	const runtime = useMemo<NoteImagePickerRuntime>(
		() => ({ pickNoteImage }),
		[pickNoteImage],
	);

	const location = useMemo(() => {
		if (!pending) return null;
		return resolveImageAssetLocation({
			baseOrigin:
				typeof window === "undefined" ? undefined : window.location.origin,
			campaignSlug: pending.request.campaignSlug,
			imageUrl: pending.request.initialImageUrl,
			target: "note",
		});
	}, [pending]);

	const isReplace = pending?.request.mode === "replace";

	return (
		<NoteImagePickerRuntimeProvider runtime={runtime}>
			{children}
			{pending && location && isReplace && (
				<ImageGallery
					isOpen
					onClose={() => finish(null)}
					onSelect={(asset) => finish(asset?.url || null)}
					initialSource={location.source}
					initialCategory={location.category}
					initialSubcategory={location.subcategory}
				/>
			)}
			{pending && location && !isReplace && pending.request.initialFile && (
				<ImageDropzone
					campaignSlug={pending.request.campaignSlug}
					initialSource={location.source}
					initialCategory={location.category}
					initialSubcategory={location.subcategory}
					defaultImageName={pending.request.defaultImageName}
					initialFile={pending.request.initialFile}
					onlyUploadModal
					onCancelPendingFile={() => finish(null)}
					onUploadSuccess={(asset) => finish(asset?.url || null)}
				/>
			)}
			{pending && location && !isReplace && !pending.request.initialFile && (
				<Modal
					title={lang.t("Add image")}
					type="custom"
					className="NoteImagePickerModal"
					showFooter={false}
					onConfirm={() => finish(null)}
					onCancel={() => finish(null)}
				>
					<ImageDropzone
						campaignSlug={pending.request.campaignSlug}
						initialSource={location.source}
						initialCategory={location.category}
						initialSubcategory={location.subcategory}
						defaultImageName={pending.request.defaultImageName}
						onUploadSuccess={(asset) => finish(asset?.url || null)}
					/>
				</Modal>
			)}
		</NoteImagePickerRuntimeProvider>
	);
}
