import React, { useEffect, useMemo, useRef, useState } from 'react';
import { hierarchy, linkHorizontal, max, scaleLinear, select, tree } from 'd3';
import {
  getTechUpgradeCost,
  isTechUnlocked,
  TechBranch,
  TechNodeState,
  TechRarity,
  TechResourceBag,
} from '../utils/techEvolutionEngine';

export interface TechTreeVisualizationProps {
  nodes: TechNodeState[];
  resources?: TechResourceBag;
  selectedNodeId?: string | null;
  onSelectNode?: (nodeId: string) => void;
  onResearchNode?: (nodeId: string) => void;
}

export interface TechTreePlacedNode {
  node: TechNodeState;
  x: number;
  y: number;
  depth: number;
  unlocked: boolean;
  isMaxed: boolean;
  progressRatio: number;
}

export interface TechTreePlacedLink {
  id: string;
  sourceId: string;
  targetId: string;
  source: TechTreePlacedNode;
  target: TechTreePlacedNode;
  unlocked: boolean;
  pathD: string;
}

export interface TechTreeGraphLayout {
  width: number;
  height: number;
  nodes: TechTreePlacedNode[];
  links: TechTreePlacedLink[];
}

interface HierarchyDatum {
  id: string;
  node?: TechNodeState;
  children?: HierarchyDatum[];
}

const BRANCH_COLORS: Record<
  TechBranch,
  { stroke: string; fill: string; glow: string; labelFa: string }
> = {
  weapons: {
    stroke: '#fb7185',
    fill: '#4c0519',
    glow: 'rgba(251, 113, 133, 0.35)',
    labelFa: 'تسلیحات',
  },
  armor: {
    stroke: '#34d399',
    fill: '#064e3b',
    glow: 'rgba(52, 211, 153, 0.35)',
    labelFa: 'زره و دفاع',
  },
  rare_tech: {
    stroke: '#c084fc',
    fill: '#3b0764',
    glow: 'rgba(192, 132, 252, 0.4)',
    labelFa: 'فناوری نادر',
  },
};

const RARITY_BADGE_COLORS: Record<TechRarity, { text: string; color: string }> = {
  common: { text: 'معمولی', color: '#94a3b8' },
  advanced: { text: 'پیشرفته', color: '#38bdf8' },
  rare: { text: 'نادر', color: '#c084fc' },
  mythic: { text: 'افسانه‌ای', color: '#fbbf24' },
};

/**
 * Computes a deterministic D3 hierarchical tree layout for the tech tree nodes
 * and generates smooth cubic Bezier prerequisite connection paths using d3.hierarchy,
 * d3.tree, and d3.linkHorizontal.
 */
export function buildTechTreeGraphLayout(
  nodes: TechNodeState[],
  width = 720,
  height = 360
): TechTreeGraphLayout {
  const safeWidth = Math.max(320, Number.isFinite(width) ? width : 720);
  const safeHeight = Math.max(220, Number.isFinite(height) ? height : 360);
  const safeNodes = Array.isArray(nodes) ? nodes.filter(Boolean) : [];

  if (safeNodes.length === 0) {
    return { width: safeWidth, height: safeHeight, nodes: [], links: [] };
  }

  const nodeById = new Map<string, TechNodeState>();
  for (const n of safeNodes) {
    nodeById.set(n.id, n);
  }

  const childrenMap = new Map<string, TechNodeState[]>();
  const rootTechNodes: TechNodeState[] = [];

  for (const n of safeNodes) {
    const prereqId = n.prerequisiteId;
    if (prereqId && prereqId !== n.id && nodeById.has(prereqId)) {
      const list = childrenMap.get(prereqId) ?? [];
      list.push(n);
      childrenMap.set(prereqId, list);
    } else {
      rootTechNodes.push(n);
    }
  }

  // Fallback in case of cycles where no root node was found
  if (rootTechNodes.length === 0) {
    rootTechNodes.push(...safeNodes);
    childrenMap.clear();
  }

  const visited = new Set<string>();
  const buildSubtree = (techNode: TechNodeState): HierarchyDatum => {
    visited.add(techNode.id);
    const rawChildren = childrenMap.get(techNode.id) ?? [];
    const childData: HierarchyDatum[] = [];
    for (const child of rawChildren) {
      if (!visited.has(child.id)) {
        childData.push(buildSubtree(child));
      }
    }
    return {
      id: techNode.id,
      node: techNode,
      children: childData.length > 0 ? childData : undefined,
    };
  };

  const rootChildren: HierarchyDatum[] = [];
  for (const rootNode of rootTechNodes) {
    if (!visited.has(rootNode.id)) {
      rootChildren.push(buildSubtree(rootNode));
    }
  }
  for (const leftover of safeNodes) {
    if (!visited.has(leftover.id)) {
      rootChildren.push(buildSubtree(leftover));
    }
  }

  const virtualRootDatum: HierarchyDatum = {
    id: '__tech_root__',
    children: rootChildren,
  };

  const marginX = 110;
  const marginY = 48;
  const innerWidth = Math.max(160, safeWidth - marginX * 2);
  const innerHeight = Math.max(120, safeHeight - marginY * 2);

  const rootHierarchy = hierarchy<HierarchyDatum>(virtualRootDatum);
  const treeLayout = tree<HierarchyDatum>()
    .size([innerHeight, innerWidth])
    .separation((a, b) => (a.parent === b.parent ? 1.15 : 1.35));

  const laidOutRoot = treeLayout(rootHierarchy);
  const descendants = laidOutRoot.descendants().filter((d) => d.data.node !== undefined);

  const maxDepth = Math.max(1, max(descendants, (d) => d.depth) ?? 1);
  const depthScale = scaleLinear()
    .domain([1, Math.max(2, maxDepth)])
    .range([marginX, safeWidth - marginX]);

  const placedById = new Map<string, TechTreePlacedNode>();
  const placedNodes: TechTreePlacedNode[] = descendants.map((d) => {
    const techNode = d.data.node!;
    const safeMax = Math.max(1, techNode.maxLevel || 1);
    const safeLevel = Math.max(0, Math.min(safeMax, techNode.level || 0));
    const unlocked = isTechUnlocked(techNode, safeNodes);
    const isMaxed = safeLevel >= safeMax;
    const x = maxDepth === 1 ? safeWidth / 2 : depthScale(d.depth);
    const y = marginY + d.x;

    const placed: TechTreePlacedNode = {
      node: techNode,
      x,
      y,
      depth: d.depth - 1,
      unlocked,
      isMaxed,
      progressRatio: safeLevel / safeMax,
    };
    placedById.set(techNode.id, placed);
    return placed;
  });

  const linkGenerator = linkHorizontal<
      { source: [number, number]; target: [number, number] },
      [number, number]
    >()
    .x((p) => p[0])
    .y((p) => p[1]);

  const placedLinks: TechTreePlacedLink[] = [];
  for (const placed of placedNodes) {
    const prereqId = placed.node.prerequisiteId;
    if (!prereqId) continue;
    const sourcePlaced = placedById.get(prereqId);
    if (!sourcePlaced) continue;

    const pathD =
      linkGenerator({
        source: [sourcePlaced.x + 68, sourcePlaced.y],
        target: [placed.x - 68, placed.y],
      }) ??
      `M${sourcePlaced.x},${sourcePlaced.y} L${placed.x},${placed.y}`;

    placedLinks.push({
      id: `${sourcePlaced.node.id}->${placed.node.id}`,
      sourceId: sourcePlaced.node.id,
      targetId: placed.node.id,
      source: sourcePlaced,
      target: placed,
      unlocked: placed.unlocked,
      pathD,
    });
  }

  return {
    width: safeWidth,
    height: safeHeight,
    nodes: placedNodes,
    links: placedLinks,
  };
}

export const TechTreeVisualization: React.FC<TechTreeVisualizationProps> = ({
  nodes,
  resources,
  selectedNodeId: controlledSelectedId,
  onSelectNode,
  onResearchNode,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  const safeNodes = useMemo(() => (Array.isArray(nodes) ? nodes : []), [nodes]);
  const layout = useMemo(() => buildTechTreeGraphLayout(safeNodes, 720, 360), [safeNodes]);

  const activeNodeId =
    controlledSelectedId !== undefined
      ? controlledSelectedId
      : hoveredNodeId ?? internalSelectedId ?? safeNodes[0]?.id ?? null;

  const activePlacedNode = useMemo(
    () => layout.nodes.find((item) => item.node.id === activeNodeId) ?? null,
    [layout.nodes, activeNodeId]
  );

  useEffect(() => {
    const svgElement = svgRef.current;
    if (!svgElement) return;

    const svg = select(svgElement);
    svg.selectAll('*').remove();

    if (layout.nodes.length === 0) return;

    const defs = svg.append('defs');

    // Subtle glow filter for unlocked / active nodes
    const glowFilter = defs
      .append('filter')
      .attr('id', 'tech-node-glow')
      .attr('x', '-25%')
      .attr('y', '-25%')
      .attr('width', '150%')
      .attr('height', '150%');
    glowFilter
      .append('feGaussianBlur')
      .attr('stdDeviation', '3.5')
      .attr('result', 'coloredBlur');
    const feMerge = glowFilter.append('feMerge');
    feMerge.append('feMergeNode').attr('in', 'coloredBlur');
    feMerge.append('feMergeNode').attr('in', 'SourceGraphic');

    // Arrowhead markers for prerequisite links
    defs
      .append('marker')
      .attr('id', 'tech-arrow-unlocked')
      .attr('viewBox', '0 -5 10 10')
      .attr('refX', 7)
      .attr('refY', 0)
      .attr('markerWidth', 6)
      .attr('markerHeight', 6)
      .attr('orient', 'auto')
      .append('path')
      .attr('d', 'M0,-4L10,0L0,4')
      .attr('fill', '#818cf8');

    defs
      .append('marker')
      .attr('id', 'tech-arrow-locked')
      .attr('viewBox', '0 -5 10 10')
      .attr('refX', 7)
      .attr('refY', 0)
      .attr('markerWidth', 6)
      .attr('markerHeight', 6)
      .attr('orient', 'auto')
      .append('path')
      .attr('d', 'M0,-4L10,0L0,4')
      .attr('fill', '#475569');

    const rootGroup = svg.append('g').attr('class', 'tech-tree-root');

    // Render prerequisite connection links
    const linksGroup = rootGroup.append('g').attr('class', 'tech-tree-links');

    linksGroup
      .selectAll<SVGPathElement, TechTreePlacedLink>('path.tech-prereq-link')
      .data(layout.links, (d) => d.id)
      .join('path')
      .attr('class', 'tech-prereq-link')
      .attr('data-source', (d) => d.sourceId)
      .attr('data-target', (d) => d.targetId)
      .attr('d', (d) => d.pathD)
      .attr('fill', 'none')
      .attr('stroke', (d) => (d.unlocked ? '#818cf8' : '#334155'))
      .attr('stroke-width', (d) => (d.unlocked ? 2.5 : 1.75))
      .attr('stroke-dasharray', (d) => (d.unlocked ? 'none' : '5,5'))
      .attr('marker-end', (d) =>
        d.unlocked ? 'url(#tech-arrow-unlocked)' : 'url(#tech-arrow-locked)'
      )
      .attr('opacity', (d) => (d.unlocked ? 0.92 : 0.55));

    // Render tech tree nodes
    const nodesGroup = rootGroup.append('g').attr('class', 'tech-tree-nodes');

    const nodeCardWidth = 132;
    const nodeCardHeight = 64;

    const nodeSelection = nodesGroup
      .selectAll<SVGGElement, TechTreePlacedNode>('g.tech-tree-node')
      .data(layout.nodes, (d) => d.node.id)
      .join('g')
      .attr('class', 'tech-tree-node')
      .attr('data-node-id', (d) => d.node.id)
      .attr('transform', (d) => `translate(${d.x},${d.y})`)
      .style('cursor', 'pointer')
      .on('mouseenter', (_event, d) => {
        setHoveredNodeId(d.node.id);
      })
      .on('mouseleave', () => {
        setHoveredNodeId(null);
      })
      .on('click', (_event, d) => {
        setInternalSelectedId(d.node.id);
        onSelectNode?.(d.node.id);
      })
      .on('dblclick', (_event, d) => {
        if (d.unlocked && !d.isMaxed) {
          onResearchNode?.(d.node.id);
        }
      });

    // Outer card rectangle
    nodeSelection
      .append('rect')
      .attr('x', -nodeCardWidth / 2)
      .attr('y', -nodeCardHeight / 2)
      .attr('width', nodeCardWidth)
      .attr('height', nodeCardHeight)
      .attr('rx', 12)
      .attr('fill', (d) =>
        d.unlocked ? BRANCH_COLORS[d.node.branch]?.fill ?? '#0f172a' : '#090d16'
      )
      .attr('fill-opacity', (d) => (d.unlocked ? 0.92 : 0.72))
      .attr('stroke', (d) => {
        if (d.node.id === activeNodeId) return '#fbbf24';
        if (d.isMaxed) return '#34d399';
        return d.unlocked
          ? BRANCH_COLORS[d.node.branch]?.stroke ?? '#6366f1'
          : '#334155';
      })
      .attr('stroke-width', (d) => (d.node.id === activeNodeId ? 2.6 : 1.8))
      .attr('filter', (d) =>
        d.unlocked || d.node.id === activeNodeId ? 'url(#tech-node-glow)' : null
      );

    // Node Persian title
    nodeSelection
      .append('text')
      .attr('x', 0)
      .attr('y', -10)
      .attr('text-anchor', 'middle')
      .attr('fill', (d) => (d.unlocked ? '#f8fafc' : '#94a3b8'))
      .attr('font-size', '11px')
      .attr('font-weight', '700')
      .text((d) => d.node.nameFa);

    // Branch & Level subtitle
    nodeSelection
      .append('text')
      .attr('x', 0)
      .attr('y', 6)
      .attr('text-anchor', 'middle')
      .attr('fill', (d) =>
        d.isMaxed
          ? '#34d399'
          : RARITY_BADGE_COLORS[d.node.rarity]?.color ?? '#cbd5e1'
      )
      .attr('font-size', '9.5px')
      .attr('font-weight', '600')
      .text(
        (d) =>
          `${RARITY_BADGE_COLORS[d.node.rarity]?.text ?? 'معمولی'} • سطح ${d.node.level}/${d.node.maxLevel}`
      );

    // Progress bar track
    const barWidth = 104;
    nodeSelection
      .append('rect')
      .attr('x', -barWidth / 2)
      .attr('y', 16)
      .attr('width', barWidth)
      .attr('height', 5)
      .attr('rx', 2.5)
      .attr('fill', 'rgba(15, 23, 42, 0.85)');

    // Progress bar fill
    nodeSelection
      .append('rect')
      .attr('x', -barWidth / 2)
      .attr('y', 16)
      .attr('width', (d) => Math.max(0, Math.min(barWidth, barWidth * d.progressRatio)))
      .attr('height', 5)
      .attr('rx', 2.5)
      .attr('fill', (d) =>
        d.isMaxed
          ? '#34d399'
          : BRANCH_COLORS[d.node.branch]?.stroke ?? '#6366f1'
      );
  }, [layout, activeNodeId, onSelectNode, onResearchNode]);

  const activeCost = useMemo(
    () => (activePlacedNode ? getTechUpgradeCost(activePlacedNode.node) : null),
    [activePlacedNode]
  );

  const canAffordActive = useMemo(() => {
    if (!activeCost || !resources) return true;
    return (
      resources.materials >= activeCost.materials &&
      resources.energy >= activeCost.energy &&
      resources.gold >= activeCost.gold
    );
  }, [activeCost, resources]);

  return (
    <div
      dir="rtl"
      data-testid="tech-tree-visualization"
      className="rounded-xl border border-indigo-500/30 bg-slate-950/85 p-3 shadow-inner"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h4 className="text-xs font-bold text-indigo-300">
            نقشه تعاملی درخت فناوری
          </h4>
          <span className="text-[10px] text-slate-400">
            (برای مشاهده جزئیات روی گره‌ها کلیک کنید)
          </span>
        </div>

        <div className="flex items-center gap-3 text-[10px] text-slate-300">
          {(['weapons', 'armor', 'rare_tech'] as TechBranch[]).map((branch) => (
            <span key={branch} className="inline-flex items-center gap-1">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: BRANCH_COLORS[branch].stroke }}
              />
              {BRANCH_COLORS[branch].labelFa}
            </span>
          ))}
        </div>
      </div>

      <div className="relative w-full overflow-x-auto rounded-lg border border-slate-800/80 bg-slate-900/60">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          className="h-64 w-full min-w-[520px] select-none"
          role="img"
          aria-label="نمودار درخت فناوری و پیش‌نیازها"
        />
      </div>

      {activePlacedNode && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2 text-xs">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-100">
                {activePlacedNode.node.nameFa}
              </span>
              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-indigo-300">
                سطح {activePlacedNode.node.level} از {activePlacedNode.node.maxLevel}
              </span>
              {!activePlacedNode.unlocked && (
                <span className="text-[10px] text-amber-400">🔒 قفل (نیازمند پیش‌نیاز)</span>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              {activePlacedNode.node.descriptionFa}
            </p>
          </div>

          {onResearchNode && (
            <div className="flex items-center gap-2">
              {!activePlacedNode.isMaxed && activeCost && (
                <span className="text-[10px] text-slate-300">
                  هزینه: {activeCost.materials} مواد | {activeCost.energy} انرژی |{' '}
                  {activeCost.gold} طلا
                </span>
              )}
              <button
                type="button"
                disabled={
                  !activePlacedNode.unlocked ||
                  activePlacedNode.isMaxed ||
                  !canAffordActive
                }
                onClick={() => onResearchNode(activePlacedNode.node.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  !activePlacedNode.unlocked ||
                  activePlacedNode.isMaxed ||
                  !canAffordActive
                    ? 'cursor-not-allowed bg-slate-800 text-slate-500'
                    : 'bg-indigo-600 text-white hover:bg-indigo-500'
                }`}
              >
                {activePlacedNode.isMaxed ? 'تکمیل شده' : 'ارتقای سریع'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default TechTreeVisualization;
