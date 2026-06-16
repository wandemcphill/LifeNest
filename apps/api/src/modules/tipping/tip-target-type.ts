export type TipTargetType =
  | 'VIDEO'
  | 'PHOTO'
  | 'REEL'
  | 'PROFILE'
  | 'LIVESTREAM'
  | 'ROOM'
  | 'REPLAY';

export const TIP_TARGET_TYPES: ReadonlyArray<TipTargetType> = [
  'VIDEO',
  'PHOTO',
  'REEL',
  'PROFILE',
  'LIVESTREAM',
  'ROOM',
  'REPLAY',
];

// Maps inbound aliases (legacy contentType/contextType strings, plurals, casing)
// onto the canonical polymorphic tip target types.
const ALIASES: Record<string, TipTargetType> = {
  video: 'VIDEO',
  videos: 'VIDEO',
  clip: 'VIDEO',
  photo: 'PHOTO',
  photos: 'PHOTO',
  picture: 'PHOTO',
  pictures: 'PHOTO',
  image: 'PHOTO',
  reel: 'REEL',
  reels: 'REEL',
  nestreel: 'REEL',
  profile: 'PROFILE',
  creator: 'PROFILE',
  creatorprofile: 'PROFILE',
  livestream: 'LIVESTREAM',
  live: 'LIVESTREAM',
  stream: 'LIVESTREAM',
  room: 'ROOM',
  rooms: 'ROOM',
  space: 'ROOM',
  replay: 'REPLAY',
  replays: 'REPLAY',
  recording: 'REPLAY',
  vod: 'REPLAY',
};

export function normalizeTipTargetType(value?: string): TipTargetType | undefined {
  if (!value || typeof value !== 'string') {
    return undefined;
  }
  const key = value.trim().toLowerCase().replace(/[\s_-]+/g, '');
  if ((TIP_TARGET_TYPES as string[]).includes(key.toUpperCase())) {
    return key.toUpperCase() as TipTargetType;
  }
  return ALIASES[key];
}
