import { normalizeWebEmbedUrl } from "../../../shared/encounterBoard.ts";

export interface WebEmbedCheckResult {
	embeddable: boolean;
	url?: string;
	status?: number;
	code?: "invalid_url" | "blocked_by_headers" | "unreachable";
	header?: string;
	detail?: string;
}

type HeaderSource = Headers | Record<string, string | undefined>;

function getHeader(headers: HeaderSource, name: string): string {
	if (typeof (headers as Headers).get === "function") {
		return (headers as Headers).get(name) ?? "";
	}
	const target = name.toLowerCase();
	for (const [key, value] of Object.entries(headers)) {
		if (key.toLowerCase() === target && typeof value === "string") {
			return value;
		}
	}
	return "";
}

function safeOrigin(value?: string): string {
	if (!value) return "";
	try {
		return new URL(value).origin;
	} catch {
		return "";
	}
}

function matchesCspSource(token: string, targetOrigin: string, reqOrigin: string): boolean {
	if (token === "*") return true;
	if (token === "'self'") return Boolean(reqOrigin && reqOrigin === targetOrigin);
	if (/^[a-z][a-z0-9+.-]*:$/i.test(token)) {
		return Boolean(reqOrigin && reqOrigin.toLowerCase().startsWith(token.toLowerCase()));
	}
	if (!reqOrigin) return false;
	let reqParsed: URL;
	try {
		reqParsed = new URL(reqOrigin);
	} catch {
		return false;
	}
	const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(token);
	const rawScheme = hasScheme ? token.slice(0, token.indexOf("://")).toLowerCase() : "";
	if (rawScheme && `${rawScheme}:` !== reqParsed.protocol.toLowerCase()) return false;

	const rest = hasScheme ? token.slice(token.indexOf("://") + 3) : token;
	const authority = rest.split(/[/?#]/, 1)[0] ?? "";
	if (!authority) return false;

	const portMatch = authority.match(/^(.*):(\d+|\*)$/);
	const hostPattern = (portMatch ? portMatch[1] : authority).toLowerCase();
	const portPattern = portMatch ? portMatch[2] : "";

	const reqHost = reqParsed.hostname.toLowerCase();
	if (hostPattern.startsWith("*.")) {
		const baseDomain = hostPattern.slice(2);
		if (!baseDomain || (reqHost !== baseDomain && !reqHost.endsWith(`.${baseDomain}`))) {
			return false;
		}
	} else if (reqHost !== hostPattern) {
		return false;
	}

	if (portPattern === "*") return true;
	if (portPattern) {
		const reqPort =
			reqParsed.port || (reqParsed.protocol === "https:" ? "443" : reqParsed.protocol === "http:" ? "80" : "");
		return reqPort === portPattern;
	}
	if (hasScheme) {
		const defaultPort = rawScheme === "https" ? "443" : rawScheme === "http" ? "80" : "";
		const reqPort = reqParsed.port || defaultPort;
		return reqPort === defaultPort;
	}
	return true;
}

export function analyzeEmbedHeaders(input: {
	status: number;
	headers: HeaderSource;
	targetUrl: string;
	requestOrigin?: string;
}): WebEmbedCheckResult {
	const { status, headers, targetUrl, requestOrigin } = input;
	const targetOrigin = safeOrigin(targetUrl);
	const reqOrigin = safeOrigin(requestOrigin);

	const cspHeader = getHeader(headers, "content-security-policy");
	if (cspHeader) {
		const policies = cspHeader.split(",");
		let sawFrameAncestors = false;
		for (const policy of policies) {
			const directives = policy.split(";");
			for (const rawDirective of directives) {
				const directive = rawDirective.trim();
				if (!/^frame-ancestors(?:\s|$)/i.test(directive)) continue;
				sawFrameAncestors = true;
				const tokens = directive
					.replace(/^frame-ancestors\s*/i, "")
					.trim()
					.split(/\s+/)
					.map((t) => t.toLowerCase())
					.filter(Boolean);
				if (tokens.length === 0 || tokens.includes("'none'")) {
					return {
						embeddable: false,
						url: targetUrl,
						status,
						code: "blocked_by_headers",
						header: "Content-Security-Policy: frame-ancestors 'none'",
					};
				}
				const allowed = tokens.some((token) => matchesCspSource(token, targetOrigin, reqOrigin));
				if (!allowed) {
					return {
						embeddable: false,
						url: targetUrl,
						status,
						code: "blocked_by_headers",
						header: `Content-Security-Policy: ${directive}`,
					};
				}
			}
		}
		if (sawFrameAncestors) {
			return { embeddable: true, url: targetUrl, status };
		}
	}

	const rawXfo = getHeader(headers, "x-frame-options").trim();
	if (rawXfo) {
		const xfo = rawXfo.toUpperCase();
		if (xfo === "DENY") {
			return {
				embeddable: false,
				url: targetUrl,
				status,
				code: "blocked_by_headers",
				header: "X-Frame-Options: DENY",
			};
		}
		if (xfo === "SAMEORIGIN") {
			if (!reqOrigin || targetOrigin !== reqOrigin) {
				return {
					embeddable: false,
					url: targetUrl,
					status,
					code: "blocked_by_headers",
					header: "X-Frame-Options: SAMEORIGIN",
				};
			}
		} else if (xfo.startsWith("ALLOW-FROM ")) {
			const allowOrigin = safeOrigin(rawXfo.slice("ALLOW-FROM ".length).trim());
			if (!reqOrigin || !allowOrigin || reqOrigin !== allowOrigin) {
				return {
					embeddable: false,
					url: targetUrl,
					status,
					code: "blocked_by_headers",
					header: `X-Frame-Options: ${rawXfo}`,
				};
			}
		}
	}

	return { embeddable: true, url: targetUrl, status };
}

const CHECK_HEADERS = {
	"User-Agent":
		"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
	Accept: "text/html,application/xhtml+xml,*/*;q=0.8",
};

export async function checkWebEmbedUrl(
	rawUrl: unknown,
	requestOrigin?: string,
): Promise<WebEmbedCheckResult> {
	const url = normalizeWebEmbedUrl(rawUrl);
	if (!url) {
		return { embeddable: false, code: "invalid_url" };
	}
	try {
		let res = await fetch(url, {
			method: "HEAD",
			redirect: "follow",
			signal: AbortSignal.timeout(5000),
			headers: CHECK_HEADERS,
		});
		if (res.status === 405 || res.status === 501) {
			void res.body?.cancel();
			res = await fetch(url, {
				method: "GET",
				redirect: "follow",
				signal: AbortSignal.timeout(5000),
				headers: CHECK_HEADERS,
			});
			void res.body?.cancel();
		}
		return analyzeEmbedHeaders({
			status: res.status,
			headers: res.headers,
			targetUrl: res.url || url,
			requestOrigin,
		});
	} catch (error) {
		const err = error as { cause?: { code?: unknown }; name?: unknown; message?: unknown } | null;
		const detail = String(err?.cause?.code || err?.name || err?.message || "Network error");
		return { embeddable: false, url, code: "unreachable", detail };
	}
}
