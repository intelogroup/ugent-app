/**
 * The landing hero (UI revamp P3, study §16, Ruling 10: product-first).
 * The hero visual is a real question from the live bank (id 0095b37b)
 * graded in the quiz's own answer-row grammar — the student's pick (A)
 * incorrect, the key (E) correct — with Clea's refeeding explanation
 * beside it. No invented question, no fake stats.
 */
import { render, screen } from '@testing-library/react';
import HeroProduct from '@/components/landing/HeroProduct';

describe('HeroProduct', () => {
  it('shows the real bank question with its subject, system, and full stem', () => {
    render(<HeroProduct />);
    expect(screen.getByText(/Physiology · Endocrine/)).toBeInTheDocument();
    expect(
      screen.getByText(/serum phosphate concentration of 0\.5 mg\/dL/),
    ).toBeInTheDocument();
    expect(screen.getByText(/marked muscle weakness/)).toBeInTheDocument();
  });

  it('renders all five options in the submitted grammar: pick incorrect, key correct', () => {
    render(<HeroProduct />);
    const options = [
      'Decreased renal proximal tubular reabsorption',
      'Increased colonic excretion of phosphate',
      'Increased extracellular binding with calcium',
      'Increased uptake by bone cells',
      'Redistribution of phosphate into hepatic and muscle cells',
    ];
    for (const text of options) expect(screen.getByText(text)).toBeInTheDocument();

    const picked = screen.getByText(options[0]).closest('button');
    expect(picked?.dataset.state).toBe('incorrect');
    const key = screen.getByText(options[4]).closest('button');
    expect(key?.dataset.state).toBe('correct');
  });

  it("Clea's half explains the mechanism — refeeding, not renal wasting", () => {
    render(<HeroProduct />);
    expect(screen.getByText('Why not renal wasting?')).toBeInTheDocument();
    expect(screen.getByText(/classic refeeding syndrome/)).toBeInTheDocument();
  });
});
