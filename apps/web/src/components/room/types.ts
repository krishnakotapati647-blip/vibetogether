import type { ChatMessage, ChatReactionSummary, ChatReplyPreview } from '@vibetogether/shared';

export type { ChatMessage, ChatReactionSummary, ChatReplyPreview };

export interface ChatNotificationItem {
  id: string;
  messageId: string;
  senderName: string;
  preview: string;
  createdAt: string;
}

export type NetworkStatus = 'excellent' | 'good' | 'poor' | 'reconnecting' | 'disconnected' | 'unknown';
