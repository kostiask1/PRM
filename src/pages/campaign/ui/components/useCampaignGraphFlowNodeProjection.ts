import {
	useEffect,
	useRef,
	type Dispatch,
	type MutableRefObject,
	type SetStateAction,
} from "react";

import { lang } from "../../../../shared/lib/index.js";
import type { CampaignGraphGroupingMode, CampaignGraphNode } from "../../graph.js";
import type { CampaignGraphPositions } from "../../model/campaignGraphLayout.ts";
import {
	canCenterCampaignGraphNode,
	getCampaignGraphFlowNodePresentation,
	getCampaignGraphFlowProjectionPlan,
	resolveNewCampaignGraphNodeCollisions,
} from "../../model/campaignGraphPresentation.ts";
import { getCurrentCampaignFlowNodeMap } from "./campaignGraphControllerHelpers.ts";
import type { CampaignGraphFlowNode } from "./CampaignGraphNodeCard.tsx";

interface UseCampaignGraphFlowNodeProjectionOptions {
	campaignSlug: string;
	graphNodes: CampaignGraphNode[];
	layoutPositions: CampaignGraphPositions;
	groupingMode: CampaignGraphGroupingMode;
	activeCenterNodeId: string | null;
	selectedNodeId: string | null;
	focusedNodeId: string | null;
	connectedIds: ReadonlySet<string>;
	visibleNodeIds: ReadonlySet<string>;
	canSaveNote: boolean;
	colors: Readonly<Record<string, string>>;
	typeLabels: Readonly<Record<string, string>>;
	onOpen: (node: CampaignGraphNode) => void;
	onCenterNode: (nodeId: string) => void;
	setFlowNodes: Dispatch<SetStateAction<CampaignGraphFlowNode[]>>;
	hasManualPositionsRef: MutableRefObject<boolean>;
}

export function useCampaignGraphFlowNodeProjection({
	campaignSlug,
	graphNodes,
	layoutPositions,
	groupingMode,
	activeCenterNodeId,
	selectedNodeId,
	focusedNodeId,
	connectedIds,
	visibleNodeIds,
	canSaveNote,
	colors,
	typeLabels,
	onOpen,
	onCenterNode,
	setFlowNodes,
	hasManualPositionsRef,
}: UseCampaignGraphFlowNodeProjectionOptions): void {
	const positionedCampaignRef = useRef(campaignSlug);

	useEffect(() => {
		setFlowNodes((currentNodes) => {
			const shouldPreservePositions =
				positionedCampaignRef.current === campaignSlug;
			positionedCampaignRef.current = campaignSlug;
			const projection = getCampaignGraphFlowProjectionPlan(
				currentNodes.map((node) => node.id),
				graphNodes.map((node) => node.id),
				shouldPreservePositions,
				hasManualPositionsRef.current,
			);
			const measuredById = new Map(
				shouldPreservePositions
					? currentNodes
							.filter((node) => node.measured?.width && node.measured?.height)
							.map((node) => [node.id, node.measured] as const)
					: [],
			);
			const currentById = getCurrentCampaignFlowNodeMap(
				currentNodes,
				projection.shouldUseFreshLayout,
			);
			const projectedNodes = graphNodes.map<CampaignGraphFlowNode>((graphNode) => {
				const currentNode = currentById.get(graphNode.id);
				const preservedMeasured = currentNode?.measured ?? measuredById.get(graphNode.id);
				const layoutPosition = layoutPositions[graphNode.id];
				const isCenter =
					groupingMode === "planetary" && activeCenterNodeId === graphNode.id;
				const isGroupAnchor = Boolean(layoutPosition?.isGroupAnchor);
				const canCenter = canCenterCampaignGraphNode(graphNode);
				const presentation = getCampaignGraphFlowNodePresentation({
					graphNode,
					currentNode,
					layoutPosition,
					selectedNodeId,
					focusedNodeId,
					connectedIds,
					visibleNodeIds,
					canSaveNote,
					colors,
					typeLabels,
				});
				return {
					...currentNode,
					id: graphNode.id,
					type: "campaignGraphNode",
					position: presentation.position,
					origin: [0.5, 0.5] as const,
					zIndex: presentation.isSelected ? 4 : isCenter ? 3 : 2,
					initialWidth: presentation.size.width,
					initialHeight: presentation.size.height,
					...(preservedMeasured ? { measured: preservedMeasured } : {}),
					style: { width: presentation.size.width, height: presentation.size.height },
					data: {
						graphNode,
						color: presentation.color,
						typeLabel: lang.t(presentation.typeLabelKey),
						connectionsLabel: lang.t("Connections"),
						isSelected: presentation.isSelected,
						isMuted: presentation.isMuted,
						isCenter,
						isGroupAnchor,
						canOpen: presentation.canOpen,
						onOpen,
						onCenter: canCenter ? onCenterNode : undefined,
						openLabel: lang.t("Open {name}", { name: graphNode.label }),
						centerLabel: isCenter
							? lang.t("Exit planetary view")
							: lang.t("Center {name} in planetary view", {
									name: graphNode.label,
								}),
					},
					hidden: presentation.hidden,
					selected: presentation.isSelected,
					draggable: true,
					selectable: true,
					connectable: false,
					deletable: false,
					focusable: true,
					ariaLabel: `${lang.t(presentation.typeLabelKey)}: ${graphNode.label}`,
					ariaRole: "button",
					className: presentation.className,
				};
			});
			return resolveNewCampaignGraphNodeCollisions(
				projectedNodes,
				projection.currentNodeIds,
				projection.shouldUseFreshLayout,
			);
		});
	}, [
		activeCenterNodeId,
		campaignSlug,
		canSaveNote,
		colors,
		connectedIds,
		focusedNodeId,
		graphNodes,
		groupingMode,
		hasManualPositionsRef,
		layoutPositions,
		onCenterNode,
		onOpen,
		selectedNodeId,
		setFlowNodes,
		typeLabels,
		visibleNodeIds,
	]);
}
