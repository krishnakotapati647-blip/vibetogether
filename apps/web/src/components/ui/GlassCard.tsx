import React from 'react';
import { cn } from '@/lib/utils';

interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  glow?: 'gold' | 'blue' | 'purple' | 'none';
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
        (glow === 'gold' || glow === 'purple' || glow === 'blue') && 'glass-glow-gold',
        hoverEffect && 'glass-panel-hover cursor-pointer',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}
