'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

export interface AuthUser {
  userId: string;
  name: string;
  email: string;
  isAdmin?: boolean;
}

export function useAuth(options: { requireAuth?: boolean } = {}) {
  const { requireAuth = false } = options;
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null | undefined>(undefined);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/me')
      .then(async (res) => {
        if (!active) return;
        if (res.ok) {
          const data = (await res.json()) as { user: AuthUser };
          setUser(data.user);
        } else {
          setUser(null);
          if (requireAuth) {
            router.replace('/login');
          }
        }
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        if (requireAuth) {
          router.replace('/login');
        }
      });
    return () => {
      active = false;
    };
  }, [requireAuth, router]);

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    router.push('/login');
  }

  return { user, loading: user === undefined, logout };
}
