'use client';

import React, { useId, useRef, useState } from 'react';
import { ImageIcon, Loader2, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';

type ImageUploadFieldProps = {
  label?: string;
  hint?: string;
  value: string | null;
  onChange: (url: string | null) => void;
  disabled?: boolean;
  className?: string;
};

export function ImageUploadField({
  label = 'Product image',
  hint = 'JPEG, PNG, WebP, or GIF · max 4 MB',
  value,
  onChange,
  disabled,
  className,
}: ImageUploadFieldProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File | null) => {
    if (!file || disabled) return;
    setError(null);
    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/uploads/product-image', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!data.success || !data.url) {
        throw new Error(data.error || 'Upload failed');
      }
      onChange(data.url as string);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setIsUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className={cn('space-y-1.5', className)}>
      {label && <label className="text-2xs text-text-secondary block">{label}</label>}
      <div className="flex items-start gap-3">
        <div
          className={cn(
            'w-20 h-20 rounded-sm border border-border bg-canvas shrink-0 overflow-hidden flex items-center justify-center',
            !value && 'border-dashed'
          )}
        >
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt="" className="w-full h-full object-cover" />
          ) : (
            <ImageIcon className="w-6 h-6 text-text-tertiary" />
          )}
        </div>
        <div className="flex flex-col gap-1.5 min-w-0 flex-1">
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="sr-only"
            disabled={disabled || isUploading}
            onChange={(e) => void handleFile(e.target.files?.[0] ?? null)}
          />
          <div className="flex flex-wrap gap-1.5">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={disabled || isUploading}
              onClick={() => inputRef.current?.click()}
            >
              {isUploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              {isUploading ? 'Uploading…' : value ? 'Replace image' : 'Upload image'}
            </Button>
            {value && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={disabled || isUploading}
                onClick={() => onChange(null)}
              >
                <X className="w-3.5 h-3.5" /> Remove
              </Button>
            )}
          </div>
          {hint && <p className="text-3xs text-text-tertiary">{hint}</p>}
          {error && <p className="text-3xs text-danger font-medium">{error}</p>}
        </div>
      </div>
    </div>
  );
}
