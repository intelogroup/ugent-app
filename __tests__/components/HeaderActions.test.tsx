/**
 * The landing header's auth action (leftover fix): the landing page's
 * own header said "Sign in" even for a signed-in user. It now mirrors
 * the pricing header (PR #14) — session state from /api/billing/status,
 * "Go to dashboard" when signed in, and a skeleton while the check is
 * in flight so "Sign in" never flashes at a signed-in visitor.
 */
import { render, screen } from '@testing-library/react';
import HeaderActions from '@/components/landing/HeaderActions';

function mockStatusFetch(result: { status: number }) {
  global.fetch = vi.fn(async () => ({
    status: result.status,
    ok: result.status >= 200 && result.status < 300,
    json: async () => ({}),
  })) as never;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('landing HeaderActions', () => {
  it('signed in → "Go to dashboard", not "Sign in"', async () => {
    mockStatusFetch({ status: 200 });
    render(<HeaderActions />);
    expect(await screen.findByRole('link', { name: 'Go to dashboard' })).toHaveAttribute(
      'href',
      '/dashboard',
    );
    expect(screen.queryByRole('link', { name: 'Sign in' })).not.toBeInTheDocument();
  });

  it('signed out → "Sign in"', async () => {
    mockStatusFetch({ status: 401 });
    render(<HeaderActions />);
    expect(await screen.findByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/auth/login',
    );
  });

  it('while the status check is in flight, neither label renders — a skeleton holds the slot', () => {
    global.fetch = vi.fn(() => new Promise(() => {})) as never;
    render(<HeaderActions />);
    expect(screen.queryByRole('link', { name: 'Sign in' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Go to dashboard' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Loading')).toBeInTheDocument();
  });
});
