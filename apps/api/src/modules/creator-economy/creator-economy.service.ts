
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

  recordEvent(_input: {
    creatorId?: string;
    type?: CreatorEconomyEvent['type'];
    amount?: number;
    currency?: string;
    metadata?: Record<string, unknown>;
  }) {
    throw new BadRequestException(
      'Creator economy amounts are recorded only through wallet settlement. This route does not move money.',
    );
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
    return {
      creatorId,
      canHost: false,
      activeRoomRentals: 0,
      rule: 'Unpaid rentals do not grant hosting.',
    };
  }

  private sum(values: number[]) {
    return this.roundMoney(values.reduce((total, value) => total + value, 0));
  }

  private roundMoney(amount: number) {
    return Math.round(amount * 100) / 100;
  }
}
