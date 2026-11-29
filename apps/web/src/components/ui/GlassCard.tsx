import React from 'react';
import { cn } from '@/lib/utils';

interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  glow?: 'purple' | 'blue' | 'none';
  hoverEffect?: boolean;
}

export function GlassCard({
  className,
  children,
  glow = 'none',
  hoverEffect = false,
  ...props
}: GlassCardProps) {
  return (
    <div
      className={cn(
        'glass-panel p-6 relative overflow-hidden',
        glow === 'purple' && 'glass-glow-purple',
        glow === 'blue' && 'glass-glow-blue',
        hoverEffect && 'glass-panel-hover cursor-pointer',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}
