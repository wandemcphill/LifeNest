
export type VerificationReviewStatus = 'pending' | 'approved' | 'rejected';

export const pendingProfessionals = [
  {
    id: 'ver-001',
    name: 'Dr. Adaeze',
    role: 'Gynecologist',
    specialty: 'Maternal health',
    submittedAt: 'Today',
    status: 'pending' as VerificationReviewStatus,
    note: 'License and clinic affiliation are attached for manual review.',
  },
  {
    id: 'ver-002',
    name: 'PharmCare Plus',
    role: 'Pharmacy',
    specialty: 'Dispensing and delivery',
    submittedAt: 'Today',
    status: 'pending' as VerificationReviewStatus,
    note: 'Business registration and storefront verification are attached.',
  },
];
