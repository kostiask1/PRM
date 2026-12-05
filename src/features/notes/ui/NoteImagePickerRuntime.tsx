import { createContext, useContext, type ReactNode } from "react";

export type NoteImagePickerMode = "add" | "replace";

export interface NoteImagePickerRequest {
	campaignSlug?: string | null;
	defaultImageName?: string;
	initialImageUrl?: string | null;
	initialFile?: File | null;
	mode?: NoteImagePickerMode;
}

export interface NoteImagePickerRuntime {
	pickNoteImage: (request: NoteImagePickerRequest) => Promise<string | null>;
}

export interface NoteImagePickerRuntimeProviderProps {
	runtime: NoteImagePickerRuntime;
	children?: ReactNode;
}

const NoteImagePickerRuntimeContext =
	createContext<NoteImagePickerRuntime | null>(null);

export function NoteImagePickerRuntimeProvider({
	runtime,
	children,
}: NoteImagePickerRuntimeProviderProps) {
	return (
		<NoteImagePickerRuntimeContext.Provider value={runtime}>
			{children}
		</NoteImagePickerRuntimeContext.Provider>
	);
}

export function useNoteImagePickerRuntime(): NoteImagePickerRuntime | null {
	return useContext(NoteImagePickerRuntimeContext);
}
