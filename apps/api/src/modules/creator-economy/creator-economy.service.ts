
import { BadRequestException, Injectable } from '@nestjs/common';

export interface CreatorEconomyEvent {
  id: string;
  creatorId: string;
  type: 'room_rental' | 'subscription' | 'tip' | 'replay_purchase';
  amount: number;
  currency: string;
  platformAmount: number;
  creatorAmount: number;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

@Injectable()
export class CreatorEconomyService {
  private readonly events: CreatorEconomyEvent[] = [];

  recordEvent(input: {
    creatorId?: string;
    type?: CreatorEconomyEvent['type'];
    amount?: number;
    currency?: string;
    metadata?: Record<string, unknown>;
  }) {
    const creatorId = `${input.creatorId || ''}`.trim();
    const type = input.type || 'subscription';
    const amount = this.roundMoney(input.amount ?? 0);

    if (!creatorId) {
      throw new BadRequestException('creatorId is required.');
    }

    if (!['room_rental', 'subscription', 'tip', 'replay_purchase'].includes(type)) {
      throw new BadRequestException('Creator economy event type is invalid.');
    }

    if (amount < 0) {
      throw new BadRequestException('Creator economy amount cannot be negative.');
    }

    const platformAmount = this.roundMoney(amount * 0.4);
    const event: CreatorEconomyEvent = {
      id: `creator-event-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      creatorId,
      type,
      amount,
      currency: (input.currency || 'NGN').toUpperCase(),
      platformAmount,
      creatorAmount: this.roundMoney(amount - platformAmount),
      metadata: input.metadata ? { ...input.metadata } : undefined,
      createdAt: new Date().toISOString(),
    };

    this.events.push(event);
    return { ...event };
  }

  recordTip(input: { creatorId?: string; amount?: number; currency?: string; metadata?: Record<string, unknown> }) {
    return this.recordEvent({ ...input, type: 'tip' });
  }

  recordRoomRental(input: {
    creatorId?: string;
    amount?: number;
    currency?: string;
    metadata?: Record<string, unknown>;
  }) {
    return this.recordEvent({ ...input, type: 'room_rental' });
  }

  creatorMetrics(creatorId?: string) {
    const events = this.events.filter((event) => !creatorId || event.creatorId === creatorId);

    return {
      creatorId,
      subscribers: events.filter((event) => event.type === 'subscription').length,
      roomRentals: events.filter((event) => event.type === 'room_rental').length,
      replayPurchases: events.filter((event) => event.type === 'replay_purchase').length,
      tips: this.sum(events.filter((event) => event.type === 'tip').map((event) => event.amount)),
      monthlyRevenue: this.sum(events.map((event) => event.creatorAmount)),
      platformRevenue: this.sum(events.map((event) => event.platformAmount)),
      split: '40/60',
      events: events.map((event) => ({ ...event, metadata: event.metadata ? { ...event.metadata } : undefined })),
    };
  }

  canHostCreatorRoom(creatorId: string) {
    const activeRoomRentals = this.events.filter(
      (event) => event.creatorId === creatorId && event.type === 'room_rental',
    ).length;

    return {
      creatorId,
      canHost: activeRoomRentals > 0,
      activeRoomRentals,
      rule: 'Users become creators only after renting rooms.',
    };
  }

  private sum(values: number[]) {
    return this.roundMoney(values.reduce((total, value) => total + value, 0));
  }

  private roundMoney(amount: number) {
    return Math.round(amount * 100) / 100;
  }
}
