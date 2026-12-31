'use client';

import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import DashboardLayout from '@/components/DashboardLayout';
import Avatar from '@/components/Avatar';
import BillingTab from '@/components/BillingTab';
import { Chip, RowsSkeleton, Tabs, Toggle, Button } from '@/components/ui';
import { createClient } from '@/lib/supabase/client';
import {
  UserIcon,
  BellIcon,
  ShieldCheckIcon,
  Cog6ToothIcon,
  CreditCardIcon
} from '@heroicons/react/24/outline';

const TABS = [
  { id: 'account', label: 'Account', icon: UserIcon },
  { id: 'billing', label: 'Billing', icon: CreditCardIcon },
  { id: 'notifications', label: 'Notifications', icon: BellIcon },
  { id: 'security', label: 'Security', icon: ShieldCheckIcon },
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
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Header */}
        <div>
          <div className="flex items-center gap-3 mb-2">
            <Cog6ToothIcon className="w-8 h-8 text-neutral-400" />
            <h1 className="text-3xl font-bold text-neutral-900">Settings</h1>
          </div>
          <p className="text-neutral-600">Manage your account preferences and settings</p>
        </div>

        {/* Tabs */}
        <Tabs tabs={TABS} value={activeTab} onChange={setActiveTab} ariaLabel="Settings sections" />

        {/* Content */}
        <div className="space-y-6">
          {activeTab === 'account' && (
            <>
              {identityState === 'loading' ? (
                <RowsSkeleton rows={3} />
              ) : identityState === 'failed' || !user ? (
                <div className="card">
                  <h2 className="text-xl font-semibold text-neutral-900 mb-2">Account Information</h2>
                  <p className="text-sm text-neutral-600">
                    We could not load your account details. Please refresh the page.
                  </p>
                </div>
              ) : (
                <div className="card">
                  <h2 className="text-xl font-semibold text-neutral-900 mb-4">Account Information</h2>
                  <div className="space-y-4">
                    <div className="flex items-center gap-4 pb-4 border-b border-neutral-100">
                      <Avatar
                        size="lg"
                        user={{
                          id: user.id,
                          firstName: displayNameFor(user),
                          profilePictureUrl: user.user_metadata?.avatar_url ?? null,
                        }}
                      />
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium text-neutral-900">{displayNameFor(user)}</p>
                        <Chip>Student</Chip>
                      </div>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-neutral-700 mb-1">Email</p>
                      <p className="text-body text-ink">{user.email}</p>
                      <p className="text-xs text-neutral-500 mt-1">Managed by your sign-in</p>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-neutral-700 mb-1">Name</p>
                      <p className="text-body text-ink">{displayNameFor(user)}</p>
                      <p className="text-xs text-neutral-500 mt-1">Contact support to update your name</p>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {activeTab === 'billing' && <BillingTab />}

          {activeTab === 'notifications' && (
            <div className="card">
              <h2 className="text-xl font-semibold text-neutral-900 mb-4">Notification Preferences</h2>
              <div>
                <div className="border-b border-neutral-100 py-3">
                  <Toggle
                    label="Email Notifications"
                    description="Receive updates about your progress"
                    checked={emailNotifications}
                    onChange={setEmailNotifications}
                  />
                </div>
                <div className="border-b border-neutral-100 py-3">
                  <Toggle
                    label="Study Reminders"
                    description="Get reminded to study daily"
                    checked={studyReminders}
                    onChange={setStudyReminders}
                  />
                </div>
                <div className="py-3">
                  <Toggle
                    label="AI Insights"
                    description="Recommendations from your attempt history"
                    checked={aiInsights}
                    onChange={setAiInsights}
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'security' && (
            <div className="card">
              <h2 className="text-xl font-semibold text-neutral-900 mb-4">Security Settings</h2>
              <div className="space-y-4">
                <div>
                  <h3 className="font-medium text-neutral-900 mb-2">Password</h3>
                  <p className="text-sm text-neutral-600 mb-4">
                    Use Supabase authentication to manage your password securely.
                  </p>
                  <Button variant="ghost">Change Password</Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
