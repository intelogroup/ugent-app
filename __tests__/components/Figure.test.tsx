/**
 * Figure primitive (UI revamp foundations, study §12).
 * The contract under test: a broken or missing image NEVER renders the
 * browser's broken-image glyph — it renders the designed failure tile;
 * a loading image reserves its slot with a skeleton; a loaded image shows.
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { Figure } from '@/components/ui/Figure';

describe('Figure', () => {
  it('shows the skeleton slot while the image is loading', () => {
    render(<Figure src="https://example.com/chart.png" alt="Plasma concentration curves" />);
    expect(screen.getByTestId('figure-loading')).toBeInTheDocument();
    expect(screen.queryByText('Figure unavailable')).not.toBeInTheDocument();
  });

  it('reveals the image once it loads', () => {
    render(<Figure src="https://example.com/chart.png" alt="Plasma concentration curves" />);
    const img = screen.getByAltText('Plasma concentration curves');
    fireEvent.load(img);
    expect(screen.queryByTestId('figure-loading')).not.toBeInTheDocument();
    expect(img).toHaveClass('opacity-100');
  });

  it('renders the designed failure tile when the image errors', () => {
    render(<Figure src="https://example.com/dead.png" alt="Plasma concentration curves" />);
    fireEvent.error(screen.getByAltText('Plasma concentration curves'));
    expect(screen.getByText('Figure unavailable')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Figure unavailable: Plasma concentration curves/ })).toBeInTheDocument();
    // The broken <img> itself is gone — no browser broken-image glyph.
    expect(screen.queryByAltText('Plasma concentration curves')).not.toBeInTheDocument();
  });

  it('renders the failure tile immediately when src is missing', () => {
    render(<Figure src={null} alt="Missing figure" />);
    expect(screen.getByText('Figure unavailable')).toBeInTheDocument();
  });

  it('offers retry only when the caller provides one, and calls it', () => {
    const onRetry = jest.fn();
    render(<Figure src={null} alt="Missing figure" onRetry={onRetry} />);
    fireEvent.click(screen.getByRole('button', { name: /Retry/ }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('shows no retry button without an onRetry handler', () => {
    render(<Figure src={null} alt="Missing figure" />);
    expect(screen.queryByRole('button', { name: /Retry/ })).not.toBeInTheDocument();
  });

  it('renders the figure label and caption', () => {
    render(
      <Figure
        src="https://example.com/chart.png"
        alt="Curves"
        figureLabel="Figure 1"
        caption="Red: drug A. Blue: drug B."
      />,
    );
    expect(screen.getByText(/Figure 1/)).toBeInTheDocument();
    expect(screen.getByText(/Red: drug A\. Blue: drug B\./)).toBeInTheDocument();
  });
});
