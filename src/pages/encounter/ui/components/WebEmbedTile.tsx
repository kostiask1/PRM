import { useEffect, useState, type FormEvent } from "react";
import { Input } from "../../../../features/editor/ui/index.js";
import { isAbortError } from "../../../../shared/api/index.ts";
import { lang } from "../../../../shared/lib/index.js";
import { Icon, Tooltip } from "../../../../shared/ui/index.js";
import { getWebEmbedDisplayName, normalizeWebEmbedUrl } from "../../model/board.ts";
import { checkWebEmbed, type WebEmbedCheckResult } from "../../model/webEmbedApi.ts";

export interface WebEmbedTileProps {
	name: string;
	url: string;
	locked: boolean;
	interactionDisabled: boolean;
	onChange: (next: { name: string; url: string }) => void;
}

const IFRAME_INFO_TEXT =
	"Some websites forbid embedding in an iframe via security headers. If a site refuses to connect, you can open it in a new tab from the panel bar.";

export function WebEmbedTile({
	name,
	url,
	locked,
	interactionDisabled,
	onChange,
}: WebEmbedTileProps) {
	const safeUrl = normalizeWebEmbedUrl(url);
	const displayTitle =
		name.trim() || (safeUrl ? getWebEmbedDisplayName(safeUrl) : lang.t("Web page"));
	const [reloadKey, setReloadKey] = useState(0);
	const [editing, setEditing] = useState(false);
	const [draftUrl, setDraftUrl] = useState(url);
	const [draftName, setDraftName] = useState(name);
	const [error, setError] = useState("");
	const [checkState, setCheckState] = useState<"checking" | "ok" | "error">(
		safeUrl ? "checking" : "error",
	);
	const [checkResult, setCheckResult] = useState<WebEmbedCheckResult | null>(null);
	const [forceEmbed, setForceEmbed] = useState(false);

	useEffect(() => {
		if (locked && editing) {
			setEditing(false);
			setError("");
		}
	}, [locked, editing]);

	useEffect(() => {
		setForceEmbed(false);
		if (!safeUrl) {
			setCheckState("error");
			setCheckResult(null);
			return;
		}
		const controller = new AbortController();
		setCheckState("checking");
		setCheckResult(null);
		checkWebEmbed(safeUrl, controller.signal)
			.then((result) => {
				if (controller.signal.aborted) return;
				if (result && result.embeddable === false) {
					setCheckResult(result);
					setCheckState("error");
				} else {
					setCheckResult(result ?? null);
					setCheckState("ok");
				}
			})
			.catch((err) => {
				if (controller.signal.aborted || isAbortError(err)) return;
				setCheckResult(null);
				setCheckState("ok");
			});
		return () => controller.abort();
	}, [safeUrl, reloadKey]);

	function startEdit() {
		setDraftUrl(safeUrl || url);
		setDraftName(name);
		setError("");
		setEditing(true);
	}

	function cancelEdit() {
		setEditing(false);
		setError("");
	}

	function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const normalized = normalizeWebEmbedUrl(draftUrl);
		if (!normalized) {
			setError(lang.t("Enter a valid http:// or https:// URL."));
			return;
		}
		const oldHost = safeUrl ? getWebEmbedDisplayName(safeUrl) : "";
		const trimmedName = draftName.trim();
		const nextName =
			trimmedName && trimmedName !== oldHost
				? trimmedName
				: getWebEmbedDisplayName(normalized);
		onChange({ name: nextName, url: normalized });
		setEditing(false);
		setError("");
	}

	const errorTitle =
		checkResult?.code === "blocked_by_headers"
			? lang.t("Site blocks embedding")
			: checkResult?.code === "unreachable"
				? lang.t("Failed to load page")
				: lang.t("Could not display page");

	const errorDetail =
		checkResult?.code === "blocked_by_headers"
			? lang.t(
					"This website forbids displaying inside an iframe ({header}), so the browser blocks it.",
					{ header: checkResult.header || "X-Frame-Options / CSP" },
				)
			: checkResult?.code === "unreachable"
				? lang.t("Could not reach the page ({detail}).", {
						detail: checkResult.detail || lang.t("Network error"),
					})
				: lang.t("Enter a valid http:// or https:// URL.");

	return (
		<div className="EncounterBoard__web">
			<div className={"EncounterBoard__webBar" + (!locked ? " is_unlocked" : "")}>
				{editing && !locked ? (
					<form className="EncounterBoard__webEditForm" noValidate onSubmit={handleSubmit}>
						<Input
							autoFocus
							type="text"
							inputMode="url"
							className="EncounterBoard__webUrlInput"
							placeholder="https://..."
							aria-label={lang.t("Page URL")}
							value={draftUrl}
							onChange={(e) => {
								setDraftUrl(e.target.value);
								if (error) setError("");
							}}
							onKeyDown={(e) => {
								if (e.key === "Escape") {
									e.preventDefault();
									cancelEdit();
								}
							}}
						/>
						<button
							type="submit"
							className="EncounterBoard__webActionBtn"
							aria-label={lang.t("Save")}
						>
							<Tooltip content={lang.t("Save")} delay={500}>
								<Icon name="check" size={13} />
							</Tooltip>
						</button>
						<button
							type="button"
							className="EncounterBoard__webActionBtn"
							aria-label={lang.t("Cancel")}
							onClick={cancelEdit}
						>
							<Tooltip content={lang.t("Cancel")} delay={500}>
								<Icon name="x" size={13} />
							</Tooltip>
						</button>
						{error && (
							<div role="alert" className="EncounterBoard__webError">
								{error}
							</div>
						)}
					</form>
				) : (
					<>
						<div className="EncounterBoard__webTitle" title={safeUrl ?? ""}>
							<Icon name="globe" size={14} />
							<span>{displayTitle}</span>
						</div>
						<div className="EncounterBoard__webActions">
							<Tooltip content={lang.t(IFRAME_INFO_TEXT)} delay={200}>
								<span
									className="EncounterBoard__webActionBtn is_info"
									tabIndex={0}
									aria-label={lang.t(IFRAME_INFO_TEXT)}
								>
									<Icon name="help" size={13} />
								</span>
							</Tooltip>
							{!locked && (
								<button
									type="button"
									className="EncounterBoard__webActionBtn"
									aria-label={lang.t("Edit URL")}
									onClick={startEdit}
								>
									<Tooltip content={lang.t("Edit URL")} delay={500}>
										<Icon name="edit" size={13} />
									</Tooltip>
								</button>
							)}
							{safeUrl && (
								<>
									<button
										type="button"
										className="EncounterBoard__webActionBtn"
										aria-label={lang.t("Reload page")}
										onClick={() => setReloadKey((k) => k + 1)}
									>
										<Tooltip content={lang.t("Reload page")} delay={500}>
											<Icon name="retry" size={13} />
										</Tooltip>
									</button>
									<a
										className="EncounterBoard__webActionLink"
										href={safeUrl}
										target="_blank"
										rel="noopener noreferrer"
										aria-label={lang.t("Open in new tab")}
									>
										<Tooltip content={lang.t("Open in new tab")} delay={500}>
											<Icon name="export" size={13} />
										</Tooltip>
									</a>
								</>
							)}
						</div>
					</>
				)}
			</div>
			<div className="EncounterBoard__webViewport">
				{!safeUrl ? (
					<div className="EncounterBoard__webEmpty">
						<span>{lang.t("Enter a valid http:// or https:// URL.")}</span>
						{!locked && (
							<button
								type="button"
								className="EncounterBoard__webEmptyButton"
								onClick={startEdit}
							>
								{lang.t("Edit URL")}
							</button>
						)}
					</div>
				) : checkState === "checking" ? (
					<div className="EncounterBoard__webStatus">{lang.t("Checking page...")}</div>
				) : checkState === "error" && !forceEmbed ? (
					<div role="alert" className="EncounterBoard__webErrorState">
						<div className="EncounterBoard__webErrorTitle">{errorTitle}</div>
						<p className="EncounterBoard__webErrorDetail">{errorDetail}</p>
						<div className="EncounterBoard__webErrorActions">
							<a
								className="EncounterBoard__webPrimaryLink"
								href={safeUrl}
								target="_blank"
								rel="noopener noreferrer"
							>
								{lang.t("Open in new tab")}
							</a>
							{!locked && (
								<button
									type="button"
									className="EncounterBoard__webSecondaryBtn"
									onClick={startEdit}
								>
									{lang.t("Edit URL")}
								</button>
							)}
							<button
								type="button"
								className="EncounterBoard__webSecondaryBtn"
								onClick={() => setReloadKey((k) => k + 1)}
							>
								{lang.t("Retry")}
							</button>
							{checkResult?.code === "blocked_by_headers" && (
								<button
									type="button"
									className="EncounterBoard__webSecondaryBtn"
									onClick={() => setForceEmbed(true)}
								>
									{lang.t("Try showing anyway")}
								</button>
							)}
						</div>
					</div>
				) : (
					<iframe
						key={`${safeUrl}:${reloadKey}`}
						className={
							"EncounterBoard__webFrame" +
							(interactionDisabled ? " is_dragShielded" : "")
						}
						src={safeUrl}
						title={displayTitle}
						loading="lazy"
						referrerPolicy="strict-origin-when-cross-origin"
						allow="fullscreen; clipboard-read; clipboard-write"
						allowFullScreen
					/>
				)}
			</div>
		</div>
	);
}
