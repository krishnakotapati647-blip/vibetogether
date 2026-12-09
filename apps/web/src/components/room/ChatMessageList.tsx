'use client';

import React, { useState, useRef } from 'react';
import { Reply, SmilePlus, Pencil, Check, X } from 'lucide-react';
import { CHAT_EDIT_WINDOW_MS, CHAT_REACTION_EMOJIS } from '@vibetogether/shared';
import type { ChatMessage } from './types';

interface ChatMessageListProps {
  messages: ChatMessage[];
  currentUserId?: string | null;
  highlightedMessageId?: string | null;
  onReply: (message: ChatMessage) => void;
  onEdit: (messageId: string, newBody: string) => void;
  onToggleReaction: (messageId: string, emoji: string) => void;
  onJumpToMessage: (messageId: string) => void;
}

export function ChatMessageList({
  messages,
  currentUserId,
  highlightedMessageId,
  onReply,
  onEdit,
  onToggleReaction,
  onJumpToMessage,
}: ChatMessageListProps) {
  const [openReactionPickerId, setOpenReactionPickerId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [swipeState, setSwipeState] = useState<{ id: string; dx: number } | null>(null);
  const pointerStartRef = useRef<{ id: string; x: number; y: number; active: boolean } | null>(null);

  const canEditMessage = (m: ChatMessage) => {
    if (!currentUserId) return false;
    const authorId = m.userId ?? m.guestId;
    if (authorId !== currentUserId) return false;
    const createdMs = new Date(m.createdAt).getTime();
    if (Number.isNaN(createdMs)) return false;
    return Date.now() - createdMs <= CHAT_EDIT_WINDOW_MS;
  };

  const startEdit = (m: ChatMessage) => {
    setEditingId(m.id);
    setEditDraft(m.body);
    setOpenReactionPickerId(null);
  };

  const commitEdit = (messageId: string) => {
    const trimmed = editDraft.trim();
    if (!trimmed) return;
    onEdit(messageId, trimmed);
    setEditingId(null);
    setEditDraft('');
  };

  const handlePointerDown = (e: React.PointerEvent, m: ChatMessage) => {
    if ((e.target as HTMLElement).closest('button, input, textarea')) return;
    pointerStartRef.current = { id: m.id, x: e.clientX, y: e.clientY, active: true };
  };

  const handlePointerMove = (e: React.PointerEvent, m: ChatMessage) => {
    const start = pointerStartRef.current;
    if (!start || !start.active || start.id !== m.id) return;
    const dx = e.clientX - start.x;
    const dy = Math.abs(e.clientY - start.y);
    // Cancel horizontal swipe if user is scrolling vertically
    if (dy > 16 && dx < 24) {
      start.active = false;
      setSwipeState(null);
      return;
    }
    if (dx > 8) {
      setSwipeState({ id: m.id, dx: Math.min(dx, 68) });
    }
  };

  const handlePointerUp = (m: ChatMessage) => {
    const start = pointerStartRef.current;
    if (start && start.active && start.id === m.id && swipeState?.id === m.id && swipeState.dx >= 50) {
      onReply(m);
    }
    pointerStartRef.current = null;
    setSwipeState(null);
  };

  if (messages.length === 0) {
    return (
      <div className="h-full flex items-center justify-center text-[11px] text-zinc-500 text-center py-8">
        Say hi to everyone in the party! 👋
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {messages.map((m) => {
        const isSpoiler = m.body.includes('||');
        const isOwn = !!currentUserId && (m.userId === currentUserId || m.guestId === currentUserId);
        const editable = canEditMessage(m);
        const isEditing = editingId === m.id;
        const isHighlighted = highlightedMessageId === m.id;
        const dx = swipeState?.id === m.id ? swipeState.dx : 0;

        return (
          <div
            key={m.id}
            data-message-id={m.id}
            onPointerDown={(e) => handlePointerDown(e, m)}
            onPointerMove={(e) => handlePointerMove(e, m)}
            onPointerUp={() => handlePointerUp(m)}
            onPointerCancel={() => {
              pointerStartRef.current = null;
              setSwipeState(null);
            }}
            style={{
              transform: dx > 0 ? `translateX(${dx}px)` : undefined,
              touchAction: 'pan-y',
            }}
            className={`group relative text-xs p-2.5 rounded-xl border transition-all ${
              isHighlighted
                ? 'bg-amber-500/20 border-amber-400/70 ring-1 ring-amber-400/50'
                : isOwn
                ? 'bg-amber-500/[0.07] border-amber-500/20'
                : 'bg-white/5 border-white/5 hover:border-white/15'
            }`}
          >
            {/* Header row */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-semibold text-amber-400 text-[11px] truncate">
                  {m.displayName}
                </span>
                {m.editedAt && (
                  <span className="text-[9px] text-zinc-500 italic" title={`Edited ${new Date(m.editedAt).toLocaleTimeString()}`}>
                    (edited)
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {/* Hover / accessible action buttons */}
                <div className="flex items-center gap-0.5 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                  <button
                    type="button"
                    aria-label={`Reply to ${m.displayName}`}
                    onClick={() => onReply(m)}
                    className="p-1 rounded-md hover:bg-white/10 text-zinc-400 hover:text-amber-400 transition-colors"
                    title="Reply"
                  >
                    <Reply className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    aria-label="React to message"
                    onClick={() => setOpenReactionPickerId((prev) => (prev === m.id ? null : m.id))}
                    className="p-1 rounded-md hover:bg-white/10 text-zinc-400 hover:text-amber-400 transition-colors"
                    title="React"
                  >
                    <SmilePlus className="w-3 h-3" />
                  </button>
                  {editable && (
                    <button
                      type="button"
                      aria-label="Edit message"
                      onClick={() => startEdit(m)}
                      className="p-1 rounded-md hover:bg-white/10 text-zinc-400 hover:text-amber-400 transition-colors"
                      title="Edit"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <span className="text-[9px] text-zinc-500">
                  {new Date(m.createdAt || Date.now()).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            </div>

            {/* Quoted reply reference */}
            {m.replyTo && (
              <button
                type="button"
                onClick={() => onJumpToMessage(m.replyTo!.id)}
                className="mt-1 mb-1.5 w-full text-left px-2 py-1 rounded-lg bg-black/40 border-l-2 border-amber-400/70 hover:bg-black/60 transition-colors block"
              >
                <span className="block text-[10px] font-semibold text-amber-300 truncate">
                  {m.replyTo.displayName}
                </span>
                <span className="block text-[10px] text-zinc-400 truncate">
                  {m.replyTo.body}
                </span>
              </button>
            )}

            {/* Message body or inline editor */}
            {isEditing ? (
              <div className="mt-1.5 flex items-center gap-1.5">
                <input
                  type="text"
                  value={editDraft}
                  onChange={(e) => setEditDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitEdit(m.id);
                    } else if (e.key === 'Escape') {
                      setEditingId(null);
                    }
                  }}
                  maxLength={500}
                  autoFocus
                  className="flex-1 rounded-lg bg-black/60 border border-amber-400/50 px-2 py-1 text-xs text-white focus:outline-none"
                />
                <button
                  type="button"
                  aria-label="Save edit"
                  onClick={() => commitEdit(m.id)}
                  className="p-1 rounded-lg bg-amber-500 text-black hover:bg-amber-400"
                >
                  <Check className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  aria-label="Cancel edit"
                  onClick={() => setEditingId(null)}
                  className="p-1 rounded-lg bg-white/10 text-zinc-300 hover:bg-white/20"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <p className="text-zinc-200 break-words mt-0.5 leading-relaxed">
                {isSpoiler ? (
                  <span className="blur-sm hover:blur-none transition-all cursor-pointer bg-white/10 px-1 rounded select-none">
                    {m.body.replace(/\|\|/g, '')}
                  </span>
                ) : (
                  m.body
                )}
              </p>
            )}

            {/* Quick Reaction Picker */}
            {openReactionPickerId === m.id && (
              <div className="mt-1.5 inline-flex items-center gap-1 px-2 py-1 rounded-full bg-black/90 border border-white/15 shadow-xl">
                {CHAT_REACTION_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      onToggleReaction(m.id, emoji);
                      setOpenReactionPickerId(null);
                    }}
                    className="w-6 h-6 rounded-full hover:bg-white/15 flex items-center justify-center text-sm transition-transform active:scale-125"
                    aria-label={`React with ${emoji}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}

            {/* Active Reactions */}
            {m.reactions && m.reactions.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {m.reactions.map((r) => {
                  const reactedByMe = !!currentUserId && r.userIds.includes(currentUserId);
                  return (
                    <button
                      key={r.emoji}
                      type="button"
                      onClick={() => onToggleReaction(m.id, r.emoji)}
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] border transition-colors ${
                        reactedByMe
                          ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                          : 'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10'
                      }`}
                    >
                      <span>{r.emoji}</span>
                      <span className="font-semibold">{r.count}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
