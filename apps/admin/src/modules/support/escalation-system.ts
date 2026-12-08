import { requireAdminApiList } from '../../lib/admin-api';
import type {
  AdminModerationCaseDto,
  AdminVisitSafetyNoteInputDto,
  VisitSafetyLogDto,
  VisitSafetySessionDto,
  VisitSafetySessionStatus,
} from '../../types/admin-api';
import { callAdminApi } from '../auth/admin-api-session';

export type EscalationCaseRecord = AdminModerationCaseDto;
export type VisitSafetySessionRecord = VisitSafetySessionDto;
export type VisitSafetyLogRecord = VisitSafetyLogDto;

export function listEscalationCases(token: string) {
  return callAdminApi(token, async (api) => {
    const cases = await api.escalations.listModerationCases();
    return requireAdminApiList<AdminModerationCaseDto>(cases, 'Moderation case list');
  });
}

export function listVisitSafetySessions(token: string, status?: VisitSafetySessionStatus) {
  return callAdminApi(token, async (api) => {
    const sessions = await api.escalations.listVisitSessions(status ? { status } : {});
    return requireAdminApiList<VisitSafetySessionDto>(sessions, 'Visit safety session list');
  });
}

export function listVisitSafetyLogs(token: string, sessionId?: string) {
  return callAdminApi(token, async (api) => {
    const logs = await api.escalations.listVisitLogs(sessionId ? { sessionId } : {});
    return requireAdminApiList<VisitSafetyLogDto>(logs, 'Visit safety log list');
  });
}

export function addVisitSafetyAdminNote(
  token: string,
  sessionId: string,
  input: AdminVisitSafetyNoteInputDto,
) {
  return callAdminApi(token, async (api) => {
    const result = await api.escalations.addVisitAdminNote(sessionId, input);

    if (!result?.session?.id || !result.log?.id) {
      throw new Error('Visit safety admin note response did not include a session and log.');
    }

    return result;
  });
}

export function runVisitSafetyNoCheckoutDetection(token: string) {
  return callAdminApi(token, async (api) => {
    const result = await api.escalations.runNoCheckoutDetection();
    if (!result || typeof result.checkedAt !== 'string' || !Array.isArray(result.flagged)) {
      throw new Error('No-checkout detection response did not include checkedAt and flagged.');
    }
    return result;
  });
}

export function caseHasEscalationSignal(caseRecord: AdminModerationCaseDto) {
  if (caseRecord.escalationRequired) {
    return true;
  }

  if (typeof caseRecord.status === 'string' && caseRecord.status.includes('escalated')) {
    return true;
  }

  if (caseRecord.escalationStatus && caseRecord.escalationStatus !== 'none') {
    return true;
  }

  return (caseRecord.signals ?? []).some((signal) => {
    const severity = signal.severity;
    return severity === 'high' || severity === 'critical';
  });
}
