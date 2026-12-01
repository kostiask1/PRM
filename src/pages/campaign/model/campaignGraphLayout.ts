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
}

interface CollisionPeer {
	position: GraphPosition;
	size: GraphNodeSize;
}

export type CampaignGraphPositions = Record<string, GraphPosition & { group?: string }>;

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


export function layoutCampaignGraph(
	nodes: CampaignGraphLayoutNode[],
	edges: CampaignGraphLayoutEdge[],
): CampaignGraphPositions {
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
