'use client';

import React from 'react';
import { X, Video } from 'lucide-react';

interface MiniCameraOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

export function MiniCameraOverlay({ isOpen, onClose, children }: MiniCameraOverlayProps) {
  if (!isOpen) return null;

  return (
    <div
      role="region"
      aria-label="Mini Camera View"
      className="fixed bottom-4 left-4 z-40 glass-panel border border-white/15 bg-black/90 backdrop-blur-2xl shadow-2xl p-2.5 max-w-[calc(100vw-2rem)]"
    >
      <div className="flex items-center justify-between gap-3 mb-2 px-1">
        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
          <Video className="w-3 h-3" />
          Mini Camera View
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close mini camera view"
          className="p-1 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="flex items-center gap-2 overflow-x-auto">{children}</div>
    </div>
  );
}
