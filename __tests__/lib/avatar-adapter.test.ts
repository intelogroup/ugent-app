/**
 * Supabase → AvatarUser adapter (UI revamp P3, study §19): the root
 * cause of the leaderboard's "You You". buildLocalLeaderboard reads
 * firstName/lastName off an AvatarUser; a raw Supabase user keeps its
 * name in user_metadata, so the adapter is what carries the real name
 * across. These pins cover the resolution order and the fallbacks.
 */
import { avatarUserFromSupabase } from '@/lib/avatar';

describe('avatarUserFromSupabase', () => {
  it('splits user_metadata.full_name into first and last names', () => {
    const user = avatarUserFromSupabase({
      id: 'u1',
      email: 'jim@example.com',
      user_metadata: { full_name: 'Jim Dameus', avatar_url: 'https://example.com/a.png' },
    })!;
    expect(user.firstName).toBe('Jim');
    expect(user.lastName).toBe('Dameus');
    expect(user.profilePictureUrl).toBe('https://example.com/a.png');
  });

  it('falls back to user_metadata.name, then to the email prefix', () => {
    expect(
      avatarUserFromSupabase({ id: 'u2', email: 'x@y.z', user_metadata: { name: 'Benoucheca Pierre' } })!.firstName,
    ).toBe('Benoucheca');
    const fromEmail = avatarUserFromSupabase({ id: 'u3', email: 'jimkalinov@gmail.com', user_metadata: {} })!;
    expect(fromEmail.firstName).toBe('jimkalinov');
    expect(fromEmail.lastName).toBeNull();
  });

  it('a single-word name lands in firstName only', () => {
    const user = avatarUserFromSupabase({ id: 'u4', user_metadata: { full_name: 'Madonna' } })!;
    expect(user.firstName).toBe('Madonna');
    expect(user.lastName).toBeNull();
  });

  it('a user with no name anywhere stays nameless — the display layer owns the "You" fallback', () => {
    const user = avatarUserFromSupabase({ id: 'u5', user_metadata: {} })!;
    expect(user.firstName).toBeNull();
    expect(user.lastName).toBeNull();
  });
});
