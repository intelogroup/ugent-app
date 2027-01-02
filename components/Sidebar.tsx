'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { User } from '@supabase/supabase-js';
import {
  HomeIcon,
  PlusCircleIcon,
  ClipboardDocumentListIcon,
  ChartBarIcon,
  MagnifyingGlassIcon,
  TrophyIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  CommandLineIcon,
  AcademicCapIcon,
  CalendarDaysIcon,
  DocumentTextIcon,
  Cog6ToothIcon,
  UserIcon,
  ArrowRightOnRectangleIcon,
} from '@heroicons/react/24/outline';
import UgentLogo from './UgentLogo';
import Avatar from './Avatar';
import { useCleaAgent } from '@/lib/clea-agent-context';

const primaryLinks = [
  { name: 'Overview', href: '/dashboard', icon: HomeIcon },
  { name: 'Create Test', href: '/create-test', icon: PlusCircleIcon },
  { name: 'My Tests', href: '/tests', icon: ClipboardDocumentListIcon },
  { name: 'Curriculum', href: '/curriculum', icon: CalendarDaysIcon },
];

const insightLinks = [
  { name: 'Analytics', href: '/analytics', icon: ChartBarIcon },
  { name: 'Strategy Hub', href: '/strategy', icon: AcademicCapIcon },
  { name: 'Body Hub', href: '/hub', icon: UserIcon },
  { name: 'Disease Reference', href: '/diseases', icon: DocumentTextIcon },
  { name: 'Leaderboard', href: '/leaderboard', icon: TrophyIcon },
];

type SidebarProps = {
  collapsed: boolean;
  mobileOpen: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  onMobileClose: () => void;
  onSearchOpen: () => void;
};

export default function Sidebar({ collapsed, mobileOpen, onCollapsedChange, onMobileClose, onSearchOpen }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  // Clea rail presence (Deslop Ruling 7): her portrait, name, and state
  // live in the rail; this entry is the Live door now that the floating
  // round launcher is retired. Claiming the avatar surface opens the
  // conversation with her tile docked inside it.
  const { voiceSurface, setVoiceSurface } = useCleaAgent();
  const cleaLive = voiceSurface === 'avatar';
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => setUser(data.user));
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => subscription.subscription.unsubscribe();
  }, []);

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/auth/login');
  };

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <aside
      className={`fixed inset-y-0 left-0 z-50 flex flex-col bg-background-secondary py-5 transition-[width,padding,transform] duration-200 lg:z-30 ${
        collapsed ? 'w-[76px] px-3' : 'w-[264px] px-4'
      } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
    >
      <div className="flex items-center justify-between pb-5">
        <Link href="/dashboard" className={`flex items-center gap-2.5 ${collapsed ? 'mx-auto' : ''}`} aria-label="Ugent dashboard">
          <UgentLogo className="h-7 w-7" />
          {!collapsed && <span className="font-display text-[28px] font-semibold leading-none tracking-[-0.03em] text-[#141414]">ugent</span>}
        </Link>
        <button
          type="button"
          aria-label={mobileOpen ? 'Close navigation' : collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          onClick={() => (mobileOpen ? onMobileClose() : onCollapsedChange(!collapsed))}
          className={`grid h-7 w-7 place-items-center rounded-md border border-[#e5e5e5] bg-white text-[#969696] shadow-[0_1px_2px_rgba(28,28,28,0.03)] ${collapsed ? 'mx-auto' : ''}`}
        >
          {mobileOpen ? <ChevronLeftIcon className="h-3.5 w-3.5" /> : collapsed ? <ChevronRightIcon className="h-3.5 w-3.5" /> : <CommandLineIcon className="h-3.5 w-3.5" />}
        </button>
      </div>

      <label className={`relative block ${collapsed ? 'hidden' : ''}`}>
        <span className="sr-only">Search</span>
        <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9A9893]" />
        <input
          type="search"
          placeholder="Search"
          readOnly
          onClick={onSearchOpen}
          className="h-10 w-full rounded-lg border border-[#e8e8e8] bg-white px-9 text-sm font-medium text-[#262626] outline-none transition placeholder:text-[#9b9b9b] focus:border-[#d2d2d2] focus:ring-2 focus:ring-[#11224E]/10"
        />
        <span className="pointer-events-none absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
          <kbd className="rounded-md border border-[#E7E5E1] bg-[#F8F7F5] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-[#9A9893]">
            ⌘
          </kbd>
          <kbd className="rounded-md border border-[#E7E5E1] bg-[#F8F7F5] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-[#9A9893]">
            K
          </kbd>
        </span>
      </label>

      <nav className="mt-6 flex-1 overflow-y-auto pr-0.5 no-scrollbar" aria-label="Main navigation">
        {!collapsed && <p className="mb-2 px-3 text-[11px] font-bold uppercase tracking-[0.08em] text-[#9A9893]">Study</p>}
        <div className="space-y-1">
          {primaryLinks.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-semibold transition ${collapsed ? 'justify-center px-0' : ''} ${
                  active
                    ? 'border border-[#E7E5E1] bg-white text-[#11224E] shadow-[0_1px_2px_rgba(28,28,28,0.04)]'
                    : 'text-[#5F5F5F] hover:bg-white/80 hover:text-[#1B2C5C]'
                }`}
              >
                <item.icon className={`h-4.5 w-4.5 ${active ? 'text-action' : 'text-[#8A8883]'}`} />
                {!collapsed && <span className="min-w-0 flex-1 truncate">{item.name}</span>}
              </Link>
            );
          })}
        </div>

        <div className="mt-7">
          {!collapsed && <p className="mb-2 px-3 text-[11px] font-bold uppercase tracking-[0.08em] text-[#9A9893]">Insights</p>}
          <div className="space-y-1">
            {insightLinks.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition ${collapsed ? 'justify-center px-0' : ''} ${
                    active
                      ? 'border border-[#E7E5E1] bg-white text-[#11224E] shadow-[0_1px_2px_rgba(28,28,28,0.04)]'
                      : 'text-[#5F5F5F] hover:bg-white/80 hover:text-[#1B2C5C]'
                  }`}
                >
                  <item.icon className={`h-4.5 w-4.5 ${active ? 'text-action' : 'text-[#8A8883]'}`} />
                  {!collapsed && <span className="min-w-0 flex-1 truncate">{item.name}</span>}
                </Link>
              );
            })}
          </div>
        </div>

        <div className={`mt-7 border-t border-[#ebebeb] pt-4 ${collapsed ? 'border-transparent' : ''}`}>
          <Link
            href="/settings"
            aria-current={isActive('/settings') ? 'page' : undefined}
            className={`flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition ${collapsed ? 'justify-center px-0' : ''} ${
              isActive('/settings')
                ? 'border border-[#E7E5E1] bg-white text-[#11224E] shadow-[0_1px_2px_rgba(28,28,28,0.04)]'
                : 'text-[#5F5F5F] hover:bg-white/80 hover:text-[#1B2C5C]'
            }`}
          >
            <Cog6ToothIcon className={`h-4.5 w-4.5 ${isActive('/settings') ? 'text-action' : 'text-[#8A8883]'}`} />
            {!collapsed && <span className="min-w-0 flex-1 truncate">Settings</span>}
          </Link>
        </div>
      </nav>

      <div className="pt-4">
        <button
          type="button"
          onClick={() => setVoiceSurface(cleaLive ? null : 'avatar')}
          aria-pressed={cleaLive}
          aria-label={cleaLive ? 'End Clea Live' : 'Start Clea Live'}
          className={`mb-3 flex h-14 w-full items-center gap-3 rounded-xl border px-3 text-left transition ${
            cleaLive
              ? 'border-action/50 bg-action-tint shadow-[0_1px_2px_rgba(28,28,28,0.03)]'
              : 'border-[#E7E5E1] bg-white shadow-[0_1px_2px_rgba(28,28,28,0.03)] hover:bg-[#FCFBFA]'
          } ${collapsed ? 'justify-center px-0' : ''}`}
        >
          <img src="/clea2-avatar-photo.png" alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
          {!collapsed && (
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold leading-4 text-[#101F3C]">Clea</span>
              <span className="block truncate text-[12px] font-medium leading-4 text-[#68707D]">
                {cleaLive ? 'Live now · tap to end' : 'Study tutor · tap for Live'}
              </span>
            </span>
          )}
          {!collapsed && (
            <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${cleaLive ? 'bg-action' : 'bg-[#C2C6CD]'}`} />
          )}
        </button>
        <div className="relative">
          <button
            type="button"
            onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
            className={`flex h-14 w-full items-center gap-3 rounded-xl border border-[#E7E5E1] bg-white px-3 text-left shadow-[0_1px_2px_rgba(28,28,28,0.03)] transition hover:bg-[#FCFBFA] ${collapsed ? 'justify-center px-0' : ''}`}
          >
            <div className="relative">
              <Avatar
                size="sm"
                user={user ? { id: user.id, firstName: user.email?.split('@')[0] ?? null, profilePictureUrl: user.user_metadata?.avatar_url ?? null } : null}
              />
              <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#16A34A]" />
            </div>
            {!collapsed && <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold leading-4 text-[#11224E]">{user?.email?.split('@')[0] ?? 'Student'}</p>
              <p className="truncate text-[12px] font-medium leading-4 text-[#888888]">{user?.email ?? ''}</p>
            </div>}
            {!collapsed && <ChevronUpIcon
              className={`h-4 w-4 text-[#aaaaaa] transition-transform duration-200 ${
                isUserMenuOpen ? 'rotate-180' : ''
              }`}
            />}
          </button>

          {isUserMenuOpen && (
            <div className="absolute bottom-full left-0 right-0 z-50 mb-2 overflow-hidden rounded-xl border border-[#E7E5E1] bg-white shadow-lg">
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2 px-4 py-3 text-sm font-medium text-[#DC2626] hover:bg-red-50"
              >
                <ArrowRightOnRectangleIcon className="h-4 w-4" />
                Log out
              </button>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
