'use client';

import React, { useRef, useEffect } from 'react';
import { Send, X, Reply } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ChatMessageList } from './ChatMessageList';
import type { ChatMessage } from './types';

interface ChatPanelContentProps {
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
  autoFocusInput?: boolean;
}

export function ChatPanelContent({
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
  autoFocusInput = false,
}: ChatPanelContentProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (autoFocusInput) {
      inputRef.current?.focus();
    }
  }, [autoFocusInput]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  useEffect(() => {
    if (!highlightedMessageId || !scrollContainerRef.current) return;
    const el = scrollContainerRef.current.querySelector(
      `[data-message-id="${CSS.escape(highlightedMessageId)}"]`
    );
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightedMessageId]);

  const handleSelectReply = (msg: ChatMessage) => {
    onSelectReply(msg);
    inputRef.current?.focus();
  };

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Message Stream */}
      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto pr-1 min-h-0">
        <ChatMessageList
          messages={messages}
          currentUserId={currentUserId}
          highlightedMessageId={highlightedMessageId}
          onReply={handleSelectReply}
          onEdit={onEditMessage}
          onToggleReaction={onToggleReaction}
          onJumpToMessage={onJumpToMessage}
        />
        <div ref={bottomRef} />
      </div>

      {/* Typing Indicator */}
      {typingNames.length > 0 && (
        <div className="pt-1.5 text-[10px] text-amber-400/80 italic truncate">
          {typingNames.join(', ')} {typingNames.length === 1 ? 'is' : 'are'} typing...
        </div>
      )}

      {/* Reply Preview */}
      {replyTo && (
        <div className="mt-2 px-2.5 py-1.5 rounded-xl bg-white/5 border border-amber-400/30 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Reply className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <span className="block text-[10px] font-semibold text-amber-400 truncate">
                Replying to {replyTo.displayName}
              </span>
              <span className="block text-[10px] text-zinc-400 truncate">
                {replyTo.body}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancelReply}
            aria-label="Cancel reply"
            className="p-1 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Chat Input */}
      <form onSubmit={onSendMessage} className="mt-2.5 flex gap-2 shrink-0">
        <input
          ref={inputRef}
          type="text"
          placeholder={replyTo ? `Reply to ${replyTo.displayName}...` : 'Type a message...'}
          value={chatInput}
          onChange={(e) => onChatInputChange(e.target.value)}
          maxLength={500}
          className="flex-1 rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
        />
        <Button variant="primary" size="sm" type="submit" aria-label="Send message">
          <Send className="w-3.5 h-3.5" />
        </Button>
      </form>
    </div>
  );
}
