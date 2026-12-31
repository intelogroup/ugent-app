/**
 * AvatarTile (UI revamp, Ruling 8): the contained avatar tile and its
 * designed states. The contract under test: the tile always shows its
 * phase label; the capped state is an alert carrying the cap message
 * and the upgrade path (the face does not start at cap — PR #8/#9);
 * media and controls render inside the tile box.
 */
import { render, screen } from '@testing-library/react';
import { AvatarTile } from '@/components/clea/AvatarTile';

const renderTile = (props: Partial<React.ComponentProps<typeof AvatarTile>> = {}) =>
  render(
    <AvatarTile phase="idle" {...props}>
      <div data-testid="face-media" />
    </AvatarTile>,
  );

describe('AvatarTile', () => {
  it('renders the media inside a fixed-aspect tile with the idle label', () => {
    renderTile();
    expect(screen.getByTestId('avatar-tile')).toBeInTheDocument();
    expect(screen.getByTestId('face-media')).toBeInTheDocument();
    expect(screen.getByText('Idle')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('labels the connecting, listening and speaking phases', () => {
    const { rerender } = renderTile({ phase: 'connecting' });
    expect(screen.getByText('Connecting…')).toBeInTheDocument();
    rerender(
      <AvatarTile phase="listening">
        <div />
      </AvatarTile>,
    );
    expect(screen.getByText('Listening…')).toBeInTheDocument();
    rerender(
      <AvatarTile phase="speaking">
        <div />
      </AvatarTile>,
    );
    expect(screen.getByText('Speaking…')).toBeInTheDocument();
  });

  it('capped state is an alert with the cap message and the upgrade path', () => {
    renderTile({
      phase: 'capped',
      capMessage: 'Your free avatar minutes are used up.',
    });
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Live minutes used up');
    expect(alert).toHaveTextContent('Your free avatar minutes are used up.');
    expect(screen.getByRole('link', { name: 'View plans' })).toHaveAttribute('href', '/pricing');
  });

  it('capped state falls back to a default cap message when none is passed', () => {
    renderTile({ phase: 'capped' });
    expect(screen.getByRole('alert')).toHaveTextContent(/live avatar minutes/);
  });

  it('shows a session notice under the tile when one is set', () => {
    renderTile({ notice: 'Avatar is unavailable right now. You can keep chatting.' });
    expect(screen.getByText(/Avatar is unavailable right now/)).toBeInTheDocument();
  });

  it('renders the controls inside the tile', () => {
    render(
      <AvatarTile phase="idle" controls={<button type="button">Close avatar</button>}>
        <div />
      </AvatarTile>,
    );
    expect(screen.getByRole('button', { name: 'Close avatar' })).toBeInTheDocument();
  });
});
