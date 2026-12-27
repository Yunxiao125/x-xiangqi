import type { GameTree, MoveNode, NodeAnalysis } from '../types/xiangqi';
import { applyUciToFen, parseFen, START_FEN, uciToIccs, uciToZh } from './board';

let _idCounter = 1;
export function genNodeId(): string {
  return `n_${Date.now().toString(36)}_${(_idCounter++).toString(36)}`;
}

export function createRootTree(initialFen = START_FEN): GameTree {
  const rootId = genNodeId();
  const root: MoveNode = {
    id: rootId,
    parentId: null,
    childrenIds: [],
    uci: '',
    zh: '开始',
    iccs: 'Start',
    fen: initialFen,
    sideJustMoved: null,
    comment: '',
  };
  return { rootId, nodes: { [rootId]: root }, currentId: rootId };
}

export function addMoveToTree(
  tree: GameTree,
  uci: string,
  extra?: Partial<MoveNode>
): { tree: GameTree; nodeId: string; existed: boolean } {
  const parent = tree.nodes[tree.currentId];
  if (!parent) return { tree, nodeId: tree.rootId, existed: false };

  // Reuse existing child if same UCI
  for (const cid of parent.childrenIds) {
    const child = tree.nodes[cid];
    if (child && child.uci === uci) {
      return {
        tree: { ...tree, currentId: cid },
        nodeId: cid,
        existed: true,
      };
    }
  }

  const applied = applyUciToFen(parent.fen, uci);
  if (!applied) return { tree, nodeId: tree.currentId, existed: false };

  const sideJustMoved = parseFen(parent.fen).side;
  const nodeId = genNodeId();
  const newNode: MoveNode = {
    id: nodeId,
    parentId: parent.id,
    childrenIds: [],
    uci,
    zh: uciToZh(parent.fen, uci),
    iccs: uciToIccs(parent.fen, uci),
    fen: applied.fen,
    sideJustMoved,
    comment: '',
    captured: applied.captured,
    ...extra,
  };

  const nextNodes: Record<string, MoveNode> = {
    ...tree.nodes,
    [parent.id]: { ...parent, childrenIds: [...parent.childrenIds, nodeId] },
    [nodeId]: newNode,
  };
  return { tree: { ...tree, nodes: nextNodes, currentId: nodeId }, nodeId, existed: false };
}

export function getMainline(tree: GameTree, fromId?: string): MoveNode[] {
  const list: MoveNode[] = [];
  let cur = tree.nodes[fromId ?? tree.rootId];
  while (cur) {
    list.push(cur);
    const nextId = cur.childrenIds[0];
    cur = nextId ? tree.nodes[nextId] : (undefined as unknown as MoveNode);
  }
  return list;
}

export function getPathToNode(tree: GameTree, nodeId: string): MoveNode[] {
  const path: MoveNode[] = [];
  let cur: MoveNode | undefined = tree.nodes[nodeId];
  while (cur) {
    path.unshift(cur);
    cur = cur.parentId ? tree.nodes[cur.parentId] : undefined;
  }
  return path;
}

export function getActiveLine(tree: GameTree): MoveNode[] {
  const path = getPathToNode(tree, tree.currentId);
  let tail = tree.nodes[tree.currentId];
  while (tail && tail.childrenIds.length > 0) {
    const next = tree.nodes[tail.childrenIds[0]];
    if (!next) break;
    path.push(next);
    tail = next;
  }
  return path;
}

export function getUciMovesFromRoot(tree: GameTree, nodeId: string): string[] {
  const path = getPathToNode(tree, nodeId);
  return path.slice(1).map((n) => n.uci).filter(Boolean);
}

export function getAllNodesDepthFirst(tree: GameTree): MoveNode[] {
  const out: MoveNode[] = [];
  const visit = (id: string) => {
    const n = tree.nodes[id];
    if (!n) return;
    out.push(n);
    for (const cid of n.childrenIds) visit(cid);
  };
  visit(tree.rootId);
  return out;
}

export function deleteNodeSubtree(tree: GameTree, nodeId: string): GameTree {
  if (nodeId === tree.rootId) return tree;
  const target = tree.nodes[nodeId];
  if (!target || !target.parentId) return tree;

  const toDelete = new Set<string>();
  const collect = (id: string) => {
    toDelete.add(id);
    const n = tree.nodes[id];
    if (!n) return;
    for (const cid of n.childrenIds) collect(cid);
  };
  collect(nodeId);

  const nextNodes: Record<string, MoveNode> = {};
  for (const [k, v] of Object.entries(tree.nodes)) {
    if (!toDelete.has(k)) {
      nextNodes[k] = k === target.parentId
        ? { ...v, childrenIds: v.childrenIds.filter((c) => c !== nodeId) }
        : v;
    }
  }
  const nextCurrent = toDelete.has(tree.currentId) ? target.parentId : tree.currentId;
  return { ...tree, nodes: nextNodes, currentId: nextCurrent };
}

export function reorderChild(tree: GameTree, parentId: string, childId: string, dir: -1 | 1): GameTree {
  const parent = tree.nodes[parentId];
  if (!parent) return tree;
  const idx = parent.childrenIds.indexOf(childId);
  if (idx === -1) return tree;
  const targetIdx = idx + dir;
  if (targetIdx < 0 || targetIdx >= parent.childrenIds.length) return tree;
  const nextChildren = [...parent.childrenIds];
  [nextChildren[idx], nextChildren[targetIdx]] = [nextChildren[targetIdx], nextChildren[idx]];
  return {
    ...tree,
    nodes: { ...tree.nodes, [parentId]: { ...parent, childrenIds: nextChildren } },
  };
}

export function updateNodeComment(tree: GameTree, nodeId: string, comment: string): GameTree {
  const n = tree.nodes[nodeId];
  if (!n) return tree;
  return { ...tree, nodes: { ...tree.nodes, [nodeId]: { ...n, comment } } };
}

export function updateNodeAnalysis(tree: GameTree, nodeId: string, analysis: NodeAnalysis): GameTree {
  const n = tree.nodes[nodeId];
  if (!n) return tree;
  return { ...tree, nodes: { ...tree.nodes, [nodeId]: { ...n, analysis } } };
}

export function clearAllAnalysis(tree: GameTree): GameTree {
  const nextNodes: Record<string, MoveNode> = {};
  for (const [k, v] of Object.entries(tree.nodes)) {
    const copy = { ...v };
    delete copy.analysis;
    nextNodes[k] = copy;
  }
  return { ...tree, nodes: nextNodes };
}

export function buildTreeFromMoves(initialFen: string, uciMoves: string[], comments?: Record<number, string>): GameTree {
  let tree = createRootTree(initialFen);
  if (comments?.[0]) {
    tree = updateNodeComment(tree, tree.rootId, comments[0]);
  }
  uciMoves.forEach((uci, idx) => {
    const res = addMoveToTree(tree, uci);
    tree = res.tree;
    if (comments?.[idx + 1]) {
      tree = updateNodeComment(tree, tree.currentId, comments[idx + 1]);
    }
  });
  return { ...tree, currentId: tree.rootId };
}

export function getPrevBranchNodeId(tree: GameTree): string | null {
  let cur = tree.nodes[tree.currentId];
  while (cur && cur.parentId) {
    const p = tree.nodes[cur.parentId];
    if (p && p.childrenIds.length > 1) return p.id;
    cur = p;
  }
  return null;
}

export function getNextBranchNodeId(tree: GameTree): string | null {
  let cur = tree.nodes[tree.currentId];
  while (cur) {
    if (cur.childrenIds.length > 1) return cur.id;
    cur = cur.childrenIds[0] ? tree.nodes[cur.childrenIds[0]] : (undefined as unknown as MoveNode);
  }
  return null;
}
