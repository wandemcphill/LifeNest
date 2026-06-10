export type EscalationLevel = 'low' | 'medium' | 'high' | 'critical';
export type EscalationStatus = 'open' | 'assigned' | 'resolved';

export type EscalationCase = {
  id: string;
  title: string;
  level: EscalationLevel;
  status: EscalationStatus;
  owner: string;
  note: string;
  summary: string;
};

export class EscalationSystem {
  readonly queue: EscalationCase[] = [
    {
      id: 'esc-001',
      title: 'Misrouted payout follow-up',
      level: 'medium',
      status: 'open',
      owner: 'Unassigned',
      note: 'Needs trust review and a clear owner before user update.',
      summary: 'Payout was delayed after a release gate check.',
    },
    {
      id: 'esc-002',
      title: 'Crisis handoff acknowledgement',
      level: 'critical',
      status: 'assigned',
      owner: 'Ops lead',
      note: 'Acknowledged but not yet closed. Keep response visible to staff.',
      summary: 'Safety escalation needs closeout confirmation.',
    },
    {
      id: 'esc-003',
      title: 'Support reply backlog',
      level: 'low',
      status: 'open',
      owner: 'Support queue',
      note: 'Low urgency but should not sit unassigned for too long.',
      summary: 'Queue item waiting on first response.',
    },
  ];

  escalateRiskLevel(level: string) {
    return {
      escalationLevel: level,
      notifyModerators: true,
      routingTeam: routingTeamForLevel(level),
      nextStep: nextStepForLevel(level),
    };
  }
}

function routingTeamForLevel(level: string) {
  if (level === 'critical') {
    return 'incident response';
  }

  if (level === 'high') {
    return 'trust and safety';
  }

  if (level === 'medium') {
    return 'support operations';
  }

  return 'frontline support';
}

function nextStepForLevel(level: string) {
  if (level === 'critical') {
    return 'Assign immediately and keep the case visible until closeout is confirmed.';
  }

  if (level === 'high') {
    return 'Review the case, assign an owner, and record the response path.';
  }

  if (level === 'medium') {
    return 'Route to support operations and give it a named owner.';
  }

  return 'Review in the regular support queue and resolve when possible.';
}
