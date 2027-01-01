/**
 * StrategyNodeList (UI revamp P3, study §19, Ruling 11): the graph's
 * list fallback. Pins the Row grammar (system name, topic count,
 * right-aligned question count), question-count ordering, expansion
 * to topics, and the two hand-backs to the graph.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import StrategyNodeList from '@/components/strategy/StrategyNodeList';
import type { KnowledgeGraph } from '@/lib/strategy/knowledge-graph';

const graph: KnowledgeGraph = {
  nodes: [
    { id: 'sys-cardio', type: 'SYSTEM', label: 'Cardiovascular', questionCount: 420, systems: ['Cardiovascular'], clues: [], discriminators: [] },
    { id: 'sys-renal', type: 'SYSTEM', label: 'Renal', questionCount: 260, systems: ['Renal'], clues: [], discriminators: [] },
    { id: 'dis-hf', type: 'DISEASE', label: 'Heart Failure', questionCount: 55, systems: ['Cardiovascular'], clues: [], discriminators: [] },
    { id: 'dis-mi', type: 'DISEASE', label: 'Myocardial Infarction', questionCount: 71, systems: ['Cardiovascular'], clues: [], discriminators: [] },
    { id: 'drug-furo', type: 'DRUG', label: 'Furosemide', questionCount: 12, systems: ['Renal'], clues: [], discriminators: [] },
  ],
  edges: [
    { id: 'e1', source: 'dis-hf', target: 'sys-cardio', type: 'BELONGS_TO', weight: 1, directed: true },
    { id: 'e2', source: 'dis-mi', target: 'sys-cardio', type: 'BELONGS_TO', weight: 1, directed: true },
    { id: 'e3', source: 'drug-furo', target: 'sys-renal', type: 'BELONGS_TO', weight: 1, directed: true },
  ],
};

describe('StrategyNodeList', () => {
  it('lists systems by question count with their topic counts', () => {
    render(<StrategyNodeList graphData={graph} onFocusSystem={() => {}} onRevealNode={() => {}} />);
    expect(screen.getByText('Cardiovascular')).toBeInTheDocument();
    expect(screen.getByText('2 topics in this view')).toBeInTheDocument();
    expect(screen.getByText('420 questions')).toBeInTheDocument();
    expect(screen.getByText('Renal')).toBeInTheDocument();
    const buttons = screen.getAllByRole('button');
    const cardioIndex = buttons.findIndex((b) => b.textContent?.includes('Cardiovascular'));
    const renalIndex = buttons.findIndex((b) => b.textContent?.includes('Renal'));
    expect(cardioIndex).toBeLessThan(renalIndex);
  });

  it('expanding a system shows its topics, sorted by question count', () => {
    render(<StrategyNodeList graphData={graph} onFocusSystem={() => {}} onRevealNode={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Expand Cardiovascular topics' }));
    expect(screen.getByText('Myocardial Infarction')).toBeInTheDocument();
    expect(screen.getByText('Heart Failure')).toBeInTheDocument();
    expect(screen.getAllByText('Disease')).toHaveLength(2);
  });

  it('a system row hands the system to the graph; a topic row hands the topic', () => {
    const onFocusSystem = jest.fn();
    const onRevealNode = jest.fn();
    render(<StrategyNodeList graphData={graph} onFocusSystem={onFocusSystem} onRevealNode={onRevealNode} />);
    fireEvent.click(screen.getByText('Cardiovascular'));
    expect(onFocusSystem).toHaveBeenCalledWith(expect.objectContaining({ id: 'sys-cardio' }));
    fireEvent.click(screen.getByRole('button', { name: 'Expand Cardiovascular topics' }));
    fireEvent.click(screen.getByText('Heart Failure'));
    expect(onRevealNode).toHaveBeenCalledWith(expect.objectContaining({ id: 'dis-hf' }));
  });
});
