'use client';

import React from 'react';
import { useAppRole } from '@/hooks/use-app-role';
import { hasPermission } from '@/lib/permissions';
import { MainCashClientPage } from './MainCashClientPage';

export default function MainCashPage() {
  const { role, isLoading } = useAppRole();

  if (isLoading || !role) {
    return <div className="p-6 text-sm text-text-secondary">Loading main cash...</div>;
  }

  if (!hasPermission(role, 'canManageCreditLimits')) {
    return (
      <div className="p-6 text-sm text-text-secondary">You do not have access to main cash.</div>
    );
  }

  return <MainCashClientPage />;
}
