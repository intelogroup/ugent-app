/**
 * AnswerRow (UI revamp, Quiz PR — study §11).
 * The contract under test is the state grammar: the student must be able
 * to tell default / selected / correct / incorrect / muted apart by the
 * row's rendered classes and chip, and a submitted row can never fire a
 * selection. Distinct verdict styling is also the regression the old
 * string-literal quiz-feedback test guarded — now against the real
 * component instead of copied class strings.
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { AnswerRow, answerRowState } from '@/components/quiz/AnswerRow';

const base = { letter: 'B', text: 'Option Two', onSelect: jest.fn() };

describe('answerRowState', () => {
  it('maps the verdict inputs to the five states', () => {
    expect(answerRowState({ selected: false, submitted: false, isCorrect: false })).toBe('default');
    expect(answerRowState({ selected: true, submitted: false, isCorrect: false })).toBe('selected');
    expect(answerRowState({ selected: true, submitted: true, isCorrect: true })).toBe('correct');
    expect(answerRowState({ selected: false, submitted: true, isCorrect: true })).toBe('correct');
    expect(answerRowState({ selected: true, submitted: true, isCorrect: false })).toBe('incorrect');
    expect(answerRowState({ selected: false, submitted: true, isCorrect: false })).toBe('muted');
  });
});

describe('AnswerRow rendering', () => {
  beforeEach(() => jest.clearAllMocks());

  it('default: letter chip, neutral surface, click selects', () => {
    render(<AnswerRow {...base} selected={false} submitted={false} isCorrect={false} />);
    const row = screen.getByRole('button', { name: /Option Two/ });
    expect(row).toHaveAttribute('data-state', 'default');
    expect(row).not.toBeDisabled();
    expect(screen.getByText('B')).toBeInTheDocument();
    fireEvent.click(row);
    expect(base.onSelect).toHaveBeenCalledTimes(1);
  });

  it('selected: action ring + tint, chip filled action, aria-pressed', () => {
    render(<AnswerRow {...base} selected submitted={false} isCorrect={false} />);
    const row = screen.getByRole('button', { name: /Option Two/ });
    expect(row).toHaveAttribute('data-state', 'selected');
    expect(row).toHaveClass('bg-action-tint', 'ring-action');
    expect(row).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('B').closest('span')).toHaveClass('bg-action');
  });

  it('correct: success tint + check chip, disabled, no re-selection', () => {
    render(<AnswerRow {...base} selected submitted isCorrect />);
    const row = screen.getByRole('button', { name: /Option Two/ });
    expect(row).toHaveAttribute('data-state', 'correct');
    expect(row).toHaveClass('bg-emerald-50');
    expect(row).toBeDisabled();
    expect(row.querySelector('svg')).not.toBeNull();
    fireEvent.click(row);
    expect(base.onSelect).not.toHaveBeenCalled();
  });

  it('revealed correct: the key shows correct even when another row was picked', () => {
    render(<AnswerRow {...base} selected={false} submitted isCorrect />);
    const row = screen.getByRole('button', { name: /Option Two/ });
    expect(row).toHaveAttribute('data-state', 'correct');
    expect(row).toHaveClass('bg-emerald-50');
  });

  it('incorrect: danger tint on the student\u2019s wrong pick', () => {
    render(<AnswerRow {...base} selected submitted isCorrect={false} />);
    const row = screen.getByRole('button', { name: /Option Two/ });
    expect(row).toHaveAttribute('data-state', 'incorrect');
    expect(row).toHaveClass('bg-danger-tint');
    expect(row).toBeDisabled();
    expect(row.querySelector('svg')).not.toBeNull();
  });

  it('muted: an unpicked wrong option fades to the faint tier, letter intact', () => {
    render(<AnswerRow {...base} selected={false} submitted isCorrect={false} />);
    const row = screen.getByRole('button', { name: /Option Two/ });
    expect(row).toHaveAttribute('data-state', 'muted');
    expect(row).toHaveClass('opacity-60');
    expect(screen.getByText('B')).toBeInTheDocument();
  });

  it('correct and incorrect rows never share the same styling', () => {
    const { unmount } = render(<AnswerRow {...base} selected submitted isCorrect />);
    const correctClass = screen.getByRole('button', { name: /Option Two/ }).className;
    unmount();
    render(<AnswerRow {...base} selected submitted isCorrect={false} />);
    const incorrectClass = screen.getByRole('button', { name: /Option Two/ }).className;
    expect(correctClass).not.toBe(incorrectClass);
  });
});
