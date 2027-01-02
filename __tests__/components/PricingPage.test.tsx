/**
 * The /pricing page (UI revamp, study §15, Ruling 9): the header reflects
 * the visitor's auth state, Pro carries the Recommended treatment, the
 * signed-in user's own plan reads as a quiet "Current plan" state, and
 * every action is the foundation Button with real states.
 */
import { render, screen } from '@testing-library/react';
import PricingPage from '@/app/pricing/page';

function mockStatusFetch(result: { status: number; body?: unknown }) {
  global.fetch = vi.fn(async () => ({
    status: result.status,
    ok: result.status >= 200 && result.status < 300,
    json: async () => result.body ?? {},
  })) as never;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('/pricing — signed out', () => {
  beforeEach(() => mockStatusFetch({ status: 401 }));

  it('offers Sign in in the header and Start free on the Free card', async () => {
    render(<PricingPage />);
    expect(await screen.findByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/auth/login');
    expect(screen.getByRole('button', { name: 'Start free' })).toBeEnabled();
    expect(screen.queryByText('Current plan')).not.toBeInTheDocument();
  });

  it('marks Pro as the recommended tier', async () => {
    render(<PricingPage />);
    expect(await screen.findByText('Recommended')).toBeInTheDocument();
    // Deslop P6 (SS6.17): the CTA carries the total.
    expect(screen.getByRole('button', { name: 'Start Pro · $49/mo' })).toHaveClass('btn-primary');
    expect(screen.getByRole('button', { name: 'Start Premium · $99/mo' })).toHaveClass('btn-secondary');
  });
});

describe('/pricing — signed in on Free', () => {
  beforeEach(() => mockStatusFetch({ status: 200, body: { planId: 'free', planName: 'Free' } }));

  it('replaces Sign in with the dashboard link once the session is known', async () => {
    render(<PricingPage />);
    expect(await screen.findByRole('link', { name: 'Go to dashboard' })).toHaveAttribute('href', '/dashboard');
    expect(screen.queryByRole('link', { name: 'Sign in' })).not.toBeInTheDocument();
  });

  it('shows the Free column as the current plan — chip only, no duplicate button', async () => {
    render(<PricingPage />);
    // Deslop P6 (SS6.17): the duplicate disabled "Current plan" button is
    // cut; the chip alone carries the state.
    expect(await screen.findByText('Current plan')).toBeInTheDocument();
    expect(screen.getAllByText('Current plan')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Current plan' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start Pro · $49/mo' })).toBeEnabled();
  });
});

describe('/pricing — signed in on Pro', () => {
  beforeEach(() => mockStatusFetch({ status: 200, body: { planId: 'pro', planName: 'Pro' } }));

  it('moves the current-plan state to Pro and keeps Premium purchasable', async () => {
    render(<PricingPage />);
    expect(await screen.findByText('Current plan')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Current plan' })).not.toBeInTheDocument();
    expect(screen.getByText('Recommended')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start Premium · $99/mo' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Start free' })).toBeEnabled();
  });
});

describe('/pricing — status still loading', () => {
  it('never flashes Sign in at a signed-in user', () => {
    global.fetch = vi.fn(() => new Promise(() => {})) as never;
    render(<PricingPage />);
    expect(screen.queryByRole('link', { name: 'Sign in' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Loading')).toBeInTheDocument();
  });
});
