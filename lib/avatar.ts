export interface AvatarUser {
  id: string;
  firstName?: string | null;
  lastName?: string | null;
  profilePictureUrl?: string | null;
}

const AVATAR_COLORS = ['#111111', '#DC2626', '#6B6B6B', '#444444', '#059669', '#C2321F', '#222222', '#B45309'];

export function getAvatarDisplayName(user: AvatarUser | null | undefined): string {
  if (!user) return 'You';
  const name = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
  return name || 'You';
}

/**
 * Adapt a Supabase auth user to an AvatarUser.
 *
 * A Supabase user carries its name in `user_metadata` (`full_name`, then
 * `name`), never in top-level firstName/lastName fields. Callers that
 * hand the raw auth user to AvatarUser consumers (the leaderboard did)
 * silently get the 'You' fallback for every signed-in user, whatever
 * their real name is. Derivation order matches the Settings account
 * tab: full_name → name → email prefix.
 */
export interface SupabaseAuthUserLike {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}

export function avatarUserFromSupabase(user: SupabaseAuthUserLike | null | undefined): AvatarUser | null {
  if (!user) return null;
  const metadata = user.user_metadata ?? {};
  const fullName =
    (typeof metadata.full_name === 'string' && metadata.full_name.trim()) ||
    (typeof metadata.name === 'string' && metadata.name.trim()) ||
    '';
  const fallback = user.email?.split('@')[0]?.trim() ?? '';
  const parts = (fullName || fallback).split(/\s+/).filter(Boolean);
  const picture =
    typeof metadata.avatar_url === 'string' ? metadata.avatar_url :
    typeof metadata.picture === 'string' ? metadata.picture :
    null;
  return {
    id: user.id,
    firstName: parts[0] ?? null,
    lastName: parts.slice(1).join(' ') || null,
    profilePictureUrl: picture,
  };
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return (parts[0][0] + (parts[1]?.[0] ?? '')).toUpperCase();
}

function colorFor(seed: string): string {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export function initialsSvgDataUri(name: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
    <circle cx="32" cy="32" r="32" fill="${colorFor(name)}"/>
    <text x="32" y="41" font-size="24" font-family="sans-serif" fill="#fff" text-anchor="middle">${initials(name)}</text>
  </svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export function resolveAvatar(user: AvatarUser | null | undefined): { src: string; alt: string } {
  const alt = getAvatarDisplayName(user);
  if (user?.profilePictureUrl) return { src: user.profilePictureUrl, alt };
  return { src: initialsSvgDataUri(alt), alt };
}

export function useAvatar(explicitUser?: AvatarUser | null) {
  const user = explicitUser ?? null;
  return { user, resolved: resolveAvatar(user) };
}
