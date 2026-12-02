import type { AiOperation } from "./aiPayloadContracts";

export type ChatWorkspaceSection =
	| "campaign" | "session" | "currentScene" | "currentEncounter"
	| "mentionedEntities" | "characters" | "npcs" | "locations" | "bestiary";

export type ChatToolSchema =
	| { readonly type: "STRING"; readonly enum?: readonly string[] }
	| { readonly type: "NUMBER" | "BOOLEAN" }
	| { readonly type: "ARRAY"; readonly items: ChatToolSchema }
	| {
		readonly type: "OBJECT";
		readonly properties: Readonly<Record<string, ChatToolSchema>>;
		readonly required?: readonly string[];
	};

export interface ChatToolDeclaration {
	readonly name: string;
	readonly description: string;
	readonly parameters: ChatToolSchema;
}

export interface ChatToolCall {
	name: string;
	args: unknown;
}

export type ChatToolResolution =
	| { operation: AiOperation }
	| { section: ChatWorkspaceSection }
	| { searchNotes: { query: string; scope: "campaign" | "session" | "scene" } }
	| { sessionFileName: string };

export function getChatToolDeclarations(bestiaryOnly?: boolean): ChatToolDeclaration[];
export function resolveChatToolCall(call: ChatToolCall, bestiaryOnly?: boolean): ChatToolResolution;
