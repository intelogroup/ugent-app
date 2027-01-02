/**
 * CleaFigures: show_image results rendered through the foundations
 * Figure primitive — the same treatment as the quiz (reserved slot,
 * designed failure tile, caption) — numbered across the conversation.
 * CleaFigureReference is the transcript-side marker the /clea page
 * shows where the figure was requested.
 */
import { render, screen } from '@testing-library/react';
import { CleaFigureReference, CleaFigures } from '@/components/clea/CleaFigures';

describe('CleaFigures', () => {
  it('renders each image through Figure with its conversation number and caption', () => {
    render(
      <CleaFigures
        images={[
          { url: 'https://example.com/ecg.png', caption: 'Lead II rhythm strip', alt: 'ECG tracing' },
          { url: 'https://example.com/cxr.png', alt: 'Chest film' },
        ]}
        startIndex={1}
      />,
    );
    expect(screen.getByText(/Figure 2/)).toBeInTheDocument();
    expect(screen.getByText(/Lead II rhythm strip/)).toBeInTheDocument();
    expect(screen.getByText(/Figure 3/)).toBeInTheDocument();
    expect(screen.getByAltText('ECG tracing')).toBeInTheDocument();
    expect(screen.getByAltText('Chest film')).toBeInTheDocument();
  });

  it('renders nothing for an empty image list', () => {
    const { container } = render(<CleaFigures images={[]} startIndex={0} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('CleaFigureReference', () => {
  // Separator updated under the video-rules fix (audit V2, Rule 31):
  // product copy carries no em dashes; the reference reads with a comma.
  it('marks the figure in the transcript with its number and caption', () => {
    render(<CleaFigureReference index={0} caption="Chest film" />);
    expect(screen.getByText(/Figure 1 · Chest film, shown in the figure column/)).toBeInTheDocument();
  });

  it('omits the caption segment when there is no caption', () => {
    render(<CleaFigureReference index={4} />);
    expect(screen.getByText(/Figure 5, shown in the figure column/)).toBeInTheDocument();
  });
});
