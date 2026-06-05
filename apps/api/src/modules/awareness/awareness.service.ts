import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

export type AwarenessCampaignStatus = 'active' | 'scheduled' | 'completed';
export type AwarenessImpactType =
  | 'screening'
  | 'donation'
  | 'appointment'
  | 'education'
  | 'recovery'
  | 'awareness';
export type BloodUrgency = 'routine' | 'urgent' | 'critical';

export interface AwarenessCampaign {
  id: string;
  title: string;
  topic: string;
  status: AwarenessCampaignStatus;
  countryCode: string;
  region: string;
  languageCodes: string[];
  summary: string;
  safetyLabel: string;
  communityAmplifiers: number;
  nestPulseAmplification: number;
  impact: Record<AwarenessImpactType, number>;
  createdAt: string;
  endsAt?: string;
}

export interface BloodRequest {
  id: string;
  bloodTypes: string[];
  facilityName: string;
  city: string;
  urgency: BloodUrgency;
  unitsNeeded: number;
  contactWindow: string;
  safetyNote: string;
  createdAt: string;
}

export interface DonorPledgeInput {
  userId?: string;
  bloodType?: string;
  city?: string;
  requestId?: string;
  contactConsent?: boolean;
}

interface DonorPledge {
  id: string;
  userId: string;
  bloodType: string;
  city: string;
  requestId?: string;
  contactConsent: boolean;
  status: 'received' | 'matched_pending_review';
  safetyNote: string;
  createdAt: string;
}

const IMPACT_KEYS: AwarenessImpactType[] = [
  'screening',
  'donation',
  'appointment',
  'education',
  'recovery',
  'awareness',
];

const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];

const CAMPAIGNS: AwarenessCampaign[] = [
  {
    id: 'campaign-hiv-awareness-ng-2026',
    title: 'Know Your Status. Break the Silence.',
    topic: 'HIV awareness',
    status: 'active',
    countryCode: 'NG',
    region: 'Nigeria',
    languageCodes: ['en', 'yo', 'ig', 'ha'],
    summary:
      'Community education for HIV testing, stigma reduction, PrEP awareness, and clinic escalation.',
    safetyLabel:
      'Educational campaign only; clinic testing and licensed care are encouraged.',
    communityAmplifiers: 18400,
    nestPulseAmplification: 820,
    impact: {
      screening: 847,
      donation: 0,
      appointment: 120,
      education: 94000,
      recovery: 203,
      awareness: 18400,
    },
    createdAt: '2026-05-01T08:00:00.000Z',
    endsAt: '2026-06-30T23:59:59.000Z',
  },
  {
    id: 'campaign-blood-donor-network-lagos',
    title: 'O+ Donors Needed Across Lagos',
    topic: 'Blood donation',
    status: 'active',
    countryCode: 'NG',
    region: 'Lagos',
    languageCodes: ['en', 'yo'],
    summary:
      'Donor education, readiness checks, and hospital-facing urgent request visibility.',
    safetyLabel:
      'LifeNest never guarantees eligibility; donation is confirmed only by approved blood-bank screening.',
    communityAmplifiers: 6200,
    nestPulseAmplification: 450,
    impact: {
      screening: 0,
      donation: 312,
      appointment: 0,
      education: 27000,
      recovery: 0,
      awareness: 6200,
    },
    createdAt: '2026-05-14T08:00:00.000Z',
  },
];

const BLOOD_REQUESTS: BloodRequest[] = [
  {
    id: 'blood-request-luth-o-positive',
    bloodTypes: ['O+'],
    facilityName: 'Lagos University Teaching Hospital',
    city: 'Lagos',
    urgency: 'critical',
    unitsNeeded: 6,
    contactWindow: 'within 4 hours',
    safetyNote:
      'Emergency blood requests are routed to verified facilities; donors must pass clinical screening.',
    createdAt: '2026-05-27T16:45:00.000Z',
  },
  {
    id: 'blood-request-abuja-ab-negative',
    bloodTypes: ['AB-'],
    facilityName: 'National Hospital Abuja',
    city: 'Abuja',
    urgency: 'urgent',
    unitsNeeded: 2,
    contactWindow: 'today',
    safetyNote:
      'LifeNest records pledge intent only; facility staff confirm eligibility and appointment timing.',
    createdAt: '2026-05-27T10:30:00.000Z',
  },
];

@Injectable()
export class AwarenessService {
  private readonly campaigns = new Map(
    CAMPAIGNS.map((campaign) => [campaign.id, this.cloneCampaign(campaign)]),
  );
  private readonly bloodRequests = new Map(
    BLOOD_REQUESTS.map((request) => [request.id, { ...request }]),
  );
  private readonly donorPledges: DonorPledge[] = [];

  getPolicy() {
    return {
      diagnosticLanguageAllowed: false as const,
      clinicalEligibilityDecision: 'verified_facility_only' as const,
      amplificationCurrency: 'nestpulse' as const,
      misinformationAmplification: 'blocked' as const,
      donorPrivacy: 'contact_consent_required' as const,
      supportedImpactTypes: IMPACT_KEYS,
      bloodTypes: BLOOD_TYPES,
      lowBandwidthReady: true,
    };
  }

  listCampaigns(status?: string) {
    const normalized = this.normalizeStatus(status);
    return [...this.campaigns.values()]
      .filter((campaign) => !normalized || campaign.status === normalized)
      .map((campaign) => this.cloneCampaign(campaign));
  }

  getCampaign(campaignId: string) {
    const campaign = this.campaigns.get(campaignId);

    if (!campaign) {
      throw new NotFoundException('Awareness campaign was not found.');
    }

    return this.cloneCampaign(campaign);
  }

  amplifyCampaign(campaignId: string, input: { amountCoins?: number } = {}) {
    const campaign = this.getCampaign(campaignId);
    const amountCoins = this.normalizeCoinAmount(input.amountCoins);
    const next = {
      ...campaign,
      communityAmplifiers: campaign.communityAmplifiers + 1,
      nestPulseAmplification: campaign.nestPulseAmplification + amountCoins,
      impact: {
        ...campaign.impact,
        awareness: campaign.impact.awareness + 1,
      },
    };

    this.campaigns.set(campaignId, next);

    return {
      accepted: true,
      campaign: this.cloneCampaign(next),
      policy: {
        paidBoostHasDiminishingReturns: true,
        unsafeAmplificationBlocked: true,
      },
    };
  }

  getImpactSummary() {
    const summary = Object.fromEntries(
      IMPACT_KEYS.map((key) => [key, 0]),
    ) as Record<AwarenessImpactType, number>;

    for (const campaign of this.campaigns.values()) {
      for (const key of IMPACT_KEYS) {
        summary[key] += campaign.impact[key] || 0;
      }
    }

    return {
      generatedAt: new Date().toISOString(),
      totalLivesTouched:
        summary.screening +
        summary.donation * 3 +
        summary.appointment +
        summary.recovery +
        Math.floor(summary.awareness / 100),
      impact: summary,
      campaigns: this.listCampaigns('active').length,
    };
  }

  getBloodSummary() {
    const requests = [...this.bloodRequests.values()];
    const byBloodType = Object.fromEntries(
      BLOOD_TYPES.map((type) => [type, 0]),
    ) as Record<string, number>;

    for (const request of requests) {
      for (const type of request.bloodTypes) {
        byBloodType[type] = (byBloodType[type] || 0) + request.unitsNeeded;
      }
    }

    return {
      activeRequests: requests.length,
      criticalRequests: requests.filter(
        (request) => request.urgency === 'critical',
      ).length,
      donorPledges: this.donorPledges.length,
      neededUnitsByBloodType: byBloodType,
      safetyNote:
        'Blood donation matching is educational and coordination-only until a verified facility screens the donor.',
    };
  }

  listBloodRequests(urgency?: string) {
    const normalized = this.normalizeUrgency(urgency);
    return [...this.bloodRequests.values()]
      .filter((request) => !normalized || request.urgency === normalized)
      .map((request) => ({ ...request }));
  }

  createDonorPledge(input: DonorPledgeInput = {}) {
    const bloodType = this.normalizeBloodType(input.bloodType);
    const city = this.normalizeText(input.city, 'city');
    const requestId = input.requestId?.trim();

    if (requestId && !this.bloodRequests.has(requestId)) {
      throw new NotFoundException('Blood request was not found.');
    }

    if (input.contactConsent !== true) {
      throw new BadRequestException(
        'contactConsent is required before donor outreach.',
      );
    }

    const pledge: DonorPledge = {
      id: `donor_pledge_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      userId: input.userId?.trim() || 'anonymous',
      bloodType,
      city,
      requestId,
      contactConsent: true,
      status: requestId ? 'matched_pending_review' : 'received',
      safetyNote:
        'Pledge received. A verified facility must confirm donor eligibility before donation.',
      createdAt: new Date().toISOString(),
    };

    this.donorPledges.push(pledge);

    return { accepted: true, pledge: { ...pledge } };
  }

  private normalizeStatus(
    status?: string,
  ): AwarenessCampaignStatus | undefined {
    const normalized = status?.trim() as AwarenessCampaignStatus | undefined;
    return normalized &&
      ['active', 'scheduled', 'completed'].includes(normalized)
      ? normalized
      : undefined;
  }

  private normalizeUrgency(urgency?: string): BloodUrgency | undefined {
    const normalized = urgency?.trim() as BloodUrgency | undefined;
    return normalized && ['routine', 'urgent', 'critical'].includes(normalized)
      ? normalized
      : undefined;
  }

  private normalizeBloodType(value?: string) {
    const normalized = value?.trim().toUpperCase();

    if (!normalized || !BLOOD_TYPES.includes(normalized)) {
      throw new BadRequestException('A valid bloodType is required.');
    }

    return normalized;
  }

  private normalizeText(value: unknown, label: string) {
    const normalized = typeof value === 'string' ? value.trim() : '';

    if (!normalized) {
      throw new BadRequestException(`${label} is required.`);
    }

    return normalized.slice(0, 120);
  }

  private normalizeCoinAmount(value?: number) {
    const amount = Math.floor(Number(value ?? 0));

    if (!Number.isFinite(amount) || amount < 0) {
      throw new BadRequestException(
        'amountCoins must be a non-negative integer.',
      );
    }

    return Math.min(amount, 10000);
  }

  private cloneCampaign(campaign: AwarenessCampaign): AwarenessCampaign {
    return {
      ...campaign,
      languageCodes: [...campaign.languageCodes],
      impact: { ...campaign.impact },
    };
  }
}
