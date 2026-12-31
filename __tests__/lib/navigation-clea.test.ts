/**
 * Ruling 4: Clea is a top-level destination. The nav entry lives in
 * lib/navigation.ts, which propagates to the Sidebar and MobileNav.
 */
import { navigation } from '@/lib/navigation';

describe('navigation', () => {
  it('has a top-level Clea entry pointing at /clea', () => {
    const clea = navigation.find((item) => item.href === '/clea');
    expect(clea).toBeDefined();
    expect(clea?.name).toBe('Clea');
  });
});
