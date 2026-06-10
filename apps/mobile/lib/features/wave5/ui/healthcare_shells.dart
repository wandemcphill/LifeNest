import 'package:flutter/material.dart';

import '../../../core/widgets/lifenest_primitives.dart';

class Wave5HealthcareShell extends StatelessWidget {
  const Wave5HealthcareShell({super.key});

  static const List<_CareCategory> _categories = [
    _CareCategory(
      label: 'Practitioners',
      icon: Icons.badge_outlined,
      tone: Color(0xFF0F766E),
    ),
    _CareCategory(
      label: 'Hospitals',
      icon: Icons.local_hospital_outlined,
      tone: Color(0xFF2563EB),
    ),
    _CareCategory(
      label: 'Tests and labs',
      icon: Icons.science_outlined,
      tone: Color(0xFF7C3AED),
    ),
    _CareCategory(
      label: 'Pharmacies',
      icon: Icons.local_pharmacy_outlined,
      tone: Color(0xFFB45309),
    ),
  ];

  static const List<_PractitionerPreview> _practitioners = [
    _PractitionerPreview(
      name: 'Dr. Amara Okonkwo',
      role: 'General practitioner',
      specialty: 'Primary care',
      location: 'Lekki, Lagos',
      availability: 'Next available slot: Tue 10:30',
      rating: '4.9',
      verifiedLabel: 'MDCN verified',
      color: Color(0xFF0F766E),
      icon: Icons.medical_services_outlined,
      tags: ['Video consult', 'In-person', 'Credentialed'],
    ),
    _PractitionerPreview(
      name: 'Nurse Tola Adebayo',
      role: 'Registered nurse',
      specialty: 'Care navigation',
      location: 'Ikeja, Lagos',
      availability: 'Next available slot: Wed 14:00',
      rating: '4.8',
      verifiedLabel: 'NMCN verified',
      color: Color(0xFF2563EB),
      icon: Icons.health_and_safety_outlined,
      tags: ['Home visit', 'Telehealth', 'Verified'],
    ),
  ];

  static const List<_DirectoryPreview> _directory = [
    _DirectoryPreview(
      title: 'Greenfield Hospital',
      category: 'Hospital',
      location: 'Victoria Island',
      meta: 'Verified facility details and service scope are available.',
      status: 'Verification current',
      color: Color(0xFF2563EB),
      icon: Icons.local_hospital_outlined,
    ),
    _DirectoryPreview(
      title: 'Mainland Diagnostics',
      category: 'Tests and labs',
      location: 'Yaba',
      meta: 'Lab order lifecycle tracks sample collection and result review.',
      status: 'Order-ready',
      color: Color(0xFF7C3AED),
      icon: Icons.biotech_outlined,
    ),
    _DirectoryPreview(
      title: 'CarePoint Pharmacy',
      category: 'Pharmacy',
      location: 'Surulere',
      meta: 'Prescription lifecycle exposes clinician review and pharmacy handoff.',
      status: 'Review tracked',
      color: Color(0xFFB45309),
      icon: Icons.local_pharmacy_outlined,
    ),
  ];

  static const List<_LabPreview> _labs = [
    _LabPreview(
      title: 'Diagnostic request',
      subtitle: 'Practitioner-requested tests use the lab order contract.',
      status: 'Ordered',
      icon: Icons.assignment_outlined,
      color: Color(0xFF7C3AED),
    ),
    _LabPreview(
      title: 'Sample collection',
      subtitle: 'Collection and processing states stay visible to the patient.',
      status: 'Assigned',
      icon: Icons.event_available_outlined,
      color: Color(0xFF0F766E),
    ),
    _LabPreview(
      title: 'Results inbox',
      subtitle: 'Results release after clinician review and abnormal escalation.',
      status: 'Clinician review',
      icon: Icons.fact_check_outlined,
      color: Color(0xFF71717A),
    ),
  ];

  static const List<_BookingStep> _bookingSteps = [
    _BookingStep(
      label: 'Choose care mode',
      value: 'Video or in-person care',
      icon: Icons.video_call_outlined,
      locked: false,
    ),
    _BookingStep(
      label: 'Select appointment window',
      value: 'Tue 10:30 or Wed 14:00',
      icon: Icons.calendar_month_outlined,
      locked: false,
    ),
    _BookingStep(
      label: 'Clinical intake',
      value: 'Structured intake with clinical access lineage',
      icon: Icons.assignment_turned_in_outlined,
      locked: false,
    ),
  ];

  static const List<_RoomMessage> _roomMessages = [
    _RoomMessage(
      author: 'System',
      body: 'Private consultation room with consent and access lineage.',
    ),
    _RoomMessage(
      author: 'Practitioner',
      body: 'Identity, consent, and credential checks are recorded.',
      isPractitioner: true,
    ),
    _RoomMessage(
      author: 'Patient',
      body: 'Care context is captured without diagnostic self-service claims.',
    ),
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAF7),
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, constraints) {
            final wide = constraints.maxWidth >= 980;
            final horizontalPadding = wide ? 32.0 : 18.0;

            return ListView(
              padding: EdgeInsets.fromLTRB(
                horizontalPadding,
                20,
                horizontalPadding,
                32,
              ),
              children: [
                const _HealthcareHeader(),
                const SizedBox(height: 16),
                const _ReviewGateBanner(),
                const SizedBox(height: 18),
                const _HealthcareSearchSection(categories: _categories),
                const SizedBox(height: 18),
                if (wide)
                  const Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(
                        flex: 7,
                        child: Column(
                          children: [
                            _PractitionerProfileSection(
                              practitioners: _practitioners,
                            ),
                            SizedBox(height: 18),
                            _BookingSection(steps: _bookingSteps),
                          ],
                        ),
                      ),
                      SizedBox(width: 18),
                      Expanded(
                        flex: 5,
                        child: Column(
                          children: [
                            _ConsultationRoomSection(messages: _roomMessages),
                            SizedBox(height: 18),
                            _PrescriptionLifecycleSection(),
                          ],
                        ),
                      ),
                    ],
                  )
                else ...[
                  const _PractitionerProfileSection(
                    practitioners: _practitioners,
                  ),
                  const SizedBox(height: 18),
                  const _BookingSection(steps: _bookingSteps),
                  const SizedBox(height: 18),
                  const _ConsultationRoomSection(messages: _roomMessages),
                  const SizedBox(height: 18),
                  const _PrescriptionLifecycleSection(),
                ],
                const SizedBox(height: 18),
                const _TestsLabsSection(labs: _labs),
                const SizedBox(height: 18),
                const _HospitalsPharmaciesSection(directory: _directory),
                const SizedBox(height: 18),
                const _StateGallery(),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _HealthcareHeader extends StatelessWidget {
  const _HealthcareHeader();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Row(
      children: [
        Container(
          width: 48,
          height: 48,
          decoration: BoxDecoration(
            color: const Color(0xFF134E4A),
            borderRadius: BorderRadius.circular(8),
          ),
          child: const Icon(
            Icons.health_and_safety_outlined,
            color: Colors.white,
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Wave 5 Healthcare',
                style: theme.textTheme.headlineSmall?.copyWith(
                  color: const Color(0xFF10201D),
                  fontWeight: FontWeight.w900,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                'Contract-backed care discovery, booking, directories, and review queues',
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: const Color(0xFF5F6F69),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(width: 12),
        const LifeNestStatusBadge(
          label: 'Live contracts',
          icon: Icons.verified_outlined,
          color: Color(0xFF0F766E),
        ),
      ],
    );
  }
}

class _ReviewGateBanner extends StatelessWidget {
  const _ReviewGateBanner();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      backgroundColor: const Color(0xFFFFF7ED),
      borderColor: const Color(0xFFFED7AA),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(
            Icons.gpp_maybe_outlined,
            color: Color(0xFFB45309),
            size: 26,
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Clinical lifecycle contracts active',
                  style: theme.textTheme.titleMedium?.copyWith(
                    color: const Color(0xFF7C2D12),
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  'Prescriptions, lab orders, crisis handoff, guardian access, '
                  'and media review use shared lifecycle statuses across API, '
                  'admin, and mobile surfaces.',
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: const Color(0xFF7C2D12),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _HealthcareSearchSection extends StatelessWidget {
  const _HealthcareSearchSection({required this.categories});

  final List<_CareCategory> categories;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _SectionHeading(
            icon: Icons.search_rounded,
            title: 'Healthcare Search',
            subtitle:
                'Find reviewed practitioners, facilities, labs, and pharmacies.',
            action: LifeNestStatusBadge(
              label: 'Route-bound',
              icon: Icons.route_outlined,
              color: const Color(0xFF0F766E),
            ),
          ),
          const SizedBox(height: 16),
          Container(
            constraints: const BoxConstraints(minHeight: 52),
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
            decoration: BoxDecoration(
              color: const Color(0xFFF8FAF7),
              border: Border.all(color: const Color(0xFFE0E7E3)),
              borderRadius: BorderRadius.circular(8),
            ),
            child: Row(
              children: [
                const Icon(Icons.search, color: Color(0xFF5F6F69)),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    'Search practitioners, hospitals, tests, pharmacies',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: theme.textTheme.bodyLarge?.copyWith(
                      color: const Color(0xFF71817B),
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                const Icon(Icons.tune_rounded, color: Color(0xFF134E4A)),
              ],
            ),
          ),
          const SizedBox(height: 14),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final category in categories)
                _CareCategoryChip(
                  category: category,
                  selected: category == categories.first,
                ),
            ],
          ),
          const SizedBox(height: 16),
          LayoutBuilder(
            builder: (context, constraints) {
              final columns = constraints.maxWidth >= 760 ? 4 : 2;

              return GridView.builder(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: columns,
                  crossAxisSpacing: 10,
                  mainAxisSpacing: 10,
                  childAspectRatio: columns == 4 ? 1.75 : 1.45,
                ),
                itemCount: _SearchMetric.values.length,
                itemBuilder: (context, index) {
                  final metric = _SearchMetric.values[index];
                  return _MetricTile(metric: metric);
                },
              );
            },
          ),
        ],
      ),
    );
  }
}

class _PractitionerProfileSection extends StatelessWidget {
  const _PractitionerProfileSection({required this.practitioners});

  final List<_PractitionerPreview> practitioners;

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const _SectionHeading(
            icon: Icons.badge_outlined,
            title: 'Practitioner Profiles',
            subtitle:
                'Verified identity, license badges, and neutral availability.',
          ),
          const SizedBox(height: 14),
          for (final practitioner in practitioners) ...[
            _PractitionerCard(practitioner: practitioner),
            if (practitioner != practitioners.last) const SizedBox(height: 12),
          ],
        ],
      ),
    );
  }
}

class _PractitionerCard extends StatelessWidget {
  const _PractitionerCard({required this.practitioner});

  final _PractitionerPreview practitioner;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: const Color(0xFFF8FAF7),
        border: Border.all(color: const Color(0xFFE0E7E3)),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _IconTile(color: practitioner.color, icon: practitioner.icon),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            practitioner.name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: theme.textTheme.titleMedium?.copyWith(
                              color: const Color(0xFF10201D),
                              fontWeight: FontWeight.w900,
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        LifeNestVerifiedBadge(
                          label: practitioner.verifiedLabel,
                        ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text(
                      '${practitioner.role} - ${practitioner.location}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: const Color(0xFF5F6F69),
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Text(
            practitioner.specialty,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: const Color(0xFF31463F),
            ),
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              _MiniChip(
                label: practitioner.availability,
                icon: Icons.schedule_rounded,
              ),
              _MiniChip(
                label: '${practitioner.rating} rating',
                icon: Icons.star_border_rounded,
              ),
              for (final tag in practitioner.tags) _MiniChip(label: tag),
            ],
          ),
        ],
      ),
    );
  }
}

class _BookingSection extends StatelessWidget {
  const _BookingSection({required this.steps});

  final List<_BookingStep> steps;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const _SectionHeading(
            icon: Icons.calendar_month_outlined,
            title: 'Consultation Booking',
            subtitle: 'Appointment request, protected payment, and intake routing.',
          ),
          const SizedBox(height: 14),
          for (final step in steps) ...[
            _BookingStepRow(step: step),
            if (step != steps.last) const SizedBox(height: 10),
          ],
          const SizedBox(height: 16),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: const Color(0xFFEFF6FF),
              borderRadius: BorderRadius.circular(8),
              border: Border.all(color: const Color(0xFFBFDBFE)),
            ),
            child: Text(
              'Booking confirmation connects consultation records, protected '
              'payment metadata, and provider assignment.',
              style: theme.textTheme.bodyMedium?.copyWith(
                color: const Color(0xFF1E3A8A),
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
          const SizedBox(height: 14),
          const LifeNestButton(
            label: 'Request consultation',
            icon: Icons.calendar_month_outlined,
            onPressed: null,
            tone: LifeNestButtonTone.quiet,
          ),
        ],
      ),
    );
  }
}

class _BookingStepRow extends StatelessWidget {
  const _BookingStepRow({required this.step});

  final _BookingStep step;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final color = step.locked
        ? const Color(0xFF71717A)
        : const Color(0xFF0F766E);

    return Row(
      children: [
        Container(
          width: 38,
          height: 38,
          decoration: BoxDecoration(
            color: color.withValues(alpha: 0.12),
            borderRadius: BorderRadius.circular(8),
          ),
          child: Icon(step.icon, color: color, size: 20),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                step.label,
                style: theme.textTheme.titleSmall?.copyWith(
                  color: const Color(0xFF10201D),
                  fontWeight: FontWeight.w900,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                step.value,
                style: theme.textTheme.bodySmall?.copyWith(
                  color: const Color(0xFF5F6F69),
                ),
              ),
            ],
          ),
        ),
        if (step.locked)
          const LifeNestStatusBadge(
            label: 'Reviewed',
            icon: Icons.verified_outlined,
            color: Color(0xFF0F766E),
          ),
      ],
    );
  }
}

class _ConsultationRoomSection extends StatelessWidget {
  const _ConsultationRoomSection({required this.messages});

  final List<_RoomMessage> messages;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const _SectionHeading(
            icon: Icons.video_call_outlined,
            title: 'Consultation Room',
            subtitle:
                'Private room frame with consent, moderation, and access lineage.',
          ),
          const SizedBox(height: 14),
          AspectRatio(
            aspectRatio: 16 / 9,
            child: DecoratedBox(
              decoration: BoxDecoration(
                color: const Color(0xFF0F172A),
                borderRadius: BorderRadius.circular(8),
              ),
              child: Stack(
                children: [
                  const Center(
                    child: Icon(
                      Icons.videocam_off_outlined,
                      color: Colors.white70,
                      size: 42,
                    ),
                  ),
                  Positioned(
                    left: 12,
                    top: 12,
                    child: _LightBadge(
                      label: 'Room offline',
                      icon: Icons.wifi_off_rounded,
                    ),
                  ),
                  Positioned(
                    right: 12,
                    bottom: 12,
                    child: _LightBadge(
                      label: 'Consent checklist',
                      icon: Icons.fact_check_outlined,
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 14),
          Text(
            'Clinical notes, prescription actions, and urgent escalation route '
            'through shared review contracts.',
            style: theme.textTheme.bodyMedium?.copyWith(
              color: const Color(0xFF5F6F69),
            ),
          ),
          const SizedBox(height: 12),
          for (final message in messages) ...[
            _RoomMessageBubble(message: message),
            if (message != messages.last) const SizedBox(height: 8),
          ],
        ],
      ),
    );
  }
}

class _RoomMessageBubble extends StatelessWidget {
  const _RoomMessageBubble({required this.message});

  final _RoomMessage message;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final background = message.isPractitioner
        ? const Color(0xFFEAF7F2)
        : const Color(0xFFF1F5F2);
    final foreground = message.isPractitioner
        ? const Color(0xFF134E4A)
        : const Color(0xFF31463F);

    return Align(
      alignment: message.isPractitioner
          ? Alignment.centerRight
          : Alignment.centerLeft,
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 360),
        child: DecoratedBox(
          decoration: BoxDecoration(
            color: background,
            borderRadius: BorderRadius.circular(8),
          ),
          child: Padding(
            padding: const EdgeInsets.all(10),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  message.author,
                  style: theme.textTheme.labelSmall?.copyWith(
                    color: foreground,
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  message.body,
                  style: theme.textTheme.bodySmall?.copyWith(color: foreground),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _PrescriptionLifecycleSection extends StatelessWidget {
  const _PrescriptionLifecycleSection();

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      backgroundColor: const Color(0xFFFFF7ED),
      borderColor: const Color(0xFFFED7AA),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: const [
          _SectionHeading(
            icon: Icons.receipt_long_outlined,
            title: 'Prescription Lifecycle',
            subtitle:
                'Draft, clinician review, issue, pharmacy handoff, and dispense states.',
          ),
          SizedBox(height: 14),
          LifeNestStatePanel.empty(
            icon: Icons.local_pharmacy_outlined,
            title: 'Clinician review required',
            body:
                'Medication guidance is surfaced only as signed clinician output. '
                'Pharmacy handoff and cancellation keep reviewer lineage.',
          ),
        ],
      ),
    );
  }
}

class _TestsLabsSection extends StatelessWidget {
  const _TestsLabsSection({required this.labs});

  final List<_LabPreview> labs;

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const _SectionHeading(
            icon: Icons.science_outlined,
            title: 'Tests and Labs',
            subtitle:
                'Diagnostic requests, sample collection, result ingestion, and release.',
          ),
          const SizedBox(height: 14),
          LayoutBuilder(
            builder: (context, constraints) {
              final columns = constraints.maxWidth >= 780 ? 3 : 1;

              return _ResponsiveCardWrap(
                columns: columns,
                children: [for (final lab in labs) _LabPreviewCard(lab: lab)],
              );
            },
          ),
        ],
      ),
    );
  }
}

class _LabPreviewCard extends StatelessWidget {
  const _LabPreviewCard({required this.lab});

  final _LabPreview lab;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: lab.color.withValues(alpha: 0.08),
        border: Border.all(color: lab.color.withValues(alpha: 0.22)),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _IconTile(color: lab.color, icon: lab.icon, small: true),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  lab.title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.titleSmall?.copyWith(
                    color: const Color(0xFF10201D),
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  lab.subtitle,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: const Color(0xFF5F6F69),
                  ),
                ),
                const SizedBox(height: 12),
                LifeNestStatusBadge(
                  label: lab.status,
                  icon: Icons.circle_outlined,
                  color: lab.color,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _HospitalsPharmaciesSection extends StatelessWidget {
  const _HospitalsPharmaciesSection({required this.directory});

  final List<_DirectoryPreview> directory;

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const _SectionHeading(
            icon: Icons.apartment_outlined,
            title: 'Hospitals and Pharmacies',
            subtitle:
                'Verified facility and pharmacy readiness with compliance status.',
          ),
          const SizedBox(height: 14),
          LayoutBuilder(
            builder: (context, constraints) {
              final columns = constraints.maxWidth >= 900
                  ? 3
                  : constraints.maxWidth >= 620
                  ? 2
                  : 1;

              return _ResponsiveCardWrap(
                columns: columns,
                children: [
                  for (final item in directory) _DirectoryCard(item: item),
                ],
              );
            },
          ),
        ],
      ),
    );
  }
}

class _DirectoryCard extends StatelessWidget {
  const _DirectoryCard({required this.item});

  final _DirectoryPreview item;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        border: Border.all(color: const Color(0xFFE0E7E3)),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              _IconTile(color: item.color, icon: item.icon, small: true),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      item.title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.titleSmall?.copyWith(
                        color: const Color(0xFF10201D),
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                    Text(
                      '${item.category} - ${item.location}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: const Color(0xFF5F6F69),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Text(
            item.meta,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: theme.textTheme.bodySmall?.copyWith(
              color: const Color(0xFF31463F),
            ),
          ),
          const SizedBox(height: 12),
          LifeNestStatusBadge(
            label: item.status,
            icon: Icons.verified_user_outlined,
            color: item.color,
          ),
        ],
      ),
    );
  }
}

class _StateGallery extends StatelessWidget {
  const _StateGallery();

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: const [
          _SectionHeading(
            icon: Icons.layers_outlined,
            title: 'Operational States',
            subtitle:
                'Loading, empty, error, offline, review, and regulatory states.',
          ),
          SizedBox(height: 14),
          _LoadingStateCard(),
          SizedBox(height: 12),
          _StatePanelGrid(),
          SizedBox(height: 12),
          _RegulatoryStateGrid(),
        ],
      ),
    );
  }
}

class _LoadingStateCard extends StatelessWidget {
  const _LoadingStateCard();

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      padding: const EdgeInsets.all(14),
      backgroundColor: const Color(0xFFF8FAF7),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: const [
          Row(
            children: [
              LifeNestSkeletonBox(width: 44, height: 44),
              SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    LifeNestSkeletonBox(width: 180, height: 14),
                    SizedBox(height: 8),
                    LifeNestSkeletonBox(height: 12),
                  ],
                ),
              ),
            ],
          ),
          SizedBox(height: 12),
          LifeNestSkeletonBox(height: 64),
        ],
      ),
    );
  }
}

class _StatePanelGrid extends StatelessWidget {
  const _StatePanelGrid();

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final columns = constraints.maxWidth >= 900
            ? 4
            : constraints.maxWidth >= 620
            ? 2
            : 1;

        return _ResponsiveCardWrap(
          columns: columns,
          children: const [
            LifeNestStatePanel.empty(
              title: 'No providers found',
              body: 'Try a different care category or location.',
            ),
            LifeNestStatePanel.error(
              title: 'Directory unavailable',
              body: 'Facility details could not load from the API.',
            ),
            LifeNestStatePanel.offline(
              title: 'Offline snapshot',
              body:
                  'Saved directory cards remain visible without live actions.',
            ),
            LifeNestStatePanel.empty(
              title: 'Minor-care guardian access',
              body: 'Guardian status uses pending, active, revoked, expired, and denied.',
            ),
          ],
        );
      },
    );
  }
}

class _RegulatoryStateGrid extends StatelessWidget {
  const _RegulatoryStateGrid();

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final columns = constraints.maxWidth >= 760 ? 3 : 1;

        return _ResponsiveCardWrap(
          columns: columns,
          children: const [
            _RegulatoryCard(
              icon: Icons.emergency_outlined,
              title: 'Urgent safety copy',
              body: 'Escalation wording follows crisis handoff status and local policy.',
            ),
            _RegulatoryCard(
              icon: Icons.psychology_alt_outlined,
              title: 'Crisis copy',
              body: 'Crisis handoff uses detected, assigned, acknowledged, and resolved.',
            ),
            _RegulatoryCard(
              icon: Icons.medication_liquid_outlined,
              title: 'Medication copy',
              body: 'Prescription details are shown only from clinician-signed records.',
            ),
          ],
        );
      },
    );
  }
}

class _RegulatoryCard extends StatelessWidget {
  const _RegulatoryCard({
    required this.icon,
    required this.title,
    required this.body,
  });

  final IconData icon;
  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: const Color(0xFFFFF7ED),
        border: Border.all(color: const Color(0xFFFED7AA)),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, color: const Color(0xFFB45309), size: 24),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.titleSmall?.copyWith(
                    color: const Color(0xFF7C2D12),
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  body,
                  maxLines: 3,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: const Color(0xFF7C2D12),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _SectionHeading extends StatelessWidget {
  const _SectionHeading({
    required this.icon,
    required this.title,
    required this.subtitle,
    this.action,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, color: const Color(0xFF0F766E), size: 24),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: theme.textTheme.titleLarge?.copyWith(
                  color: const Color(0xFF10201D),
                  fontWeight: FontWeight.w900,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                subtitle,
                style: theme.textTheme.bodySmall?.copyWith(
                  color: const Color(0xFF5F6F69),
                ),
              ),
            ],
          ),
        ),
        if (action != null) ...[const SizedBox(width: 10), action!],
      ],
    );
  }
}

class _CareCategoryChip extends StatelessWidget {
  const _CareCategoryChip({required this.category, required this.selected});

  final _CareCategory category;
  final bool selected;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Container(
      constraints: const BoxConstraints(minHeight: 40),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
      decoration: BoxDecoration(
        color: selected ? category.tone : category.tone.withValues(alpha: 0.1),
        border: Border.all(
          color: selected
              ? category.tone
              : category.tone.withValues(alpha: 0.24),
        ),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            category.icon,
            size: 18,
            color: selected ? Colors.white : category.tone,
          ),
          const SizedBox(width: 8),
          Text(
            category.label,
            style: theme.textTheme.labelLarge?.copyWith(
              color: selected ? Colors.white : const Color(0xFF31463F),
              fontWeight: FontWeight.w800,
            ),
          ),
        ],
      ),
    );
  }
}

class _MetricTile extends StatelessWidget {
  const _MetricTile({required this.metric});

  final _SearchMetric metric;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: metric.color.withValues(alpha: 0.08),
        border: Border.all(color: metric.color.withValues(alpha: 0.2)),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Icon(metric.icon, color: metric.color, size: 22),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                metric.value,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: theme.textTheme.titleLarge?.copyWith(
                  color: const Color(0xFF10201D),
                  fontFamily: 'monospace',
                  fontWeight: FontWeight.w900,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                metric.label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: theme.textTheme.labelSmall?.copyWith(
                  color: const Color(0xFF5F6F69),
                  fontWeight: FontWeight.w800,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _IconTile extends StatelessWidget {
  const _IconTile({
    required this.color,
    required this.icon,
    this.small = false,
  });

  final Color color;
  final IconData icon;
  final bool small;

  @override
  Widget build(BuildContext context) {
    final size = small ? 40.0 : 48.0;

    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: color,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Icon(icon, color: Colors.white, size: small ? 20 : 24),
    );
  }
}

class _MiniChip extends StatelessWidget {
  const _MiniChip({required this.label, this.icon});

  final String label;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return ConstrainedBox(
      constraints: const BoxConstraints(maxWidth: 260),
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: Colors.white,
          border: Border.all(color: const Color(0xFFE0E7E3)),
          borderRadius: BorderRadius.circular(8),
        ),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (icon != null) ...[
                Icon(icon, size: 14, color: const Color(0xFF0F766E)),
                const SizedBox(width: 5),
              ],
              Flexible(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.labelSmall?.copyWith(
                    color: const Color(0xFF4B5F58),
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ResponsiveCardWrap extends StatelessWidget {
  const _ResponsiveCardWrap({required this.columns, required this.children});

  final int columns;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final safeColumns = columns <= 0 ? 1 : columns;
        const spacing = 12.0;
        final availableWidth =
            constraints.maxWidth - (spacing * (safeColumns - 1));
        final childWidth = safeColumns == 1
            ? constraints.maxWidth
            : availableWidth / safeColumns;
        final width = childWidth.isFinite && childWidth > 0
            ? childWidth
            : constraints.maxWidth;

        return Wrap(
          spacing: spacing,
          runSpacing: spacing,
          children: [
            for (final child in children) SizedBox(width: width, child: child),
          ],
        );
      },
    );
  }
}

class _LightBadge extends StatelessWidget {
  const _LightBadge({required this.label, required this.icon});

  final String label;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return DecoratedBox(
      decoration: BoxDecoration(
        color: const Color(0x33FFFFFF),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 6),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 14, color: Colors.white),
            const SizedBox(width: 6),
            Text(
              label,
              style: theme.textTheme.labelSmall?.copyWith(
                color: Colors.white,
                fontWeight: FontWeight.w900,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class GuardianAccessContractShell extends StatelessWidget {
  const GuardianAccessContractShell({super.key});

  static const _statuses = [
    ('Pending', 'Consent request received', Icons.hourglass_empty_rounded),
    ('Active', 'Guardian access is available', Icons.verified_user_outlined),
    ('Revoked', 'Access removed by policy or guardian', Icons.block_outlined),
    ('Expired', 'Consent window ended', Icons.event_busy_outlined),
    ('Denied', 'Consent request declined', Icons.gpp_bad_outlined),
  ];

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAF7),
      appBar: AppBar(
        title: const Text('Guardian access'),
        backgroundColor: const Color(0xFFF8FAF7),
        foregroundColor: const Color(0xFF163229),
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(18, 18, 18, 32),
          children: [
            LifeNestSurfaceCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Parent and guardian consent',
                    style: theme.textTheme.headlineSmall?.copyWith(
                      color: const Color(0xFF10201D),
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'Minor access is governed by the shared guardian lifecycle contract. '
                    'Every transition keeps consent policy version, expiry, and review lineage.',
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: const Color(0xFF5F6F69),
                      height: 1.35,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),
            for (final status in _statuses) ...[
              _GuardianStatusCard(
                label: status.$1,
                body: status.$2,
                icon: status.$3,
              ),
              const SizedBox(height: 10),
            ],
          ],
        ),
      ),
    );
  }
}

class _GuardianStatusCard extends StatelessWidget {
  const _GuardianStatusCard({
    required this.label,
    required this.body,
    required this.icon,
  });

  final String label;
  final String body;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      padding: const EdgeInsets.all(14),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _IconTile(color: const Color(0xFF2563EB), icon: icon, small: true),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: theme.textTheme.titleSmall?.copyWith(
                    color: const Color(0xFF10201D),
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  body,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: const Color(0xFF5F6F69),
                    height: 1.35,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _CareCategory {
  const _CareCategory({
    required this.label,
    required this.icon,
    required this.tone,
  });

  final String label;
  final IconData icon;
  final Color tone;
}

class _PractitionerPreview {
  const _PractitionerPreview({
    required this.name,
    required this.role,
    required this.specialty,
    required this.location,
    required this.availability,
    required this.rating,
    required this.verifiedLabel,
    required this.color,
    required this.icon,
    required this.tags,
  });

  final String name;
  final String role;
  final String specialty;
  final String location;
  final String availability;
  final String rating;
  final String verifiedLabel;
  final Color color;
  final IconData icon;
  final List<String> tags;
}

class _DirectoryPreview {
  const _DirectoryPreview({
    required this.title,
    required this.category,
    required this.location,
    required this.meta,
    required this.status,
    required this.color,
    required this.icon,
  });

  final String title;
  final String category;
  final String location;
  final String meta;
  final String status;
  final Color color;
  final IconData icon;
}

class _LabPreview {
  const _LabPreview({
    required this.title,
    required this.subtitle,
    required this.status,
    required this.icon,
    required this.color,
  });

  final String title;
  final String subtitle;
  final String status;
  final IconData icon;
  final Color color;
}

class _BookingStep {
  const _BookingStep({
    required this.label,
    required this.value,
    required this.icon,
    required this.locked,
  });

  final String label;
  final String value;
  final IconData icon;
  final bool locked;
}

class _RoomMessage {
  const _RoomMessage({
    required this.author,
    required this.body,
    this.isPractitioner = false,
  });

  final String author;
  final String body;
  final bool isPractitioner;
}

enum _SearchMetric {
  verifiedPractitioners(
    label: 'verified',
    value: '2',
    icon: Icons.verified_user_outlined,
    color: Color(0xFF0F766E),
  ),
  previewFacilities(
    label: 'facilities',
    value: '3',
    icon: Icons.apartment_outlined,
    color: Color(0xFF2563EB),
  ),
  lockedFlows(
    label: 'locked flows',
    value: '6',
    icon: Icons.lock_outline_rounded,
    color: Color(0xFFB45309),
  ),
  offlineStates(
    label: 'states',
    value: '5',
    icon: Icons.layers_outlined,
    color: Color(0xFF71717A),
  );

  const _SearchMetric({
    required this.label,
    required this.value,
    required this.icon,
    required this.color,
  });

  final String label;
  final String value;
  final IconData icon;
  final Color color;
}
