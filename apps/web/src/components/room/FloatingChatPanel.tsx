'use client';

import React, { useState, useEffect, useRef } from 'react';
import { MessageSquare, Minus, Maximize2, X, GripHorizontal } from 'lucide-react';
import { ChatPanelContent } from './ChatPanelContent';
import type { ChatMessage } from './types';

interface FloatingChatPanelProps {
  isOpen: boolean;
  isMinimized: boolean;
  unreadCount: number;
  onMinimize: () => void;
  onRestore: () => void;
  onClose: () => void;
  messages: ChatMessage[];
  chatInput: string;
  onChatInputChange: (val: string) => void;
  onSendMessage: (e: React.FormEvent) => void;
  replyTo: ChatMessage | null;
  onCancelReply: () => void;
  onSelectReply: (msg: ChatMessage) => void;
  onEditMessage: (messageId: string, newBody: string) => void;
  onToggleReaction: (messageId: string, emoji: string) => void;
  currentUserId?: string | null;
  highlightedMessageId?: string | null;
  onJumpToMessage: (messageId: string) => void;
  typingNames?: string[];
}

export function FloatingChatPanel({
  isOpen,
  isMinimized,
  unreadCount,
  onMinimize,
  onRestore,
  onClose,
  messages,
  chatInput,
  onChatInputChange,
  onSendMessage,
  replyTo,
  onCancelReply,
  onSelectReply,
  onEditMessage,
  onToggleReaction,
  currentUserId,
  highlightedMessageId,
  onJumpToMessage,
  typingNames = [],
}: FloatingChatPanelProps) {
  const PANEL_W = 360;
  const PANEL_H = 470;
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  // Initialize default bottom-right position on client
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (pos === null) {
      setPos({
        x: Math.max(16, window.innerWidth - PANEL_W - 24),
        y: Math.max(72, window.innerHeight - PANEL_H - 24),
      });
    }
  }, [pos]);

  // Constrain position on window resize
  useEffect(() => {
    const handleResize = () => {
      setPos((prev) => {
        if (!prev) return prev;
        return {
          x: Math.min(Math.max(12, prev.x), Math.max(12, window.innerWidth - PANEL_W - 12)),
          y: Math.min(Math.max(64, prev.y), Math.max(64, window.innerHeight - 120)),
        };
      });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Escape key closes floating panel
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (!pos) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
  };

  const handleHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const maxX = Math.max(12, window.innerWidth - PANEL_W - 12);
    const maxY = Math.max(64, window.innerHeight - (isMinimized ? 60 : PANEL_H) - 12);
    setPos({
      x: Math.min(Math.max(12, dragRef.current.origX + dx), maxX),
      y: Math.min(Math.max(64, dragRef.current.origY + dy), maxY),
    });
  };

  const handleHeaderPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current) {
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      dragRef.current = null;
    }
  };

  if (isMinimized) {
    return (
      <div
        role="region"
        aria-label="Minimized Party Chat"
        style={pos ? { left: `${pos.x}px`, top: `${Math.min(pos.y, typeof window !== 'undefined' ? window.innerHeight - 64 : pos.y)}px` } : undefined}
        className="fixed bottom-4 right-4 sm:bottom-auto sm:right-auto z-50 w-64 glass-panel border border-amber-500/30 bg-black/90 backdrop-blur-2xl shadow-2xl px-3 py-2 flex items-center justify-between gap-2 select-none"
      >
        <div
          onPointerDown={handleHeaderPointerDown}
          onPointerMove={handleHeaderPointerMove}
          onPointerUp={handleHeaderPointerUp}
          className="flex items-center gap-2 cursor-grab active:cursor-grabbing flex-1 min-w-0"
        >
          <MessageSquare className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="text-xs font-bold text-white truncate">Party Chat</span>
          {unreadCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-black text-[10px] font-extrabold">
              {unreadCount}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onRestore}
            aria-label="Restore floating chat"
            className="p-1 rounded-lg hover:bg-white/10 text-zinc-300 hover:text-white"
            title="Restore"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close floating chat"
            className="p-1 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white"
            title="Close"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-label="Floating Party Chat"
      style={
        typeof window !== 'undefined' && window.innerWidth >= 640 && pos
          ? { left: `${pos.x}px`, top: `${pos.y}px`, width: `${PANEL_W}px`, height: `${PANEL_H}px` }
          : undefined
      }
      className="fixed bottom-2 left-2 right-2 h-[52vh] sm:bottom-auto sm:right-auto z-50 glass-panel border border-white/15 bg-black/90 backdrop-blur-2xl shadow-2xl flex flex-col overflow-hidden"
    >
      {/* Draggable Title Bar */}
      <div
        onPointerDown={handleHeaderPointerDown}
        onPointerMove={handleHeaderPointerMove}
        onPointerUp={handleHeaderPointerUp}
        className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/10 bg-white/[0.03] sm:cursor-grab sm:active:cursor-grabbing select-none shrink-0"
      >
        <div className="flex items-center gap-2">
          <GripHorizontal className="w-4 h-4 text-zinc-500 hidden sm:block" />
          <MessageSquare className="w-4 h-4 text-amber-400" />
          <span className="text-xs font-bold text-white">Floating Party Chat</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onMinimize}
            aria-label="Minimize floating chat"
            className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white transition-colors"
            title="Minimize"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close floating chat"
            className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white transition-colors"
            title="Close (Esc)"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Shared Chat Body */}
      <div className="flex-1 flex flex-col p-3 min-h-0">
        <ChatPanelContent
          messages={messages}
          chatInput={chatInput}
          onChatInputChange={onChatInputChange}
          onSendMessage={onSendMessage}
          replyTo={replyTo}
          onCancelReply={onCancelReply}
          onSelectReply={onSelectReply}
          onEditMessage={onEditMessage}
          onToggleReaction={onToggleReaction}
          currentUserId={currentUserId}
          highlightedMessageId={highlightedMessageId}
          onJumpToMessage={onJumpToMessage}
          typingNames={typingNames}
          autoFocusInput
        />
      </div>
    </div>
  );
}
