export type HospitalApprovalStatus = 'pending' | 'approved' | 'held';

export const hospitalApprovals = [
  {
    id: 'hosp-001',
    hospital: 'LagosCare Hospital',
    servicesListed: 42,
    status: 'approved' as HospitalApprovalStatus,
    note: 'Core specialties and emergency coverage are already verified.',
  },
  {
    id: 'hosp-002',
    hospital: 'Aster Clinic',
    servicesListed: 18,
    status: 'pending' as HospitalApprovalStatus,
    note: 'Awaiting clinical directory confirmation and contact validation.',
  },
  {
    id: 'hosp-003',
    hospital: 'Northpoint Medical',
    servicesListed: 27,
    status: 'held' as HospitalApprovalStatus,
    note: 'Partner onboarding is paused until documentation is refreshed.',
  },
];
