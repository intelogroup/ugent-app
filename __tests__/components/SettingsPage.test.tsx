/**
 * The /settings page (UI revamp, study §8–9): the Account tab shows the
 * real signed-in identity as read-only rows (name, email, role chip) —
 * never the old blank disabled inputs; Notifications ride the Toggle
 * primitive; Billing keeps the PR #8 entitlement block on the foundation
 * grammar; loading states are skeletons.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import SettingsPage from '@/app/settings/page';
import { createClient } from '@/lib/supabase/client';

vi.mock('@/components/DashboardLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/lib/supabase/client', () => ({ createClient: vi.fn() }));

const mockCreateClient = vi.mocked(createClient);
const mockGetUser = vi.fn();

function userWith(partial: Record<string, unknown>) {
  return {
    id: 'user-1',
    email: 'ada@example.com',
    user_metadata: {},
    ...partial,
  };
}

const FREE_STATUS = {
  planId: 'free',
  planName: 'Free',
  planPriceMonthlyUsd: 0,
  status: 'none',
  monthlyCapMinutes: 0,
  monthlyUsedMinutes: 0,
  monthlyRemainingMinutes: 0,
  trialGrantedMinutes: 15,
  trialUsedMinutes: 0,
  trialRemainingMinutes: 15,
  periodEnd: '2027-01-31T00:00:00.000Z',
  hasBillingAccount: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  mockCreateClient.mockReturnValue({ auth: { getUser: mockGetUser } } as never);
  mockGetUser.mockResolvedValue({ data: { user: userWith({}) } });
  global.fetch = vi.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => FREE_STATUS,
  })) as never;
});

describe('/settings — Account tab', () => {
  it('renders the session identity as read-only text with the identity line — no blank inputs', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: userWith({ user_metadata: { full_name: 'Ada Lovelace' } }) },
    });
    const { container } = render(<SettingsPage />);

    expect(await screen.findByText('ada@example.com')).toBeInTheDocument();
    expect(screen.getAllByText('Ada Lovelace').length).toBeGreaterThan(0);
    // Deslop P6 (SS6.10): the role chip became a plain identity line.
    expect(screen.getByText('Student account')).toBeInTheDocument();
    expect(screen.getByText('Managed by your sign-in')).toBeInTheDocument();
    // The old defect: Email/Name as disabled inputs showing nothing.
    expect(container.querySelectorAll('input')).toHaveLength(0);
  });

  it('falls back to the email prefix when the metadata carries no name', async () => {
    render(<SettingsPage />);
    expect(await screen.findByText('ada@example.com')).toBeInTheDocument();
    expect(screen.getAllByText('ada').length).toBeGreaterThan(0);
  });

  it('shows a skeleton while the identity loads — no blank form flash', () => {
    mockGetUser.mockReturnValue(new Promise(() => {}));
    render(<SettingsPage />);
    expect(screen.getByLabelText('Loading list')).toBeInTheDocument();
    expect(screen.queryByText('Account Information')).not.toBeInTheDocument();
  });
});

describe('/settings — Notifications tab', () => {
  it('renders the three preferences as foundation switches, on by default, and flips locally', async () => {
    render(<SettingsPage />);
    fireEvent.click(screen.getByRole('tab', { name: /notifications/i }));

    // Deslop P6 (SS6.12): rows name the event and cadence.
    const email = screen.getByRole('switch', { name: 'Weekly progress email' });
    expect(email).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('switch', { name: 'Daily study reminder' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('switch', { name: 'Clea insights' })).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(email);
    expect(screen.getByRole('switch', { name: 'Weekly progress email' })).toHaveAttribute('aria-checked', 'false');
  });
});

describe('/settings — Billing tab', () => {
  it('keeps the entitlement block: plan, trial minutes, upgrade path', async () => {
    render(<SettingsPage />);
    fireEvent.click(screen.getByRole('tab', { name: /billing/i }));

    expect(await screen.findByText('Live avatar minutes')).toBeInTheDocument();
    expect(
      screen.getAllByText((_, el) => (el?.textContent ?? '').includes('one-time trial minutes remaining')).length,
    ).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'Upgrade' })).toHaveAttribute('href', '/pricing');
  });
});

describe('/settings — Security tab', () => {
  it('keeps the password affordance without vendor copy', async () => {
    render(<SettingsPage />);
    fireEvent.click(screen.getByRole('tab', { name: /security/i }));
    // Deslop P6 (SS6.13): the vendor name is out of the copy.
    expect(screen.getByText('Managed securely through your sign-in provider.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Change Password' })).toBeInTheDocument();
  });
});
