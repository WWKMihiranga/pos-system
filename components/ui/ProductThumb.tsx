import React from 'react';
import { HardHat, Shirt, Hand, Eye, Glasses, Bike, Wrench, Package } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ProductThumbProps {
  categoryName: string;
  imageUrl?: string | null;
  alt?: string;
  className?: string;
  iconClassName?: string;
}

/** Product photo when one is available; otherwise a flat, single-color
 *  icon tile standing in for it — kept deliberately simple so the catalog
 *  reads as clean product items rather than busy photography. */
export function ProductThumb({ categoryName, imageUrl, alt, className, iconClassName }: ProductThumbProps) {
  if (imageUrl) {
    return (
      <div className={cn('bg-surface-hover overflow-hidden', className)}>
        <img src={imageUrl} alt={alt || categoryName} className="w-full h-full object-cover" />
      </div>
    );
  }

  const key = categoryName.toLowerCase();
  const iconClasses = cn('text-accent', iconClassName);

  return (
    <div className={cn('bg-accent-soft flex items-center justify-center', className)}>
      {key.includes('helmet') ? (
        <HardHat className={iconClasses} strokeWidth={1.5} />
      ) : key.includes('jacket') ? (
        <Shirt className={iconClasses} strokeWidth={1.5} />
      ) : key.includes('glove') ? (
        <Hand className={iconClasses} strokeWidth={1.5} />
      ) : key.includes('visor') ? (
        <Eye className={iconClasses} strokeWidth={1.5} />
      ) : key.includes('sunglasses') || key.includes('goggle') ? (
        <Glasses className={iconClasses} strokeWidth={1.5} />
      ) : key.includes('riding gear') ? (
        <Bike className={iconClasses} strokeWidth={1.5} />
      ) : key.includes('accessor') ? (
        <Wrench className={iconClasses} strokeWidth={1.5} />
      ) : (
        <Package className={iconClasses} strokeWidth={1.5} />
      )}
    </div>
  );
}
