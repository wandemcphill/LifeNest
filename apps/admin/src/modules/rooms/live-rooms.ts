export type LiveRoomStatus = 'live' | 'upcoming' | 'review';

export const liveRooms = [
  {
    id: 'room-001',
    title: 'Live Antenatal',
    participants: 842,
    host: 'LifeNest care team',
    status: 'live' as LiveRoomStatus,
    note: 'Captions enabled and room moderation active.',
  },
  {
    id: 'room-002',
    title: 'Men Mental Health',
    participants: 218,
    host: 'Community host group',
    status: 'upcoming' as LiveRoomStatus,
    note: 'Starts in 15 minutes with a moderator assigned.',
  },
  {
    id: 'room-003',
    title: 'Clinic Q&A',
    participants: 76,
    host: 'Clinical education',
    status: 'review' as LiveRoomStatus,
    note: 'Review-gated until host verification is confirmed.',
  },
];
