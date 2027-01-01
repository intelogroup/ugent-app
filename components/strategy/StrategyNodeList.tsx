'use client';

import { useMemo, useState } from 'react';
import { ChevronRightIcon } from '@heroicons/react/24/outline';
import { Row } from '@/components/ui';
import type {
  KnowledgeGraph,
  KnowledgeGraphNode,
  KnowledgeGraphNodeType,
} from '@/lib/strategy/knowledge-graph';

/**
 * StrategyNodeList — UI revamp P3 (study §19, Ruling 11).
 *
 * The graph's list fallback: the same data as the explorer canvas,
 * browsable by students who think in lists. Systems as foundation
 * Rows (identity left, right-aligned tabular question count), each
 * expandable to its topics in the same grammar. Picking a row hands
 * the node back to the graph — focus for a system, reveal for a
 * topic — so the list is a way in, not a second product.
 */

const TYPE_LABELS: Record<KnowledgeGraphNodeType, string> = {
  SYSTEM: 'System',
  DISEASE: 'Disease',
  PRINCIPLE: 'Principle',
  DRUG: 'Drug',
  PATHOGEN: 'Pathogen',
  SYNDROME: 'Syndrome',
  CONCEPT: 'Concept',
};

interface StrategyNodeListProps {
  graphData: KnowledgeGraph;
  onFocusSystem: (node: KnowledgeGraphNode) => void;
  onRevealNode: (node: KnowledgeGraphNode) => void;
}

export default function StrategyNodeList({ graphData, onFocusSystem, onRevealNode }: StrategyNodeListProps) {
  const [expandedSystemId, setExpandedSystemId] = useState<string | null>(null);

  const systems = useMemo(
    () =>
      graphData.nodes
        .filter((node) => node.type === 'SYSTEM')
        .sort((a, b) => b.questionCount - a.questionCount),
    [graphData.nodes],
  );

  const childrenBySystem = useMemo(() => {
    const map = new Map<string, KnowledgeGraphNode[]>();
    const nodeById = new Map(graphData.nodes.map((node) => [node.id, node]));
    for (const edge of graphData.edges) {
      if (edge.type !== 'BELONGS_TO') continue;
      const child = nodeById.get(edge.source);
      if (!child || child.type === 'SYSTEM') continue;
      const list = map.get(edge.target) ?? [];
      list.push(child);
      map.set(edge.target, list);
    }
    for (const list of map.values()) list.sort((a, b) => b.questionCount - a.questionCount);
    return map;
  }, [graphData]);

  if (systems.length === 0) {
    return (
      <div className="card p-8 text-center text-sm text-neutral-400">
        No systems in the graph yet.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
      {systems.map((system) => {
        const children = childrenBySystem.get(system.id) ?? [];
        const expanded = expandedSystemId === system.id;
        return (
          <div key={system.id} className="border-b border-neutral-200/70 last:border-b-0">
            <div className="flex items-stretch">
              <button
                type="button"
                aria-expanded={expanded}
                aria-label={`${expanded ? 'Collapse' : 'Expand'} ${system.label} topics`}
                onClick={() => setExpandedSystemId(expanded ? null : system.id)}
                className="pressable grid w-11 flex-none place-items-center text-neutral-400 transition-colors hover:bg-action-soft hover:text-ink"
              >
                <ChevronRightIcon className={`h-4 w-4 transition-transform duration-150 ${expanded ? 'rotate-90' : ''}`} />
              </button>
              <div className="min-w-0 flex-1">
                <Row
                  title={system.label}
                  meta={`${children.length} topics in this view`}
                  value={`${system.questionCount.toLocaleString()} questions`}
                  onClick={() => onFocusSystem(system)}
                />
              </div>
            </div>
            {expanded && (
              <div className="border-t border-neutral-200/70 bg-neutral-50/60 pl-11">
                {children.length === 0 ? (
                  <p className="px-1 py-3 text-caption text-text-muted">No topics mapped to this system yet.</p>
                ) : (
                  children.map((child) => (
                    <Row
                      key={child.id}
                      title={child.label}
                      meta={TYPE_LABELS[child.type]}
                      value={`${child.questionCount.toLocaleString()} questions`}
                      onClick={() => onRevealNode(child)}
                    />
                  ))
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
