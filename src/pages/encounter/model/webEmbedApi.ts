import { request } from "../../../shared/api/index.ts";

export interface WebEmbedCheckResult {
	embeddable: boolean;
	url?: string;
	status?: number;
	code?: "invalid_url" | "blocked_by_headers" | "unreachable";
	header?: string;
	detail?: string;
}

export function checkWebEmbed(
	url: string,
	signal?: AbortSignal,
): Promise<WebEmbedCheckResult | null> {
	return request<WebEmbedCheckResult>(
		`/web-embed/check?url=${encodeURIComponent(url)}`,
		{ signal },
	);
}
