/**
 * Domain event interfaces for notification triggers.
 * Wire these to your event bus / BullMQ handlers when you're ready to send
 * FCM push notifications for each event type.
 */

export interface UserFollowedEvent {
  readonly followerId: string;
  readonly followeeId: string;
  readonly occurredAt: Date;
}

export interface SubscriptionPurchasedEvent {
  readonly subscriberId: string;
  readonly creatorId: string;
  readonly planId: string;
  readonly amountKobo: number;
  readonly occurredAt: Date;
}

export interface ConsultationBookedEvent {
  readonly consultationId: string;
  readonly patientId: string;
  readonly providerId: string;
  readonly scheduledFor: Date;
  readonly occurredAt: Date;
}

export interface CoursePurchasedEvent {
  readonly buyerId: string;
  readonly creatorId: string;
  readonly courseId: string;
  readonly amountKobo: number;
  readonly occurredAt: Date;
}

export interface LivestreamScheduledEvent {
  readonly creatorId: string;
  readonly livestreamId: string;
  readonly scheduledFor: Date;
  readonly title: string;
  readonly occurredAt: Date;
}

export interface BoostReceivedEvent {
  readonly senderId: string;
  readonly recipientId: string;
  readonly boostId: string;
  readonly amountCoins: number;
  readonly occurredAt: Date;
}

/**
 * Implement this interface to handle a domain event and dispatch an FCM push.
 * Register concrete handlers in FirebaseModule providers.
 */
export interface NotificationEventHandler<TEvent> {
  handle(event: TEvent): Promise<void>;
}
