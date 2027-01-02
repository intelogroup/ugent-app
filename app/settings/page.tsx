'use client';

import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import DashboardLayout from '@/components/DashboardLayout';
import Avatar from '@/components/Avatar';
import BillingTab from '@/components/BillingTab';
import { RowsSkeleton, Tabs, Toggle, Button } from '@/components/ui';
import { createClient } from '@/lib/supabase/client';
const TABS = [
  { id: 'account', label: 'Account' },
  { id: 'billing', label: 'Billing' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'security', label: 'Security' },
];

/**
 * The signed-in identity, derived the same way the sidebar derives it:
 * the name the account was created with (Supabase user metadata), falling
 * back to the email prefix. Presentation only — the Account tab shows
 * who you are; it edits nothing.
 */
function displayNameFor(user: User): string {
  const meta = user.user_metadata ?? {};
  const fromMeta = (meta.full_name as string) || (meta.name as string) || '';
  if (fromMeta.trim()) return fromMeta.trim();
  return user.email?.split('@')[0] ?? 'You';
}

export default function SettingsPage() {
  // Checkout success returns to /settings?tab=billing — honor it in the
  // initial tab.
  const [activeTab, setActiveTab] = useState(() =>
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('tab') === 'billing'
      ? 'billing'
      : 'account',
  );

  const [user, setUser] = useState<User | null>(null);
  const [identityState, setIdentityState] = useState<'loading' | 'ready' | 'failed'>('loading');

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (cancelled) return;
        setUser(data.user);
        setIdentityState(data.user ? 'ready' : 'failed');
      })
      .catch(() => {
        if (!cancelled) setIdentityState('failed');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Notification preferences are local-only today (the old tab persisted
  // nothing); the Toggle primitive is controlled, so the state lives here
  // with the same defaults the checkboxes shipped with.
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [studyReminders, setStudyReminders] = useState(true);
  const [aiInsights, setAiInsights] = useState(true);

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-[960px]">
        <h1 className="font-display text-3xl font-semibold text-ink">Settings</h1>

        {/* Phone keeps top tabs; desktop gets the section rail (SS6.10). */}
        <div className="mt-6 lg:hidden">
          <Tabs tabs={TABS} value={activeTab} onChange={setActiveTab} ariaLabel="Settings sections" />
        </div>

        <div className="mt-2 grid gap-10 lg:mt-8 lg:grid-cols-[180px_minmax(0,1fr)]">
          <nav aria-label="Settings sections" className="hidden lg:block">
            <ul className="space-y-1">
              {TABS.map((tab) => (
                <li key={tab.id}>
                  <button
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    aria-current={activeTab === tab.id ? 'page' : undefined}
                    className={`w-full border-l-2 py-2 pl-3 text-left text-sm transition-colors ${
                      activeTab === tab.id
                        ? 'border-action font-semibold text-ink'
                        : 'border-transparent text-text-muted hover:text-ink'
                    }`}
                  >
                    {tab.label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>

          <div className="min-w-0 space-y-6">
          {activeTab === 'account' && (
            <>
              {identityState === 'loading' ? (
                <RowsSkeleton rows={3} />
              ) : identityState === 'failed' || !user ? (
                <div>
                  <h2 className="text-xl font-semibold text-ink mb-2">Account</h2>
                  <p className="text-sm text-text-muted">
                    We could not load your account details. Please refresh the page.
                  </p>
                </div>
              ) : (
                <div>
                  <div className="flex items-center gap-4 border-b border-hairline pb-5">
                    <Avatar
                      size="lg"
                      user={{
                        id: user.id,
                        firstName: displayNameFor(user),
                        profilePictureUrl: user.user_metadata?.avatar_url ?? null,
                      }}
                    />
                    <div>
                      <p className="text-body font-semibold text-ink">{displayNameFor(user)}</p>
                      <p className="text-caption text-text-muted">Student account</p>
                    </div>
                  </div>
                  <dl>
                    <div className="grid grid-cols-[140px_minmax(0,1fr)] gap-4 border-b border-hairline py-4">
                      <dt className="text-sm font-medium text-text-muted">Email</dt>
                      <dd>
                        <p className="text-body text-ink">{user.email}</p>
                        <p className="mt-0.5 text-xs text-text-muted">Managed by your sign-in</p>
                      </dd>
                    </div>
                    <div className="grid grid-cols-[140px_minmax(0,1fr)] gap-4 border-b border-hairline py-4">
                      <dt className="text-sm font-medium text-text-muted">Name</dt>
                      <dd>
                        <p className="text-body text-ink">{displayNameFor(user)}</p>
                        <p className="mt-0.5 text-xs text-text-muted">Contact support to update your name</p>
                      </dd>
                    </div>
                    <div className="grid grid-cols-[140px_minmax(0,1fr)] gap-4 border-b border-hairline py-4">
                      <dt className="text-sm font-medium text-text-muted">Sign-in method</dt>
                      <dd>
                        <p className="text-body text-ink">
                          {(user.app_metadata?.provider as string) === 'google' ? 'Google' : 'Email and password'}
                        </p>
                      </dd>
                    </div>
                  </dl>
                </div>
              )}
            </>
          )}

          {activeTab === 'billing' && <BillingTab />}

          {activeTab === 'notifications' && (
            <div>
              <div className="border-b border-hairline py-3">
                <Toggle
                  label="Weekly progress email"
                  description="Your accuracy and study volume for the week, by email"
                  checked={emailNotifications}
                  onChange={setEmailNotifications}
                />
              </div>
              <div className="border-b border-hairline py-3">
                <Toggle
                  label="Daily study reminder"
                  description="One reminder on a day you have not studied yet"
                  checked={studyReminders}
                  onChange={setStudyReminders}
                />
              </div>
              <div className="py-3">
                <Toggle
                  label="Clea insights"
                  description="Recommendations from your attempt history"
                  checked={aiInsights}
                  onChange={setAiInsights}
                />
              </div>
            </div>
          )}

          {activeTab === 'security' && (
            <div className="grid grid-cols-[140px_minmax(0,1fr)] gap-4 border-b border-hairline py-4">
              <p className="text-sm font-medium text-text-muted">Password</p>
              <div>
                <p className="text-sm text-text-muted">
                  Managed securely through your sign-in provider.
                </p>
                <Button variant="ghost" className="mt-3">Change Password</Button>
              </div>
            </div>
          )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
