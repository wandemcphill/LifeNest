import { requireAdminApiList } from '../../lib/admin-api';
import type {
  AdminModerationCaseDto,
  AdminReconciliationReportDto,
  AdminReconciliationReportInputDto,
  HealthcareRoomModerationReportDto,
  PaymentReconciliationInputDto,
  PaymentReconciliationReportDto,
} from '../../types/admin-api';
import { callAdminApi } from '../auth/admin-api-session';
import {
  createEscrowReconciliationReport,
  createPaymentReconciliationReport,
  getEscrowReconciliationReport,
  getPaymentReconciliationReport,
  listEscrowReconciliationReports,
  listPaymentReconciliationReports,
} from '../finance/platform-revenue';

export type MemberReportRecord = AdminModerationCaseDto;
export type RoomMemberReportRecord = HealthcareRoomModerationReportDto;
export type PaymentReportRecord = PaymentReconciliationReportDto;
export type EscrowReportRecord = AdminReconciliationReportDto;

export function isMemberReport(caseRecord: AdminModerationCaseDto) {
  return Boolean(caseRecord.report && typeof caseRecord.report === 'object');
}

export function listMemberReports(token: string) {
  return callAdminApi(token, async (api) => {
    const cases = await api.reports.listModerationCases();
    return requireAdminApiList<AdminModerationCaseDto>(cases, 'Member report list').filter(isMemberReport);
  });
}

export function listRoomMemberReports(token: string, roomId: string) {
  return callAdminApi(token, async (api) => {
    const reports = await api.reports.listRoomReports(roomId);
    return requireAdminApiList<HealthcareRoomModerationReportDto>(reports, 'Room report list');
  });
}

export {
  createEscrowReconciliationReport,
  createPaymentReconciliationReport,
  getEscrowReconciliationReport,
  getPaymentReconciliationReport,
  listEscrowReconciliationReports,
  listPaymentReconciliationReports,
};

export type { AdminReconciliationReportInputDto, PaymentReconciliationInputDto };
