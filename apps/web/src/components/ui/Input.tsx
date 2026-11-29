'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  icon?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, icon, ...props }, ref) => {
    return (
      <div className="w-full space-y-1.5">
        {label && <label className="block text-xs font-medium text-[#a0a0b8]">{label}</label>}
        <div className="relative flex items-center">
          {icon && <div className="absolute left-3 text-[#6b6b80]">{icon}</div>}
          <input
            ref={ref}
            className={cn(
              'w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-sm text-[#f0f0f5] placeholder-[#6b6b80] transition-colors focus:border-amber-400 focus:bg-white/[0.08] focus:outline-none focus:ring-1 focus:ring-amber-400',
              icon && 'pl-10',
              error && 'border-red-500/50 focus:border-red-500 focus:ring-red-500',
              className
            )}
            {...props}
          />
        </div>
        {error && <p className="text-xs text-red-400">{error}</p>}
      </div>
    );
  }
);
Input.displayName = 'Input';
