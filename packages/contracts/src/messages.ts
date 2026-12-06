export interface DirectMessageParticipantDto {
  userId: string;
}

export interface DirectMessageDto {
  id: string;
  threadId: string;
  senderId: string;
  body: string;
  createdAt: string;
}

export interface DirectMessageThreadSummaryDto {
  id: string;
  participants: DirectMessageParticipantDto[];
  lastMessage: DirectMessageDto | null;
  unreadCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface DirectMessageInboxDto {
  threads: DirectMessageThreadSummaryDto[];
}

export interface DirectMessageUnreadCountDto {
  unread: number;
}

export interface DirectMessageThreadDetailDto {
  id: string;
  participants: DirectMessageParticipantDto[];
  messages: DirectMessageDto[];
  unreadCount: number;
  lastReadAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OpenDirectMessageThreadDto {
  participantIds?: string[];
  recipientId?: string;
  body?: string;
}

export interface SendDirectMessageDto {
  body?: string;
}
