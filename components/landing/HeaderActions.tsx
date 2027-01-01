'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { SkeletonBlock } from '@/components/ui';
import styles from '@/app/landing.module.css';

/**
 * The landing header's auth action. Mirrors the pricing header
 * (PR #14): session state comes from /api/billing/status — a
 * signed-in visitor gets "Go to dashboard" instead of "Sign in",
 * and while the check is in flight a skeleton holds the slot, so
 * "Sign in" never flashes for someone who is already signed in.
 * (The landing page itself is a server component; this is its one
 * client island.)
 */
export default function HeaderActions() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    fetch('/api/billing/status')
      .then((res) => {
        if (res.status === 401) {
          setSignedIn(false);
          return;
        }
        if (res.ok) {
          setSignedIn(true);
        }
      })
      .catch(() => setSignedIn(false));
  }, []);

  if (signedIn === null) {
    return <SkeletonBlock className={`h-4 w-16 ${styles.signIn}`} />;
  }
  return signedIn ? (
    <Link href="/dashboard" className={styles.signIn}>
      Go to dashboard
    </Link>
  ) : (
    <Link href="/auth/login" className={styles.signIn}>
      Sign in
    </Link>
  );
}
