import { Injectable, Optional } from '@nestjs/common';
import { EligibilityService } from '../eligibility/eligibility.service';
import { EligibilityAnswers } from '../eligibility/eligibility.core';

export type AssistantContext =
  | 'general'
  | 'life_network'
  | 'consultations'
  | 'marketplace'
  | 'feed'
  | 'institution_console';

export type AssistantTool =
  | 'eligibility_check'
  | 'specialist_triage'
  | 'org_onboarding';

export interface AssistantSuggestedAction {
  label: string;
  route?: string;
}

export interface AssistantReply {
  reply: string;
  usedTools: AssistantTool[];
  disclaimers: string[];
  suggestedActions: AssistantSuggestedAction[];
}

const MEDICAL_DISCLAIMER =
  'This is general information, not medical advice. Please confirm with a verified professional.';

/**
 * "Ask LifeNest" — a grounded assistant orchestrator. It routes a message to
 * internal TOOLS (eligibility engine, specialist triage) under the caller's
 * context, rather than free-forming over sensitive data. It is educational only,
 * never diagnoses, never decides eligibility (the rules engine + a verified
 * facility do), and always carries a defer-to-professional disclaimer.
 *
 * A large-language model can slot in behind this same interface later; the tool
 * routing, grounding, and safety rails stay the same.
 */
@Injectable()
export class AssistantService {
  constructor(@Optional() private readonly eligibility?: EligibilityService) {}

  reply(input: { context: AssistantContext; message: string }): AssistantReply {
    const text = (input.message || '').toLowerCase();
    const disclaimers = [MEDICAL_DISCLAIMER];

    // Institution-console onboarding copilot.
    if (input.context === 'institution_console') {
      return {
        reply:
          'I can help you set up your organization — create your profile, add ' +
          'services, invite staff, or manage inventory. What would you like to do first?',
        usedTools: ['org_onboarding'],
        disclaimers: [],
        suggestedActions: [
          { label: 'Set up profile', route: '/console/profile' },
          { label: 'Add a service', route: '/console/services' },
          { label: 'Invite staff', route: '/console/staff' },
        ],
      };
    }

    // Donation / eligibility intent.
    if (
      input.context === 'life_network' ||
      /donat|blood|eligib|plasma|platelet|donor/.test(text)
    ) {
      const answers = this.extractEligibilityAnswers(text);
      const usedTools: AssistantTool[] = [];
      let reply: string;

      if (this.eligibility && Object.keys(answers).length > 0) {
        const r = this.eligibility.check('blood', answers);
        usedTools.push('eligibility_check');
        const lead =
          r.result === 'eligible'
            ? 'Based on that, you may be eligible to donate.'
            : r.result === 'deferred_permanent'
              ? 'Based on that, donation would not be advised.'
              : 'Based on that, you may need to wait or be reviewed first.';
        reply = [lead, ...r.reasons, r.educational].join(' ');
      } else {
        reply =
          'You can check whether you are eligible to donate in about a minute. ' +
          MEDICAL_DISCLAIMER;
      }

      return {
        reply,
        usedTools,
        disclaimers,
        suggestedActions: [
          { label: 'Check your eligibility', route: '/life-network' },
        ],
      };
    }

    // Symptom / triage intent.
    if (/pain|fever|headache|symptom|sick|unwell|hurts?|see a doctor|consult/.test(text)) {
      const specialty = this.triage(text);
      return {
        reply:
          `From what you described, a ${specialty} may be able to help. I can't ` +
          `diagnose — please book a consultation with a verified doctor to be sure.`,
        usedTools: ['specialist_triage'],
        disclaimers,
        suggestedActions: [
          { label: 'Book a consultation', route: '/consultations' },
        ],
      };
    }

    // General.
    return {
      reply:
        'I can help you check donation eligibility, find care, or understand a ' +
        'health topic. What would you like to do?',
      usedTools: [],
      disclaimers,
      suggestedActions: [
        { label: 'Explore Life Network', route: '/life-network' },
        { label: 'Book a consultation', route: '/consultations' },
      ],
    };
  }

  private extractEligibilityAnswers(text: string): EligibilityAnswers {
    const a: Record<string, boolean> = {};
    if (/malaria/.test(text)) a.hadMalariaRecently = true;
    if (/tattoo|piercing/.test(text)) a.recentTattooOrPiercing = true;
    if (/pregnan|gave birth|postpartum|breastfeed/.test(text))
      a.isPregnantOrRecentlyPostpartum = true;
    if (/surgery|operation|operated/.test(text)) a.recentSurgery = true;
    if (/unwell|feeling sick|fever|flu/.test(text)) a.feelingUnwellToday = true;
    if (/hiv/.test(text)) a.hivPositive = true;
    if (/hepatitis/.test(text)) a.hepatitisPositive = true;
    return a as EligibilityAnswers;
  }

  private triage(text: string): string {
    if (/heart|chest/.test(text)) return 'cardiologist';
    if (/skin|rash|acne/.test(text)) return 'dermatologist';
    if (/tooth|teeth|dental|gum/.test(text)) return 'dentist';
    if (/pregnan|period|menstru|ovar|fertility/.test(text)) return 'gynaecologist';
    if (/child|baby|infant|toddler/.test(text)) return 'paediatrician';
    if (/mental|anxiety|depress|stress|sleep/.test(text))
      return 'mental health professional';
    if (/eye|vision|sight/.test(text)) return 'ophthalmologist';
    return 'general practitioner';
  }
}
