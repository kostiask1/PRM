export interface GraphPosition {
	x: number;
	y: number;
}

export interface GraphNodeSize {
	width: number;
	height: number;
}

export interface CampaignGraphLayoutNode {
	id?: unknown;
	type?: string;
	hidden?: boolean;
	position?: Partial<GraphPosition>;
	measured?: Partial<GraphNodeSize>;
	width?: unknown;
	height?: unknown;
	style?: { width?: unknown; height?: unknown };
	data?: { graphNode?: { type?: string } };
}

export interface CampaignGraphLayoutEdge {
	id?: unknown;
	source?: unknown;
	target?: unknown;
	relation?: string;
	count?: number;
}

interface CollisionPeer {
	position: GraphPosition;
	size: GraphNodeSize;
}

export type CampaignGraphGroupingMode =
	| "default"
	| "locations"
	| "npc"
	| "characters"
	| "planetary";

export interface CampaignGraphLayoutOptions {
	mode?: CampaignGraphGroupingMode;
	centerNodeId?: string | null;
}

export type CampaignGraphOrbitKind =
	| "center"
	| "mentions"
	| "structural"
	| "indirect"
	| "unrelated";

export interface CampaignGraphLayoutPosition extends GraphPosition {
	group?: string;
	isGroupAnchor?: boolean;
	orbitRadius?: number;
	orbitRing?: number;
	orbitWeight?: number;
	orbitKind?: CampaignGraphOrbitKind;
}

export type CampaignGraphPositions = Record<string, CampaignGraphLayoutPosition>;

const DEFAULT_NODE_SIZE = Object.freeze({ width: 176, height: 64 });

export const CAMPAIGN_GRAPH_NODE_SIZES: Readonly<Record<string, GraphNodeSize>> = Object.freeze({
	campaign: Object.freeze({ width: 208, height: 72 }),
	"campaign-note": Object.freeze({ width: 196, height: 76 }),
	character: Object.freeze({ width: 184, height: 68 }),
	npc: Object.freeze({ width: 184, height: 68 }),
	location: Object.freeze({ width: 190, height: 68 }),
	session: Object.freeze({ width: 196, height: 72 }),
	scene: Object.freeze({ width: 184, height: 68 }),
	"session-note": Object.freeze({ width: 196, height: 76 }),
	"scene-note": Object.freeze({ width: 196, height: 76 }),
	unresolved: Object.freeze({ width: 168, height: 60 }),
});

export function getCampaignGraphNodeSize(type: string): GraphNodeSize {
	return CAMPAIGN_GRAPH_NODE_SIZES[type] || DEFAULT_NODE_SIZE;
}

function getNodeType(node: CampaignGraphLayoutNode = {}): string {
	return node.type || node.data?.graphNode?.type || "unresolved";
}

function getEdgeNodeId(value: unknown): string {
	if (value && typeof value === "object") {
		return String((value as { id?: unknown }).id ?? "");
	}
	return String(value ?? "");
}

function toPositiveNumber(value: unknown): number | null {
	const numericValue = getNumericDimensionCandidate(value);
	return isPositiveFiniteNumber(numericValue) ? numericValue : null;
}

function getNumericDimensionCandidate(value: unknown): unknown {
	if (typeof value === "string") return Number.parseFloat(value);
	return value;
}

function isPositiveFiniteNumber(value: unknown): value is number {
	if (typeof value !== "number") return false;
	return [Number.isFinite(value), value > 0].every(Boolean);
}

function getFirstPositiveNodeDimension(
	values: readonly unknown[],
	fallback: number,
): number {
	for (const value of values) {
		const dimension = toPositiveNumber(value);
		if (dimension !== null) return dimension;
	}
	return fallback;
}

export function getCampaignGraphFlowNodeSize(
	node: CampaignGraphLayoutNode = {},
): GraphNodeSize {
	const fallback = getCampaignGraphNodeSize(getNodeType(node));
	return {
		width: getFirstPositiveNodeDimension(
			[node.measured?.width, node.width, node.style?.width],
			fallback.width,
		),
		height: getFirstPositiveNodeDimension(
			[node.measured?.height, node.height, node.style?.height],
			fallback.height,
		),
	};
}

function getFinitePosition(node: CampaignGraphLayoutNode = {}): GraphPosition {
	return {
		x: getFiniteCoordinate(node.position?.x),
		y: getFiniteCoordinate(node.position?.y),
	};
}

function getFiniteCoordinate(value: unknown): number {
	if (typeof value !== "number") return 0;
	return Number.isFinite(value) ? value : 0;
}

function positionsOverlap(
	leftPosition: GraphPosition,
	leftSize: GraphNodeSize,
	rightPosition: GraphPosition,
	rightSize: GraphNodeSize,
	margin: number,
): boolean {
	return (
		Math.abs(leftPosition.x - rightPosition.x) <
			(leftSize.width + rightSize.width) / 2 + margin &&
		Math.abs(leftPosition.y - rightPosition.y) <
			(leftSize.height + rightSize.height) / 2 + margin
	);
}

function isCandidateFree(
	candidate: GraphPosition,
	draggedSize: GraphNodeSize,
	peers: CollisionPeer[],
	margin: number,
): boolean {
	return peers.every(
		(peer) =>
			!positionsOverlap(
				candidate,
				draggedSize,
				peer.position,
				peer.size,
				margin,
			),
	);
}

function getCollisionCandidates(
	origin: GraphPosition,
	draggedSize: GraphNodeSize,
	peers: CollisionPeer[],
	margin: number,
): GraphPosition[] {
	const candidates = [{ ...origin }];

	peers.forEach((peer) => {
		const xDistance = (draggedSize.width + peer.size.width) / 2 + margin;
		const yDistance = (draggedSize.height + peer.size.height) / 2 + margin;
		const xBoundaries = [
			peer.position.x - xDistance,
			peer.position.x + xDistance,
		];
		const yBoundaries = [
			peer.position.y - yDistance,
			peer.position.y + yDistance,
		];

		xBoundaries.forEach((x) => {
			candidates.push({ x, y: origin.y });
			yBoundaries.forEach((y) => candidates.push({ x, y }));
		});
		yBoundaries.forEach((y) => candidates.push({ x: origin.x, y }));
	});

	return candidates.sort((left, right) => {
		const leftDistance =
			(left.x - origin.x) ** 2 + (left.y - origin.y) ** 2;
		const rightDistance =
			(right.x - origin.x) ** 2 + (right.y - origin.y) ** 2;
		if (leftDistance !== rightDistance) return leftDistance - rightDistance;
		if (left.x !== right.x) return left.x - right.x;
		return left.y - right.y;
	});
}

export function resolveCampaignGraphNodeCollision(
	flowNodes: CampaignGraphLayoutNode[],
	draggedNodeId: unknown,
	margin = 16,
): GraphPosition {
	const nodes = getCampaignGraphLayoutCollection(flowNodes);
	const draggedNode = findCampaignGraphLayoutNode(nodes, draggedNodeId);
	const origin = getFinitePosition(draggedNode);
	if (!isMovableCampaignGraphLayoutNode(draggedNode)) return origin;
	const safeMargin = getCampaignGraphCollisionMargin(margin);
	const draggedSize = getCampaignGraphFlowNodeSize(draggedNode);
	const peers = getCampaignGraphCollisionPeers(nodes, draggedNodeId);
	return getFreeCampaignGraphPosition(origin, draggedSize, peers, safeMargin);
}

function getCampaignGraphLayoutCollection(
	nodes: CampaignGraphLayoutNode[],
): CampaignGraphLayoutNode[] {
	return Array.isArray(nodes) ? nodes : [];
}

function findCampaignGraphLayoutNode(
	nodes: CampaignGraphLayoutNode[],
	nodeId: unknown,
): CampaignGraphLayoutNode | undefined {
	return nodes.find((node) => String(node?.id) === String(nodeId));
}

function isMovableCampaignGraphLayoutNode(
	node: CampaignGraphLayoutNode | undefined,
): node is CampaignGraphLayoutNode {
	return Boolean(node) && !node?.hidden;
}

function getCampaignGraphCollisionMargin(margin: number): number {
	return Number.isFinite(margin) ? Math.max(0, margin) : 16;
}

function getCampaignGraphCollisionPeers(
	nodes: CampaignGraphLayoutNode[],
	draggedNodeId: unknown,
): CollisionPeer[] {
	return nodes
		.filter((node) => isCampaignGraphCollisionPeer(node, draggedNodeId))
		.map((node) => ({
			position: getFinitePosition(node),
			size: getCampaignGraphFlowNodeSize(node),
		}));
}

function isCampaignGraphCollisionPeer(
	node: CampaignGraphLayoutNode | undefined,
	draggedNodeId: unknown,
): node is CampaignGraphLayoutNode {
	if (!node) return false;
	return [!node.hidden, String(node.id) !== String(draggedNodeId)].every(Boolean);
}

function getFreeCampaignGraphPosition(
	origin: GraphPosition,
	draggedSize: GraphNodeSize,
	peers: CollisionPeer[],
	margin: number,
): GraphPosition {
	if (isCandidateFree(origin, draggedSize, peers, margin)) return origin;
	return getCollisionCandidates(origin, draggedSize, peers, margin).find(
		(candidate) => isCandidateFree(candidate, draggedSize, peers, margin),
	) ?? origin;
}


function getEdgeCount(edge: CampaignGraphLayoutEdge | null | undefined): number {
	return typeof edge?.count === "number" && Number.isFinite(edge.count) && edge.count > 0
		? edge.count
		: 1;
}

const PLANETARY_ENTITY_PRIORITY = ["character", "npc", "location"] as const;

export function resolveCampaignGraphPlanetaryCenterId(
	nodes: CampaignGraphLayoutNode[],
	edges: CampaignGraphLayoutEdge[],
	preferredCenterId?: string | null,
): string | null {
	const types = new Map<string, string>();
	for (const node of nodes || []) {
		if (node?.id != null) types.set(String(node.id), getNodeType(node));
	}
	if (types.size === 0) return null;
	if (preferredCenterId != null && types.has(String(preferredCenterId))) {
		return String(preferredCenterId);
	}

	const scores = new Map<string, number>();
	for (const id of types.keys()) scores.set(id, 0);
	for (const edge of edges || []) {
		const source = getEdgeNodeId(edge?.source);
		const target = getEdgeNodeId(edge?.target);
		if (source === target || !types.has(source) || !types.has(target)) continue;
		const count = getEdgeCount(edge);
		const delta =
			edge.relation === "mentions"
				? count * 3
				: edge.relation === "related"
					? count
					: 0.5;
		scores.set(source, (scores.get(source) ?? 0) + delta);
		scores.set(target, (scores.get(target) ?? 0) + delta);
	}

	const entityIds = [...types.entries()]
		.filter(([, type]) =>
			(PLANETARY_ENTITY_PRIORITY as readonly string[]).includes(type),
		)
		.map(([id]) => id);
	if (entityIds.length > 0) {
		entityIds.sort((leftId, rightId) => {
			const scoreDiff = (scores.get(rightId) ?? 0) - (scores.get(leftId) ?? 0);
			if (scoreDiff !== 0) return scoreDiff;
			const leftPriority = PLANETARY_ENTITY_PRIORITY.indexOf(
				types.get(leftId) as (typeof PLANETARY_ENTITY_PRIORITY)[number],
			);
			const rightPriority = PLANETARY_ENTITY_PRIORITY.indexOf(
				types.get(rightId) as (typeof PLANETARY_ENTITY_PRIORITY)[number],
			);
			if (leftPriority !== rightPriority) return leftPriority - rightPriority;
			return leftId.localeCompare(rightId);
		});
		return entityIds[0];
	}

	const nonCampaignIds = [...types.entries()]
		.filter(([, type]) => type !== "campaign")
		.map(([id]) => id);
	if (nonCampaignIds.length > 0) {
		nonCampaignIds.sort((leftId, rightId) => {
			const scoreDiff = (scores.get(rightId) ?? 0) - (scores.get(leftId) ?? 0);
			return scoreDiff !== 0 ? scoreDiff : leftId.localeCompare(rightId);
		});
		return nonCampaignIds[0];
	}

	return [...types.keys()][0] ?? null;
}

interface PairLinkStats {
	mentionCount: number;
	relatedCount: number;
	structuralCount: number;
}

function addPairLinkStats(
	pairMap: Map<string, Map<string, PairLinkStats>>,
	left: string,
	right: string,
	relation: string | undefined,
	count: number,
): number {
	let map = pairMap.get(left);
	if (!map) {
		map = new Map();
		pairMap.set(left, map);
	}
	const stats = map.get(right) ?? {
		mentionCount: 0,
		relatedCount: 0,
		structuralCount: 0,
	};
	let delta = 0;
	if (relation === "mentions") {
		stats.mentionCount += count;
		delta = count * 4;
	} else if (relation === "related") {
		stats.relatedCount += count;
		delta = count * 2;
	} else if (relation === "contains" || relation === "sequence") {
		stats.structuralCount += 1;
		delta = 1;
	}
	map.set(right, stats);
	return delta;
}

function getPairGroupingScore(stats: PairLinkStats | undefined): number {
	if (!stats) return 0;
	return stats.mentionCount * 4 + stats.relatedCount * 2 + stats.structuralCount;
}

const ENTITY_GROUP_ANCHOR_TYPES: Partial<Record<CampaignGraphGroupingMode, string>> = {
	locations: "location",
	npc: "npc",
	characters: "character",
};

function layoutEntityGroupedGraph(
	nodes: CampaignGraphLayoutNode[],
	edges: CampaignGraphLayoutEdge[],
	anchorType: string,
): CampaignGraphPositions {
	const types = new Map<string, string>();
	for (const node of nodes || []) {
		if (node?.id != null) types.set(String(node.id), getNodeType(node));
	}
	if (types.size === 0) return {};

	const positions: CampaignGraphPositions = Object.create(null);
	const pairStats = new Map<string, Map<string, PairLinkStats>>();
	const nodeScores = new Map<string, number>();
	for (const id of types.keys()) nodeScores.set(id, 0);

	for (const edge of edges || []) {
		const source = getEdgeNodeId(edge?.source);
		const target = getEdgeNodeId(edge?.target);
		if (source === target || !types.has(source) || !types.has(target)) continue;
		const count = getEdgeCount(edge);
		const deltaSource = addPairLinkStats(pairStats, source, target, edge.relation, count);
		const deltaTarget = addPairLinkStats(pairStats, target, source, edge.relation, count);
		nodeScores.set(source, (nodeScores.get(source) ?? 0) + deltaSource);
		nodeScores.set(target, (nodeScores.get(target) ?? 0) + deltaTarget);
	}

	const anchorIds: string[] = [];
	const assignableIds: string[] = [];
	for (const [id, type] of types) {
		if (type === "campaign") {
			positions[id] = { x: 0, y: 0 };
		} else if (type === anchorType) {
			anchorIds.push(id);
		} else {
			assignableIds.push(id);
		}
	}

	const clusterMembers = new Map<string, string[]>(anchorIds.map((id) => [id, []]));
	const unassigned: string[] = [];

	for (const memberId of assignableIds) {
		const memberPairs = pairStats.get(memberId);
		let bestAnchorId: string | null = null;
		let bestPairScore = 0;
		let bestMentionCount = 0;
		let bestRelatedCount = 0;
		let bestAnchorTotal = 0;

		for (const anchorId of anchorIds) {
			const stats = memberPairs?.get(anchorId);
			const pairScore = getPairGroupingScore(stats);
			if (pairScore <= 0 || !stats) continue;
			const anchorTotal = nodeScores.get(anchorId) ?? 0;
			const isBetter =
				pairScore > bestPairScore ||
				(pairScore === bestPairScore && stats.mentionCount > bestMentionCount) ||
				(pairScore === bestPairScore &&
					stats.mentionCount === bestMentionCount &&
					stats.relatedCount > bestRelatedCount) ||
				(pairScore === bestPairScore &&
					stats.mentionCount === bestMentionCount &&
					stats.relatedCount === bestRelatedCount &&
					anchorTotal > bestAnchorTotal) ||
				(pairScore === bestPairScore &&
					stats.mentionCount === bestMentionCount &&
					stats.relatedCount === bestRelatedCount &&
					anchorTotal === bestAnchorTotal &&
					(bestAnchorId === null || anchorId.localeCompare(bestAnchorId) < 0));
			if (isBetter) {
				bestAnchorId = anchorId;
				bestPairScore = pairScore;
				bestMentionCount = stats.mentionCount;
				bestRelatedCount = stats.relatedCount;
				bestAnchorTotal = anchorTotal;
			}
		}

		if (bestAnchorId) {
			clusterMembers.get(bestAnchorId)!.push(memberId);
		} else {
			unassigned.push(memberId);
		}
	}

	interface AnchorCluster {
		anchorId: string;
		members: string[];
		totalClusterScore: number;
	}

	const clusters: AnchorCluster[] = anchorIds.map((anchorId) => {
		const anchorPairs = pairStats.get(anchorId);
		const members = clusterMembers.get(anchorId)!.sort((leftId, rightId) => {
			const leftStats = anchorPairs?.get(leftId);
			const rightStats = anchorPairs?.get(rightId);
			const mentionDiff =
				(rightStats?.mentionCount ?? 0) - (leftStats?.mentionCount ?? 0);
			if (mentionDiff !== 0) return mentionDiff;
			const pairDiff = getPairGroupingScore(rightStats) - getPairGroupingScore(leftStats);
			if (pairDiff !== 0) return pairDiff;
			const totalDiff = (nodeScores.get(rightId) ?? 0) - (nodeScores.get(leftId) ?? 0);
			if (totalDiff !== 0) return totalDiff;
			return leftId.localeCompare(rightId);
		});
		const totalClusterScore = members.reduce(
			(sum, memberId) => sum + getPairGroupingScore(anchorPairs?.get(memberId)),
			0,
		);
		return { anchorId, members, totalClusterScore };
	});

	clusters.sort((left, right) => {
		const leftHasMembers = left.members.length > 0 ? 1 : 0;
		const rightHasMembers = right.members.length > 0 ? 1 : 0;
		if (leftHasMembers !== rightHasMembers) return rightHasMembers - leftHasMembers;
		if (left.totalClusterScore !== right.totalClusterScore) {
			return right.totalClusterScore - left.totalClusterScore;
		}
		if (left.members.length !== right.members.length) {
			return right.members.length - left.members.length;
		}
		return left.anchorId.localeCompare(right.anchorId);
	});

	unassigned.sort((leftId, rightId) => {
		const scoreDiff = (nodeScores.get(rightId) ?? 0) - (nodeScores.get(leftId) ?? 0);
		return scoreDiff !== 0 ? scoreDiff : leftId.localeCompare(rightId);
	});

	const laneWidth = 800;
	const laneCount = Math.max(1, Math.ceil(Math.sqrt(Math.max(1, clusters.length) / 2)));
	const lanes = Array.from({ length: laneCount }, () => 0);

	for (const cluster of clusters) {
		const lane = lanes.indexOf(Math.min(...lanes));
		const top = lanes[lane] + 220;
		if (cluster.members.length === 0) {
			positions[cluster.anchorId] = {
				x: lane * laneWidth,
				y: top,
				group: cluster.anchorId,
				isGroupAnchor: true,
			};
			lanes[lane] = top + 135;
			continue;
		}

		const columns = Math.min(3, Math.max(1, Math.ceil(Math.sqrt(cluster.members.length))));
		const anchorX = lane * laneWidth + ((columns - 1) * 240) / 2;
		positions[cluster.anchorId] = {
			x: anchorX,
			y: top,
			group: cluster.anchorId,
			isGroupAnchor: true,
		};
		cluster.members.forEach((memberId, index) => {
			const column = index % columns;
			const row = 1 + Math.floor(index / columns);
			positions[memberId] = {
				x: lane * laneWidth + column * 240,
				y: top + row * 115,
				group: cluster.anchorId,
			};
		});
		lanes[lane] = top + (1 + Math.ceil(cluster.members.length / columns)) * 115 + 40;
	}

	for (let offset = 0; offset < unassigned.length; offset += 9) {
		const chunk = unassigned.slice(offset, offset + 9);
		const lane = lanes.indexOf(Math.min(...lanes));
		const columns = Math.min(3, Math.max(1, Math.ceil(Math.sqrt(chunk.length))));
		const top = lanes[lane] + 220;
		chunk.forEach((id, index) => {
			positions[id] = {
				x: lane * laneWidth + (index % columns) * 240,
				y: top + Math.floor(index / columns) * 115,
			};
		});
		lanes[lane] = top + Math.ceil(chunk.length / columns) * 115;
	}

	return { ...positions };
}

interface PlanetaryCenterStats {
	mentionsFromCenter: number;
	mentionsToCenter: number;
	relatedMentions: number;
	hasStructural: boolean;
}

interface PlanetaryOrbitGroup {
	kind: Exclude<CampaignGraphOrbitKind, "center">;
	weight: number;
	nodeIds: string[];
}

function layoutPlanetaryGraph(
	nodes: CampaignGraphLayoutNode[],
	edges: CampaignGraphLayoutEdge[],
	preferredCenterId?: string | null,
): CampaignGraphPositions {
	const types = new Map<string, string>();
	for (const node of nodes || []) {
		if (node?.id != null) types.set(String(node.id), getNodeType(node));
	}
	const centerId = resolveCampaignGraphPlanetaryCenterId(
		nodes,
		edges,
		preferredCenterId,
	);
	if (!centerId) return {};

	const positions: CampaignGraphPositions = Object.create(null);
	positions[centerId] = {
		x: 0,
		y: 0,
		orbitRadius: 0,
		orbitRing: 0,
		orbitWeight: 0,
		orbitKind: "center",
		isGroupAnchor: true,
	};

	const adjacency = new Map<string, Set<string>>();
	const secondaryScores = new Map<string, number>();
	const centerStats = new Map<string, PlanetaryCenterStats>();

	for (const id of types.keys()) {
		adjacency.set(id, new Set());
		secondaryScores.set(id, 0);
	}

	for (const edge of edges || []) {
		const source = getEdgeNodeId(edge?.source);
		const target = getEdgeNodeId(edge?.target);
		if (source === target || !types.has(source) || !types.has(target)) continue;

		adjacency.get(source)!.add(target);
		adjacency.get(target)!.add(source);

		const count = getEdgeCount(edge);
		const scoreDelta =
			edge.relation === "mentions"
				? count * 3
				: edge.relation === "related"
					? count
					: 0.5;
		secondaryScores.set(source, (secondaryScores.get(source) ?? 0) + scoreDelta);
		secondaryScores.set(target, (secondaryScores.get(target) ?? 0) + scoreDelta);

		if (source === centerId || target === centerId) {
			const otherId = source === centerId ? target : source;
			const stats = centerStats.get(otherId) ?? {
				mentionsFromCenter: 0,
				mentionsToCenter: 0,
				relatedMentions: 0,
				hasStructural: false,
			};
			if (edge.relation === "mentions") {
				if (source === centerId) stats.mentionsFromCenter += count;
				else stats.mentionsToCenter += count;
			} else if (edge.relation === "related") {
				stats.relatedMentions += count;
			} else if (edge.relation === "contains" || edge.relation === "sequence") {
				stats.hasStructural = true;
			}
			centerStats.set(otherId, stats);
		}
	}

	const bfsDistances = new Map<string, number>();
	bfsDistances.set(centerId, 0);
	const queue = [centerId];
	for (let head = 0; head < queue.length; head += 1) {
		const current = queue[head];
		const nextDist = bfsDistances.get(current)! + 1;
		for (const neighbor of adjacency.get(current) || []) {
			if (!bfsDistances.has(neighbor)) {
				bfsDistances.set(neighbor, nextDist);
				queue.push(neighbor);
			}
		}
	}

	const mentionTiers = new Map<number, string[]>();
	const structuralIds: string[] = [];
	const indirectTiers = new Map<number, string[]>();
	const unrelatedIds: string[] = [];

	const getDirectMentions = (id: string): number => {
		const stats = centerStats.get(id);
		return stats ? stats.mentionsFromCenter + stats.mentionsToCenter : 0;
	};
	const isBidirectional = (id: string): number => {
		const stats = centerStats.get(id);
		return stats && stats.mentionsFromCenter > 0 && stats.mentionsToCenter > 0 ? 1 : 0;
	};

	for (const id of types.keys()) {
		if (id === centerId) continue;
		const stats = centerStats.get(id);
		const mutualCount = stats
			? stats.mentionsFromCenter + stats.mentionsToCenter + stats.relatedMentions
			: 0;
		if (mutualCount > 0) {
			const bucket = mentionTiers.get(mutualCount) ?? [];
			bucket.push(id);
			mentionTiers.set(mutualCount, bucket);
			continue;
		}
		if (stats?.hasStructural) {
			structuralIds.push(id);
			continue;
		}
		const distance = bfsDistances.get(id);
		if (distance !== undefined && Number.isFinite(distance)) {
			const bucket = indirectTiers.get(distance) ?? [];
			bucket.push(id);
			indirectTiers.set(distance, bucket);
			continue;
		}
		unrelatedIds.push(id);
	}

	const compareBySecondary = (leftId: string, rightId: string): number => {
		const scoreDiff =
			(secondaryScores.get(rightId) ?? 0) - (secondaryScores.get(leftId) ?? 0);
		return scoreDiff !== 0 ? scoreDiff : leftId.localeCompare(rightId);
	};

	const orbitGroups: PlanetaryOrbitGroup[] = [];
	const sortedMentionWeights = [...mentionTiers.keys()].sort((a, b) => b - a);
	for (const weight of sortedMentionWeights) {
		const nodeIds = mentionTiers.get(weight)!.sort((leftId, rightId) => {
			const directDiff = getDirectMentions(rightId) - getDirectMentions(leftId);
			if (directDiff !== 0) return directDiff;
			const biDiff = isBidirectional(rightId) - isBidirectional(leftId);
			if (biDiff !== 0) return biDiff;
			return compareBySecondary(leftId, rightId);
		});
		orbitGroups.push({ kind: "mentions", weight, nodeIds });
	}

	if (structuralIds.length > 0) {
		structuralIds.sort(compareBySecondary);
		orbitGroups.push({ kind: "structural", weight: 0, nodeIds: structuralIds });
	}

	const sortedDistances = [...indirectTiers.keys()].sort((a, b) => a - b);
	for (const distance of sortedDistances) {
		const nodeIds = indirectTiers.get(distance)!.sort(compareBySecondary);
		orbitGroups.push({ kind: "indirect", weight: 0, nodeIds });
	}

	if (unrelatedIds.length > 0) {
		unrelatedIds.sort(compareBySecondary);
		orbitGroups.push({ kind: "unrelated", weight: 0, nodeIds: unrelatedIds });
	}

	const RING_START_RADIUS = 260;
	const RING_STEP = 235;
	const ORBIT_MARGIN = 22;
	const MAX_NODES_PER_RING = 14;
	const placedPeers: CollisionPeer[] = [
		{
			position: { x: 0, y: 0 },
			size: getCampaignGraphNodeSize(types.get(centerId)!),
		},
	];

	let nextMinRadius = RING_START_RADIUS;
	let ringIndex = 1;

	for (const group of orbitGroups) {
		const chunkCount = Math.max(1, Math.ceil(group.nodeIds.length / MAX_NODES_PER_RING));
		const chunkSize = Math.ceil(group.nodeIds.length / chunkCount);
		for (let offset = 0; offset < group.nodeIds.length; offset += chunkSize) {
			const chunk = group.nodeIds.slice(offset, offset + chunkSize);
			const chunkSizes = chunk.map((id) => getCampaignGraphNodeSize(types.get(id)!));
			const startAngle =
				-Math.PI / 2 + (ringIndex % 2 === 0 ? Math.PI / Math.max(1, chunk.length) : 0);

			let radius = nextMinRadius;
			let candidatePositions: GraphPosition[] = [];

			for (let attempt = 0; attempt < 250; attempt += 1) {
				candidatePositions = chunk.map((_, index) => {
					const angle = startAngle + (2 * Math.PI * index) / chunk.length;
					return {
						x: Math.round(radius * Math.cos(angle)),
						y: Math.round(radius * Math.sin(angle)),
					};
				});

				let hasOverlap = false;
				for (let leftIndex = 0; leftIndex < candidatePositions.length; leftIndex += 1) {
					const leftPos = candidatePositions[leftIndex];
					const leftSize = chunkSizes[leftIndex];
					for (const peer of placedPeers) {
						if (
							positionsOverlap(
								leftPos,
								leftSize,
								peer.position,
								peer.size,
								ORBIT_MARGIN,
							)
						) {
							hasOverlap = true;
							break;
						}
					}
					if (hasOverlap) break;
					for (
						let rightIndex = leftIndex + 1;
						rightIndex < candidatePositions.length;
						rightIndex += 1
					) {
						if (
							positionsOverlap(
								leftPos,
								leftSize,
								candidatePositions[rightIndex],
								chunkSizes[rightIndex],
								ORBIT_MARGIN,
							)
						) {
							hasOverlap = true;
							break;
						}
					}
					if (hasOverlap) break;
				}
				if (!hasOverlap) break;
				radius += 20;
			}

			chunk.forEach((id, index) => {
				const position = candidatePositions[index];
				positions[id] = {
					x: position.x,
					y: position.y,
					orbitRadius: radius,
					orbitRing: ringIndex,
					orbitWeight: group.weight,
					orbitKind: group.kind,
				};
				placedPeers.push({ position, size: chunkSizes[index] });
			});

			nextMinRadius = radius + RING_STEP;
			ringIndex += 1;
		}
	}

	return { ...positions };
}

export function layoutCampaignGraph(
	nodes: CampaignGraphLayoutNode[],
	edges: CampaignGraphLayoutEdge[],
	options?: CampaignGraphLayoutOptions,
): CampaignGraphPositions {
	const mode = options?.mode ?? "default";
	if (mode === "planetary") {
		return layoutPlanetaryGraph(nodes, edges, options?.centerNodeId);
	}
	const anchorType = ENTITY_GROUP_ANCHOR_TYPES[mode];
	if (anchorType) {
		return layoutEntityGroupedGraph(nodes, edges, anchorType);
	}
	const types = new Map<string, string>();
	for (const node of nodes || []) {
		if (node?.id != null) types.set(String(node.id), getNodeType(node));
	}
	const positions: CampaignGraphPositions = Object.create(null);
	const children = new Map<string, string[]>();
	const neighbors = new Map<string, Map<string, number>>();
	for (const id of types.keys()) neighbors.set(id, new Map());
	for (const edge of edges || []) {
		const source = getEdgeNodeId(edge?.source);
		const target = getEdgeNodeId(edge?.target);
		if (source === target || !types.has(source) || !types.has(target)) continue;
		if (edge.relation === "contains") {
			const list = children.get(source) || [];
			list.push(target);
			children.set(source, list);
		} else if (edge.relation === "mentions" || edge.relation === "related") {
			const weight = edge.relation === "mentions" ? 3 : 1;
			for (const [a, b] of [[source, target], [target, source]]) {
				const links = neighbors.get(a)!;
				links.set(b, (links.get(b) || 0) + weight);
			}
		}
	}

	const world = new Set(types.keys());
	const sessionGroups: string[][] = [];
	for (const [id, type] of types) {
		if (type === "campaign") {
			positions[id] = { x: 0, y: 0 };
			world.delete(id);
		}
		if (type !== "session") continue;
		const group = [id];
		for (const child of children.get(id) || []) {
			if (types.get(child) === "scene") {
				group.push(child, ...(children.get(child) || []).filter(note => types.get(note) === "scene-note"));
			} else if (types.get(child) === "session-note") group.push(child);
		}
		for (const member of group) world.delete(member);
		sessionGroups.push(group);
	}

	// Grow each neighborhood from its most connected remaining member.
	const score = (id: string) => [...neighbors.get(id)!.values()].reduce((sum, w) => sum + w, 0);
	const seeds = [...world].map(id => ({ id, score: score(id) }))
		.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
	const groups: string[][] = [];
	const isolated: string[] = [];
	for (const { id } of seeds) {
		if (!world.delete(id)) continue;
		const links = [...neighbors.get(id)!].filter(([other]) => world.has(other))
			.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
		const group = [id];
		for (const [other] of links) {
			if (group.length >= 8) break;
			group.push(other);
			world.delete(other);
		}
		if (group.length > 1) groups.push(group);
		else isolated.push(id);
	}
	const laneWidth = 800;
	const lanes = Array.from({ length: Math.max(1, Math.ceil(Math.sqrt(groups.length / 2))) }, () => 0);
	const campaign = [...types].find(([, type]) => type === "campaign")?.[0];
	function placeGroup(group: string[], shaded: boolean) {
		const lane = lanes.indexOf(Math.min(...lanes));
		const columns = Math.min(3, Math.ceil(Math.sqrt(group.length)));
		const top = lanes[lane] + (campaign && children.get(campaign)?.includes(group[0]) ? 160 : 220);
		group.forEach((id, index) => {
			positions[id] = {
				x: lane * laneWidth + index % columns * 240,
				y: top + Math.floor(index / columns) * 115,
				...(shaded ? { group: group[0] } : {}),
			};
		});
		lanes[lane] = top + Math.ceil(group.length / columns) * 115;
	}
	for (const group of groups) placeGroup(group, true);
	for (let offset = 0; offset < isolated.length; offset += 9) placeGroup(isolated.slice(offset, offset + 9), false);

	let row = 0;
	const sessionX = lanes.length * laneWidth;
	for (const group of sessionGroups) {
		let noteColumn = 0;
		for (const id of group) {
			const type = types.get(id);
			if (type === "session" || type === "scene") {
				row++;
				noteColumn = 0;
			} else {
				if (noteColumn === 2) {
					row++;
					noteColumn = 0;
				}
				noteColumn++;
			}
			positions[id] = { x: sessionX + noteColumn * 240, y: row * 130, group: group[0] };
		}
		row++;
	}
	return { ...positions };
}
