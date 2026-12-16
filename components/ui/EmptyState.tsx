import React from 'react';
import { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  className?: string;
}

export function EmptyState({ icon: Icon, title, description, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center justify-center text-center py-12 px-6', className)}>
      <Icon className="w-10 h-10 text-text-tertiary mb-3" strokeWidth={1.5} />
      <p className="text-sm font-medium text-text-primary">{title}</p>
      {description && <p className="text-xs text-text-secondary mt-1 max-w-xs">{description}</p>}
    </div>
  );
}
