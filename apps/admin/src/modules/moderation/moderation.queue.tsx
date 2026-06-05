export type ModerationVisibilityState = 'ok' | 'watch' | 'hold' | 'blocked';

export type ModerationPriority = 'standard' | 'elevated' | 'urgent';

export type ModerationSignal = {
  state: ModerationVisibilityState;
  label: string;
  detail: string;
};

export type ModerationQueueItem = {
  id: string;
  type: string;
  queue: string;
  title: string;
  source: string;
  submittedAt: string;
  reason: string;
  priority: ModerationPriority;
  trust: ModerationSignal & {
    score: number;
    tier: string;
  };
  claim: ModerationSignal & {
    scope: string;
  };
  misinformation: ModerationSignal & {
    risk: number;
  };
  amplification: ModerationSignal & {
    allowed: boolean;
  };
  nextAction: string;
};

export const moderationQueue: ModerationQueueItem[] = [
  {
    id: 'mod-1001',
    type: 'support_group',
    queue: 'Community safety',
    title: 'Harassment report in fertility support group',
    source: 'Support group thread',
    submittedAt: '12 min ago',
    reason: 'harmful_language',
    priority: 'elevated',
    trust: {
      state: 'watch',
      label: 'Known member',
      detail: 'Trust score 62%; two prior removals in the last quarter.',
      score: 0.62,
      tier: 'community_member',
    },
    claim: {
      state: 'ok',
      label: 'No health claim',
      detail: 'Report is centered on conduct, not medical advice.',
      scope: 'conduct_only',
    },
    misinformation: {
      state: 'ok',
      label: 'Low risk',
      detail: 'No misinformation signals detected in the reported excerpt.',
      risk: 0.08,
    },
    amplification: {
      state: 'hold',
      label: 'Replies limited',
      detail: 'Thread stays visible, but reply prompts are slowed while reviewed.',
      allowed: false,
    },
    nextAction: 'Review reported comments and decide whether to remove or warn.',
  },
  {
    id: 'mod-1002',
    type: 'creator_room',
    queue: 'Medical safety',
    title: 'Creator room claims herbal drops reverse infection',
    source: 'Creator room post',
    submittedAt: '18 min ago',
    reason: 'medical_misinformation',
    priority: 'urgent',
    trust: {
      state: 'blocked',
      label: 'Unverified creator',
      detail: 'Trust score 18%; no clinical credential attached.',
      score: 0.18,
      tier: 'unverified_creator',
    },
    claim: {
      state: 'blocked',
      label: 'Treatment claim',
      detail: 'Post makes a direct reversal claim for a medical condition.',
      scope: 'treatment_outcome',
    },
    misinformation: {
      state: 'blocked',
      label: 'High risk',
      detail: 'Matches unsupported cure and anti-treatment signal patterns.',
      risk: 0.91,
    },
    amplification: {
      state: 'blocked',
      label: 'Amplification locked',
      detail: 'Boosting, recommendations, and repost prompts remain disabled.',
      allowed: false,
    },
    nextAction: 'Hold content, request evidence, and escalate for medical review.',
  },
  {
    id: 'mod-1003',
    type: 'nest_reel',
    queue: 'Claim review',
    title: 'Short video recommends a dangerous herbal dosage',
    source: 'NestReel upload',
    submittedAt: '34 min ago',
    reason: 'dangerous_herbal_recommendation',
    priority: 'urgent',
    trust: {
      state: 'hold',
      label: 'Limited history',
      detail: 'Trust score 44%; creator has not completed safety onboarding.',
      score: 0.44,
      tier: 'new_creator',
    },
    claim: {
      state: 'hold',
      label: 'Dosage claim',
      detail: 'Video gives specific dosing guidance without review context.',
      scope: 'dosage_guidance',
    },
    misinformation: {
      state: 'watch',
      label: 'Elevated risk',
      detail: 'Signals are not conclusive, but the dose may be unsafe.',
      risk: 0.58,
    },
    amplification: {
      state: 'blocked',
      label: 'Amplification locked',
      detail: 'Feed ranking and NestPulse actions are blocked until disposition.',
      allowed: false,
    },
    nextAction: 'Route to claim reviewer and keep distribution locked.',
  },
];
