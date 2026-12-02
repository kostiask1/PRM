import { useRef } from "react";

import {
	layoutCampaignGraph,
	type CampaignGraphEdge,
	type CampaignGraphLayoutOptions,
	type CampaignGraphNode,
	type CampaignGraphPositions,
} from "../../graph.js";

function getGraphTopologyKey(
	nodes: CampaignGraphNode[],
	edges: CampaignGraphEdge[],
	layoutOptions?: CampaignGraphLayoutOptions,
): string {
	const nodeKey = nodes
		.map((node) => `${node.id}:${node.type}`)
		.sort()
		.join("|");
	const edgeKey = edges
		.map(
			(edge) =>
				`${edge.id}:${edge.source}:${edge.target}:${edge.relation}:${edge.count}`,
		)
		.sort()
		.join("|");
	const modeKey = layoutOptions?.mode ?? "default";
	const centerKey = layoutOptions?.centerNodeId ?? "";
	return `${nodeKey}::${edgeKey}::${modeKey}::${centerKey}`;
}

export function useCampaignGraphLayout(
	nodes: CampaignGraphNode[],
	edges: CampaignGraphEdge[],
	layoutOptions?: CampaignGraphLayoutOptions,
): CampaignGraphPositions {
	const cacheRef = useRef<{
		key: string | null;
		positions: CampaignGraphPositions;
	}>({ key: null, positions: {} });
	const topologyKey = getGraphTopologyKey(nodes, edges, layoutOptions);
	if (cacheRef.current.key !== topologyKey) {
		cacheRef.current = {
			key: topologyKey,
			positions: layoutCampaignGraph(nodes, edges, layoutOptions),
		};
	}
	return cacheRef.current.positions;
}
