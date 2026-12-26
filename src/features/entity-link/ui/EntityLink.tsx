import {
	type MouseEvent,
	type ReactNode,
	useCallback,
	useContext,
	useMemo,
	useState,
} from "react";

import "../../../assets/components/EntityLink.css";

import { classNames, normalizeExternalUrl, parseUrl } from "../../../shared/lib/index.js";
import {
	EntityLinkContext,
	EntityLinkResolverContext,
	type EntityLinkModalState,
} from "../model/EntityLinkIdentity.ts";
import { openEntityLinkModal } from "../model/entityLinkModalUtils.ts";
import EntityModal from "./EntityModal.tsx";

export interface EntityLinkProps {
	name: string;
	children?: ReactNode;
	className?: string;
	ariaLabel?: string;
}

export default function EntityLink({
	name,
	children,
	className = "",
	ariaLabel,
}: EntityLinkProps) {
	const [modalState, setModalState] =
		useState<EntityLinkModalState | null>(null);
	const currentEntityIdentity = useContext(EntityLinkContext);
	const scopedEntityLinks = useContext(EntityLinkResolverContext);
	const externalUrl = useMemo(() => normalizeExternalUrl(name), [name]);

	const resolvedCampaignSlug = useMemo(
		() => parseUrl().campaign || (scopedEntityLinks ? "bestiary" : null),
		[scopedEntityLinks],
	);

	const handleCloseModal = useCallback(() => setModalState(null), []);

	const handleOpenModal = useCallback(
		async (event: MouseEvent<HTMLAnchorElement>) => {
			event.preventDefault();
			event.stopPropagation();

			await openEntityLinkModal({
				campaignSlug: resolvedCampaignSlug,
				currentEntityIdentity,
				errorMessage: "Failed to open entity link modal",
				modalState,
				name,
				scopedEntityLinks,
				setModalState,
			});
		},
		[
			name,
			resolvedCampaignSlug,
			currentEntityIdentity,
			modalState,
			scopedEntityLinks,
		],
	);

	if (externalUrl) {
		return (
			<a
				href={externalUrl}
				target="_blank"
				rel="noopener noreferrer"
				className={classNames("EntityLink", "EntityLink--external", className)}
				aria-label={ariaLabel}
				title={externalUrl}
				onClick={(event) => event.stopPropagation()}
			>
				{children || name}
			</a>
		);
	}

	return (
		<>
			<a
				href="#"
				className={classNames("EntityLink", className)}
				aria-label={ariaLabel}
				onClick={handleOpenModal}
			>
				{children || name}
			</a>
			<EntityModal
				modalState={modalState}
				onClose={handleCloseModal}
			/>
		</>
	);
}
