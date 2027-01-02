'use client';

import { useEffect, useState } from 'react';
import styles from '@/app/landing.module.css';

const MIN_VISIBLE_USERS = 50;

function formatCount(count: number) {
  if (count >= 1000) {
    const k = (count / 1000).toFixed(1).replace(/\.0$/, '');
    return `${k}K+`;
  }
  return `${count}+`;
}

export default function SocialProof() {
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/user-count', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data && typeof data.count === 'number') setCount(data.count);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (count === null || count < MIN_VISIBLE_USERS) return null;

  // Video-rules audit V12 (Rule 41): the count is real data, but the
  // avatar stack beside it showed Clea's own photo twice plus a stock
  // student under the words "students preparing": faces presented as
  // the thing they aren't. The stack is gone; the count stands alone.
  return (
    <div className={styles.heroSocialProof} aria-label={`${count} students preparing`}>
      <div>
        <strong>{formatCount(count)}</strong>
        <span>students preparing</span>
      </div>
    </div>
  );
}
