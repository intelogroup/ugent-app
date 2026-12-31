/**
 * CleaVerdict: the quiz verdict grammar (emerald = correct, danger =
 * incorrect, tint field + icon + heading) applied to a graded
 * check_answer result in Clea's transcript, with the student's
 * submitted answer.
 */
import { render, screen } from '@testing-library/react';
import { CleaVerdict } from '@/components/clea/CleaVerdict';

describe('CleaVerdict', () => {
  it('renders a correct verdict with the submitted answer', () => {
    render(<CleaVerdict correct submitted="B" />);
    const strip = screen.getByTestId('clea-verdict');
    expect(strip).toHaveTextContent('Correct');
    expect(strip).toHaveTextContent('your answer: B');
    expect(strip.className).toContain('bg-emerald-50');
  });

  it('renders an incorrect verdict in the danger grammar', () => {
    render(<CleaVerdict correct={false} submitted="A" />);
    const strip = screen.getByTestId('clea-verdict');
    expect(strip).toHaveTextContent('Incorrect');
    expect(strip).toHaveTextContent('your answer: A');
    expect(strip.className).toContain('bg-danger-tint');
  });

  it('omits the answer line when the submission is unknown', () => {
    render(<CleaVerdict correct />);
    expect(screen.queryByText(/your answer/)).not.toBeInTheDocument();
  });
});
