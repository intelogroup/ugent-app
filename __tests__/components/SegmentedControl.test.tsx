/**
 * SegmentedControl (UI revamp, Quiz PR — study §8/§9).
 * The mode/preset switch grammar: exactly one option is checked, the
 * active option wears the action accent, and choosing fires onChange.
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { SegmentedControl } from '@/components/ui/SegmentedControl';

describe('SegmentedControl', () => {
  it('marks the active option and fires onChange with the chosen value', () => {
    const onChange = jest.fn();
    render(
      <SegmentedControl
        ariaLabel="Test mode"
        value="timed"
        onChange={onChange}
        options={[
          { value: 'timed', label: 'Timed', description: 'Exam pace · countdown' },
          { value: 'tutor', label: 'Tutor', description: 'Practice pace · elapsed' },
        ]}
      />,
    );
    const timed = screen.getByRole('radio', { name: /Timed/ });
    const tutor = screen.getByRole('radio', { name: /Tutor/ });
    expect(timed).toHaveAttribute('aria-checked', 'true');
    // Deslop P0: selection is material + ink, never a saturated fill.
    expect(timed).toHaveClass('bg-background-primary');
    expect(timed).toHaveClass('text-ink');
    expect(timed).not.toHaveClass('bg-action');
    expect(tutor).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText('Exam pace · countdown')).toBeInTheDocument();

    fireEvent.click(tutor);
    expect(onChange).toHaveBeenCalledWith('tutor');
  });

  it('renders compact options without descriptions', () => {
    render(
      <SegmentedControl
        ariaLabel="Question count"
        size="sm"
        value="20"
        onChange={jest.fn()}
        options={[
          { value: '10', label: '10' },
          { value: '20', label: '20' },
        ]}
      />,
    );
    expect(screen.getByRole('radio', { name: '20' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: '10' })).toHaveAttribute('aria-checked', 'false');
  });
});
