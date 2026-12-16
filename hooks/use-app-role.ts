'use client';

import { useSession } from 'next-auth/react';
import { UserRole } from '@/types';
import { isValidRole } from '@/lib/route-access';

export function useAppRole() {
  const { data: session, status } = useSession();
  const role = isValidRole(session?.user?.role) ? (session.user.role as UserRole) : null;

  return {
    role,
    status,
    isLoading: status === 'loading',
    isAuthenticated: status === 'authenticated' && role !== null,
  };
}
