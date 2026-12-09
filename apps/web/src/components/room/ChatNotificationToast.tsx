'use client';

import React from 'react';
import { Film, X } from 'lucide-react';
import type { ChatNotificationItem } from './types';

interface ChatNotificationToastProps {
  notifications: ChatNotificationItem[];
  onDismiss: (id: string) => void;
  onOpenMessage: (notification: ChatNotificationItem) => void;
}

export function ChatNotificationToast({
  notifications,
  onDismiss,
  onOpenMessage,
}: ChatNotificationToastProps) {
  if (notifications.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-20 right-3 left-3 sm:left-auto sm:right-5 z-50 flex flex-col gap-2 sm:w-80 pointer-events-none"
    >
      {notifications.map((n) => (
        <div
          key={n.id}
          role="button"
          tabIndex={0}
          onClick={() => onOpenMessage(n)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenMessage(n);
            }
          }}
          className="pointer-events-auto group text-left rounded-2xl bg-black/75 backdrop-blur-2xl border border-white/15 hover:border-amber-400/50 shadow-2xl shadow-black/80 p-3 transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <div className="flex items-center gap-1.5">
              <div className="w-5 h-5 rounded-md bg-gradient-to-tr from-amber-500 to-yellow-400 flex items-center justify-center">
                <Film className="w-3 h-3 text-black" />
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                VibeTogether
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[9px] font-semibold text-zinc-400">NOW</span>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={(e) => {
                  e.stopPropagation();
                  onDismiss(n.id);
                }}
                className="p-0.5 rounded-full hover:bg-white/15 text-zinc-400 hover:text-white transition-colors"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>

          <p className="text-xs font-semibold text-white truncate">{n.senderName}</p>
          <p className="text-xs text-zinc-300 line-clamp-2 mt-0.5 leading-snug">
            &ldquo;{n.preview}&rdquo;
          </p>
        </div>
      ))}
    </div>
  );
}
