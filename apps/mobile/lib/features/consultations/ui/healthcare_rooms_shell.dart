import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/widgets/lifenest_primitives.dart';

enum HealthcareRoomKind { consultation, support, live, waiting }

enum HealthcareRoomLifecycle {
  scheduled,
  waiting,
  active,
  degraded,
  reconnecting,
  ended,
  failed,
}

extension HealthcareRoomKindUi on HealthcareRoomKind {
  String get label => switch (this) {
    HealthcareRoomKind.consultation => 'Consultation',
    HealthcareRoomKind.support => 'Support',
    HealthcareRoomKind.live => 'Live',
    HealthcareRoomKind.waiting => 'Waiting',
  };

  IconData get icon => switch (this) {
    HealthcareRoomKind.consultation => Icons.video_call_outlined,
    HealthcareRoomKind.support => Icons.volunteer_activism_outlined,
    HealthcareRoomKind.live => Icons.co_present_outlined,
    HealthcareRoomKind.waiting => Icons.event_seat_outlined,
  };

  Color get color => switch (this) {
    HealthcareRoomKind.consultation => const Color(0xFF18181B),
    HealthcareRoomKind.support => const Color(0xFF2563EB),
    HealthcareRoomKind.live => const Color(0xFF18181B),
    HealthcareRoomKind.waiting => const Color(0xFF18181B),
  };
}

extension HealthcareRoomLifecycleUi on HealthcareRoomLifecycle {
  String get label => switch (this) {
    HealthcareRoomLifecycle.scheduled => 'Scheduled',
    HealthcareRoomLifecycle.waiting => 'Waiting',
    HealthcareRoomLifecycle.active => 'Active',
    HealthcareRoomLifecycle.degraded => 'Connection issue',
    HealthcareRoomLifecycle.reconnecting => 'Reconnecting',
    HealthcareRoomLifecycle.ended => 'Ended',
    HealthcareRoomLifecycle.failed => 'Needs follow-up',
  };

  IconData get icon => switch (this) {
    HealthcareRoomLifecycle.scheduled => Icons.schedule_rounded,
    HealthcareRoomLifecycle.waiting => Icons.event_seat_outlined,
    HealthcareRoomLifecycle.active => Icons.check_circle_outline_rounded,
    HealthcareRoomLifecycle.degraded => Icons.wifi_off_rounded,
    HealthcareRoomLifecycle.reconnecting => Icons.sync_rounded,
    HealthcareRoomLifecycle.ended => Icons.fact_check_outlined,
    HealthcareRoomLifecycle.failed => Icons.support_agent_outlined,
  };

  Color get color => switch (this) {
    HealthcareRoomLifecycle.scheduled => const Color(0xFF2563EB),
    HealthcareRoomLifecycle.waiting => const Color(0xFF18181B),
    HealthcareRoomLifecycle.active => const Color(0xFF18181B),
    HealthcareRoomLifecycle.degraded => const Color(0xFF18181B),
    HealthcareRoomLifecycle.reconnecting => const Color(0xFF18181B),
    HealthcareRoomLifecycle.ended => const Color(0xFF71717A),
    HealthcareRoomLifecycle.failed => const Color(0xFF7C2D12),
  };
}

@immutable
class HealthcareProviderSummary {
  const HealthcareProviderSummary({
    required this.name,
    required this.role,
    required this.credentialLabel,
    this.credentialsConfirmed = true,
  });

  final String name;
  final String role;
  final String credentialLabel;
  final bool credentialsConfirmed;
}

@immutable
class HealthcareRoomSummary {
  const HealthcareRoomSummary({
    required this.title,
    required this.kind,
    required this.lifecycle,
    required this.provider,
    required this.scheduleLabel,
    required this.contextLabel,
    required this.entryLabel,
    this.entryEnabled = true,
    this.featureFlagEnabled = true,
    this.safeHighlights = const [],
  });

  final String title;
  final HealthcareRoomKind kind;
  final HealthcareRoomLifecycle lifecycle;
  final HealthcareProviderSummary provider;
  final String scheduleLabel;
  final String contextLabel;
  final String entryLabel;
  final bool entryEnabled;
  final bool featureFlagEnabled;
  final List<String> safeHighlights;
}

class HealthcareRoomsShell extends StatelessWidget {
  const HealthcareRoomsShell({
    super.key,
    this.rooms = sampleRooms,
    this.showSupportRoom = true,
    this.showStateGallery = true,
    this.showConsentGate = true,
  });

  final List<HealthcareRoomSummary> rooms;
  final bool showSupportRoom;
  final bool showStateGallery;
  final bool showConsentGate;

  static const HealthcareProviderSummary sampleProvider =
      HealthcareProviderSummary(
        name: 'Dr. Amara Okonkwo',
        role: 'General practitioner',
        credentialLabel: 'Credential confirmed',
      );

  static const List<HealthcareRoomSummary> sampleRooms = [
    HealthcareRoomSummary(
      title: 'Cardiology follow-up',
      kind: HealthcareRoomKind.consultation,
      lifecycle: HealthcareRoomLifecycle.active,
      provider: sampleProvider,
      scheduleLabel: 'Today at 14:30',
      contextLabel: 'Last session summary is available.',
      entryLabel: 'Enter room',
      safeHighlights: ['Verified Provider', 'Patient notes only'],
    ),
    HealthcareRoomSummary(
      title: 'Pre-session holding space',
      kind: HealthcareRoomKind.waiting,
      lifecycle: HealthcareRoomLifecycle.waiting,
      provider: sampleProvider,
      scheduleLabel: 'Starts soon',
      contextLabel: 'Your appointment is still confirmed.',
      entryLabel: 'Open waiting room',
      safeHighlights: ['Calm waiting', 'Care context'],
    ),
    HealthcareRoomSummary(
      title: 'Care navigation circle',
      kind: HealthcareRoomKind.support,
      lifecycle: HealthcareRoomLifecycle.scheduled,
      provider: HealthcareProviderSummary(
        name: 'LifeNest care moderator',
        role: 'Moderated wellness support',
        credentialLabel: 'Moderator present',
      ),
      scheduleLabel: 'Tomorrow',
      contextLabel: 'Discussion opens when moderation coverage is ready.',
      entryLabel: 'View support room',
      safeHighlights: ['Moderated', 'Neutral review states'],
    ),
    HealthcareRoomSummary(
      title: 'Provider-led education room',
      kind: HealthcareRoomKind.live,
      lifecycle: HealthcareRoomLifecycle.scheduled,
      provider: HealthcareProviderSummary(
        name: 'Care education team',
        role: 'Provider-led education',
        credentialLabel: 'Review-gated',
      ),
      scheduleLabel: 'Feature gated',
      contextLabel:
          'Live care rooms appear only when the backend enables them.',
      entryLabel: 'Review required',
      entryEnabled: false,
      featureFlagEnabled: false,
      safeHighlights: ['Backend flag required', 'Care-only'],
    ),
    HealthcareRoomSummary(
      title: 'Previous consultation',
      kind: HealthcareRoomKind.consultation,
      lifecycle: HealthcareRoomLifecycle.ended,
      provider: sampleProvider,
      scheduleLabel: 'Yesterday',
      contextLabel: 'Your notes and history are saved.',
      entryLabel: 'View summary',
      safeHighlights: ['Summary saved', 'No rating prompt'],
    ),
  ];

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        HealthcareRoomLobby(rooms: rooms),
        const SizedBox(height: 14),
        const HealthcareWaitingRoom(),
        if (showConsentGate) ...[
          const SizedBox(height: 14),
          const HealthcareConsentGate(),
        ],
        const SizedBox(height: 14),
        const HealthcareConsultationRoom(),
        if (showStateGallery) ...[
          const SizedBox(height: 14),
          const HealthcareRoomEntryLoadingState(),
          const SizedBox(height: 14),
          const HealthcareRoomStateGallery(),
        ],
        if (showSupportRoom) ...[
          const SizedBox(height: 14),
          const HealthcareSupportRoomShell(),
        ],
      ],
    );
  }
}

class HealthcareRoomsScaffold extends StatelessWidget {
  const HealthcareRoomsScaffold({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF6F4F0),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 18, 16, 28),
          children: const [HealthcareRoomsShell()],
        ),
      ),
    );
  }
}

class HealthcareRoomLobby extends StatelessWidget {
  const HealthcareRoomLobby({
    super.key,
    this.rooms = HealthcareRoomsShell.sampleRooms,
  });

  final List<HealthcareRoomSummary> rooms;

  @override
  Widget build(BuildContext context) {
    final active = rooms
        .where(
          (room) =>
              room.lifecycle == HealthcareRoomLifecycle.active ||
              room.lifecycle == HealthcareRoomLifecycle.waiting ||
              room.lifecycle == HealthcareRoomLifecycle.reconnecting,
        )
        .toList();
    final upcoming = rooms
        .where((room) => room.lifecycle == HealthcareRoomLifecycle.scheduled)
        .toList();
    final past = rooms
        .where(
          (room) =>
              room.lifecycle == HealthcareRoomLifecycle.ended ||
              room.lifecycle == HealthcareRoomLifecycle.failed,
        )
        .toList();

    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const LifeNestPageHeader(
            title: 'Room lobby',
            line:
                'Healthcare-safe entry for consultations, waiting spaces, and moderated support.',
          ),
          const SizedBox(height: 14),
          const _RoomTypeStrip(),
          const SizedBox(height: 16),
          _RoomListSection(title: 'Active', rooms: active),
          const SizedBox(height: 14),
          _RoomListSection(title: 'Upcoming', rooms: upcoming),
          const SizedBox(height: 14),
          _RoomListSection(title: 'Past', rooms: past),
        ],
      ),
    );
  }
}

class HealthcareWaitingRoom extends StatelessWidget {
  const HealthcareWaitingRoom({
    super.key,
    this.providerLate = true,
    this.connectionIssue = false,
  });

  final bool providerLate;
  final bool connectionIssue;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const _RoomSectionHeading(
            icon: Icons.event_seat_outlined,
            title: 'Waiting room',
            subtitle:
                'A calm pre-session surface that preserves the appointment context.',
          ),
          const SizedBox(height: 14),
          if (connectionIssue) ...[
            const _InlineNotice(
              icon: Icons.wifi_off_rounded,
              label: 'Connection issue. Trying to reconnect...',
              tone: Color(0xFF18181B),
            ),
            const SizedBox(height: 12),
          ],
          Text(
            'Waiting for your provider...',
            style: theme.textTheme.titleLarge?.copyWith(
              color: const Color(0xFF18181B),
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            'Your room is ready. Notes from your last session are available below.',
            style: theme.textTheme.bodyMedium?.copyWith(
              color: const Color(0xFF52525B),
              height: 1.35,
            ),
          ),
          if (providerLate) ...[
            const SizedBox(height: 10),
            const _InlineNotice(
              icon: Icons.schedule_rounded,
              label: 'Your provider may be running a few minutes late.',
              tone: Color(0xFF18181B),
            ),
          ],
          const SizedBox(height: 16),
          const _WaitingActionList(),
          const SizedBox(height: 14),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: const [
              LifeNestButton(
                label: 'Stay in room',
                icon: Icons.event_seat_outlined,
              ),
              LifeNestButton(
                label: 'Leave',
                icon: Icons.logout_rounded,
                tone: LifeNestButtonTone.quiet,
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class HealthcareConsentGate extends StatefulWidget {
  const HealthcareConsentGate({super.key, this.onAccepted});

  final VoidCallback? onAccepted;

  @override
  State<HealthcareConsentGate> createState() => _HealthcareConsentGateState();
}

class _HealthcareConsentGateState extends State<HealthcareConsentGate> {
  bool? _roomUseConsent;
  bool? _historyConsent;
  bool? _careTeamConsent;
  bool _researchOptIn = false;

  bool get _canContinue =>
      _roomUseConsent != null &&
      _historyConsent != null &&
      _careTeamConsent != null;

  bool get _hasRefusal =>
      _roomUseConsent == false ||
      _historyConsent == false ||
      _careTeamConsent == false;

  void _setChoice(_ConsentChoiceKey key, bool value) {
    setState(() {
      switch (key) {
        case _ConsentChoiceKey.roomUse:
          _roomUseConsent = value;
        case _ConsentChoiceKey.history:
          _historyConsent = value;
        case _ConsentChoiceKey.careTeam:
          _careTeamConsent = value;
      }
    });
  }

  bool? _valueFor(_ConsentChoiceKey key) {
    return switch (key) {
      _ConsentChoiceKey.roomUse => _roomUseConsent,
      _ConsentChoiceKey.history => _historyConsent,
      _ConsentChoiceKey.careTeam => _careTeamConsent,
    };
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      backgroundColor: const Color(0xFFFDFCFA),
      borderColor: const Color(0xFFFDE68A),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const _RoomSectionHeading(
            icon: Icons.privacy_tip_outlined,
            title: 'Consent gate',
            subtitle:
                'Entry stays blocked until required choices are explicitly answered.',
          ),
          const SizedBox(height: 14),
          for (final item in _ConsentChoiceData.requiredChoices) ...[
            _ConsentChoiceCard(
              item: item,
              value: _valueFor(item.key),
              onChanged: (value) => _setChoice(item.key, value),
            ),
            const SizedBox(height: 10),
          ],
          CheckboxListTile(
            key: const Key('rooms-consent-research'),
            value: _researchOptIn,
            onChanged: (value) {
              setState(() => _researchOptIn = value ?? false);
            },
            contentPadding: EdgeInsets.zero,
            controlAffinity: ListTileControlAffinity.leading,
            title: Text(
              'Allow research use of de-identified room feedback.',
              style: theme.textTheme.bodyMedium?.copyWith(
                color: const Color(0xFF18181B),
                fontWeight: FontWeight.w800,
              ),
            ),
            subtitle: Text(
              'Optional and skippable.',
              style: theme.textTheme.bodySmall?.copyWith(
                color: const Color(0xFF52525B),
              ),
            ),
          ),
          if (_hasRefusal) ...[
            const SizedBox(height: 6),
            const _InlineNotice(
              icon: Icons.info_outline_rounded,
              label: 'Your care is not affected by this choice.',
              tone: Color(0xFF18181B),
            ),
          ],
          const SizedBox(height: 14),
          LifeNestButton(
            key: const Key('rooms-consent-enter-button'),
            label: 'Continue to room',
            icon: Icons.login_rounded,
            onPressed: _canContinue ? widget.onAccepted ?? () {} : null,
          ),
        ],
      ),
    );
  }
}

class HealthcareConsultationRoom extends StatelessWidget {
  const HealthcareConsultationRoom({
    super.key,
    this.lifecycle = HealthcareRoomLifecycle.active,
    this.provider = HealthcareRoomsShell.sampleProvider,
  });

  final HealthcareRoomLifecycle lifecycle;
  final HealthcareProviderSummary provider;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final reconnecting =
        lifecycle == HealthcareRoomLifecycle.reconnecting ||
        lifecycle == HealthcareRoomLifecycle.degraded;

    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Expanded(
                child: _RoomSectionHeading(
                  icon: Icons.video_call_outlined,
                  title: 'Consultation Room',
                  subtitle:
                      'Patient-facing session surface with provider identity, chat, and patient notes.',
                ),
              ),
              const SizedBox(width: 12),
              LifeNestStatusBadge(
                label: lifecycle.label,
                icon: lifecycle.icon,
                color: lifecycle.color,
              ),
            ],
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              LifeNestVerifiedBadge(
                label: provider.credentialsConfirmed
                    ? 'Verified Provider'
                    : 'Credential check pending',
              ),
              const LifeNestStatusBadge(
                label: 'Private care room',
                icon: Icons.lock_outline_rounded,
                color: Color(0xFF18181B),
              ),
              const LifeNestStatusBadge(
                label: 'Patient-visible notes',
                icon: Icons.note_alt_outlined,
                color: Color(0xFF2563EB),
              ),
            ],
          ),
          if (reconnecting) ...[
            const SizedBox(height: 12),
            const HealthcareReconnectingState(compact: true),
          ],
          const SizedBox(height: 14),
          LayoutBuilder(
            builder: (context, constraints) {
              final wide = constraints.maxWidth >= 760;
              final stage = _VideoStage(provider: provider);
              final sidePanel = _ConsultationSidePanel(provider: provider);

              if (wide) {
                return Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(flex: 7, child: stage),
                    const SizedBox(width: 14),
                    Expanded(flex: 5, child: sidePanel),
                  ],
                );
              }

              return Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [stage, const SizedBox(height: 14), sidePanel],
              );
            },
          ),
          const SizedBox(height: 14),
          Text(
            'End session confirmation: Your notes and chat history will be saved automatically.',
            style: theme.textTheme.bodySmall?.copyWith(
              color: const Color(0xFF52525B),
              fontWeight: FontWeight.w700,
            ),
          ),
        ],
      ),
    );
  }
}

class HealthcareRoomEntryLoadingState extends StatelessWidget {
  const HealthcareRoomEntryLoadingState({super.key, this.slow = false});

  final bool slow;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const _RoomSectionHeading(
            icon: Icons.login_rounded,
            title: 'Room entry',
            subtitle: 'Connecting with reserved progress space and calm copy.',
          ),
          const SizedBox(height: 14),
          const LinearProgressIndicator(value: 0.62),
          const SizedBox(height: 12),
          Text(
            'Connecting to your room...',
            style: theme.textTheme.titleMedium?.copyWith(
              color: const Color(0xFF18181B),
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            'Your history and notes are loading with the room.',
            style: theme.textTheme.bodyMedium?.copyWith(
              color: const Color(0xFF52525B),
              height: 1.35,
            ),
          ),
          if (slow) ...[
            const SizedBox(height: 10),
            const _InlineNotice(
              icon: Icons.info_outline_rounded,
              label: 'This is taking a bit longer than usual.',
              tone: Color(0xFF18181B),
            ),
          ],
        ],
      ),
    );
  }
}

class HealthcareRoomStateGallery extends StatelessWidget {
  const HealthcareRoomStateGallery({super.key});

  @override
  Widget build(BuildContext context) {
    return _ResponsiveRoomsGrid(
      minTileWidth: 300,
      children: const [
        HealthcareProviderUnavailableState(),
        HealthcareReconnectingState(),
        HealthcareFailedSessionState(),
        HealthcareSessionSummaryShell(),
      ],
    );
  }
}

class HealthcareProviderUnavailableState extends StatelessWidget {
  const HealthcareProviderUnavailableState({super.key});

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      backgroundColor: const Color(0xFFFFF7ED),
      borderColor: const Color(0xFFFED7AA),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: const [
          _RoomSectionHeading(
            icon: Icons.gpp_maybe_outlined,
            title: "This room isn't available right now.",
            subtitle:
                "We couldn't confirm this provider's credentials for this session. Please check back later or contact your care team.",
          ),
          SizedBox(height: 14),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              LifeNestButton(
                label: 'Return to rooms',
                icon: Icons.meeting_room_outlined,
                tone: LifeNestButtonTone.quiet,
              ),
              LifeNestButton(
                label: 'Contact support',
                icon: Icons.support_agent_outlined,
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class HealthcareReconnectingState extends StatelessWidget {
  const HealthcareReconnectingState({super.key, this.compact = false});

  final bool compact;

  @override
  Widget build(BuildContext context) {
    final content = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const _RoomSectionHeading(
          icon: Icons.sync_rounded,
          title: 'Your connection dropped. Trying to reconnect...',
          subtitle:
              'Your room context is preserved. Notes and chat history remain attached to this session.',
        ),
        if (!compact) ...[
          const SizedBox(height: 14),
          const LifeNestButton(
            label: 'Try reconnecting',
            icon: Icons.refresh_rounded,
            tone: LifeNestButtonTone.quiet,
          ),
        ],
      ],
    );

    if (compact) {
      return DecoratedBox(
        decoration: BoxDecoration(
          color: const Color(0xFFFDFCFA),
          borderRadius: BorderRadius.circular(8),
          border: Border.all(color: const Color(0xFFFDE68A)),
        ),
        child: Padding(padding: const EdgeInsets.all(12), child: content),
      );
    }

    return LifeNestSurfaceCard(
      backgroundColor: const Color(0xFFFDFCFA),
      borderColor: const Color(0xFFFDE68A),
      child: content,
    );
  }
}

class HealthcareFailedSessionState extends StatelessWidget {
  const HealthcareFailedSessionState({super.key, this.allowRejoin = true});

  final bool allowRejoin;

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      backgroundColor: const Color(0xFFFDFCFA),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const _RoomSectionHeading(
            icon: Icons.support_agent_outlined,
            title: 'This session has ended unexpectedly.',
            subtitle:
                'Your session notes and chat history have been saved. For care continuity, please reach out to your care team.',
          ),
          const SizedBox(height: 14),
          LifeNestButton(
            label: allowRejoin ? 'Rejoin' : 'View summary',
            icon: allowRejoin ? Icons.login_rounded : Icons.fact_check_outlined,
            tone: LifeNestButtonTone.quiet,
          ),
        ],
      ),
    );
  }
}

class HealthcareSessionSummaryShell extends StatelessWidget {
  const HealthcareSessionSummaryShell({super.key});

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: const [
          _RoomSectionHeading(
            icon: Icons.fact_check_outlined,
            title: 'Session ended.',
            subtitle:
                'Your notes and history are saved. Patient-visible summary items can be reviewed here.',
          ),
          SizedBox(height: 14),
          _SummaryRow(
            icon: Icons.note_alt_outlined,
            label: 'Patient notes',
            body: 'Your own notes remain available for care continuity.',
          ),
          SizedBox(height: 10),
          _SummaryRow(
            icon: Icons.event_available_outlined,
            label: 'Next session',
            body: 'Follow-up scheduling appears only when backend data exists.',
          ),
          SizedBox(height: 10),
          _SummaryRow(
            icon: Icons.visibility_off_outlined,
            label: 'Care-team note boundary',
            body: 'Internal care notes stay outside this patient view.',
          ),
        ],
      ),
    );
  }
}

class HealthcareSupportRoomShell extends StatelessWidget {
  const HealthcareSupportRoomShell({super.key});

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      backgroundColor: const Color(0xFFEFF6FF),
      borderColor: const Color(0xFFBFDBFE),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: const [
          _RoomSectionHeading(
            icon: Icons.volunteer_activism_outlined,
            title: 'Support room',
            subtitle:
                'Moderated wellness discussion states without public hype or internal review details.',
          ),
          SizedBox(height: 14),
          _SupportMessage(
            author: 'Moderator',
            body:
                'Welcome. This room uses calm, reviewed discussion states for support.',
            state: 'Open',
          ),
          SizedBox(height: 10),
          _SupportMessage(
            author: 'You',
            body: 'Your message is being reviewed.',
            state: 'Under review',
          ),
          SizedBox(height: 10),
          _SupportMessage(
            author: 'System',
            body:
                'This discussion is paused while a moderator reviews the room state.',
            state: 'Paused',
          ),
        ],
      ),
    );
  }
}

class _RoomTypeStrip extends StatelessWidget {
  const _RoomTypeStrip();

  @override
  Widget build(BuildContext context) {
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        for (final kind in HealthcareRoomKind.values)
          LifeNestStatusBadge(
            label: kind.label,
            icon: kind.icon,
            color: kind.color,
          ),
      ],
    );
  }
}

class _RoomListSection extends StatelessWidget {
  const _RoomListSection({required this.title, required this.rooms});

  final String title;
  final List<HealthcareRoomSummary> rooms;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: theme.textTheme.titleMedium?.copyWith(
            color: const Color(0xFF18181B),
            fontWeight: FontWeight.w900,
          ),
        ),
        const SizedBox(height: 10),
        if (rooms.isEmpty)
          Text(
            'No rooms in this section.',
            style: theme.textTheme.bodySmall?.copyWith(
              color: const Color(0xFF52525B),
            ),
          )
        else
          _ResponsiveRoomsGrid(
            children: [
              for (final room in rooms) _HealthcareRoomCard(room: room),
            ],
          ),
      ],
    );
  }
}

class _HealthcareRoomCard extends StatelessWidget {
  const _HealthcareRoomCard({required this.room});

  final HealthcareRoomSummary room;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final canEnter = room.entryEnabled && room.featureFlagEnabled;

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        border: Border.all(color: const Color(0xFFE7E5E4)),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _IconTile(icon: room.kind.icon, color: room.kind.color),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      room.title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.titleMedium?.copyWith(
                        color: const Color(0xFF18181B),
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      '${room.provider.name} - ${room.provider.role}',
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: const Color(0xFF52525B),
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 7,
            runSpacing: 7,
            children: [
              LifeNestStatusBadge(
                label: room.kind.label,
                icon: room.kind.icon,
                color: room.kind.color,
              ),
              LifeNestStatusBadge(
                label: room.lifecycle.label,
                icon: room.lifecycle.icon,
                color: room.lifecycle.color,
              ),
              if (room.provider.credentialsConfirmed)
                const LifeNestVerifiedBadge(label: 'Verified Provider')
              else
                const LifeNestStatusBadge(
                  label: 'Credential check pending',
                  icon: Icons.gpp_maybe_outlined,
                  color: Color(0xFF18181B),
                ),
              for (final highlight in room.safeHighlights)
                LifeNestStatusBadge(label: highlight, color: room.kind.color),
            ],
          ),
          const SizedBox(height: 12),
          _SummaryRow(
            icon: Icons.schedule_rounded,
            label: room.scheduleLabel,
            body: room.contextLabel,
          ),
          const SizedBox(height: 12),
          LifeNestButton(
            label: canEnter ? room.entryLabel : 'Review required',
            icon: canEnter ? Icons.login_rounded : Icons.lock_outline_rounded,
            tone: canEnter
                ? LifeNestButtonTone.primary
                : LifeNestButtonTone.quiet,
            onPressed: canEnter ? () {} : null,
          ),
        ],
      ),
    );
  }
}

class _WaitingActionList extends StatelessWidget {
  const _WaitingActionList();

  @override
  Widget build(BuildContext context) {
    return _ResponsiveRoomsGrid(
      minTileWidth: 220,
      children: const [
        _SummaryRow(
          icon: Icons.note_alt_outlined,
          label: 'Review your own notes',
          body: 'Previous patient-visible context remains available.',
        ),
        _SummaryRow(
          icon: Icons.hearing_outlined,
          label: 'Check comfort',
          body: 'Settle audio, camera, and device position calmly.',
        ),
        _SummaryRow(
          icon: Icons.meeting_room_outlined,
          label: 'Keep this room open',
          body: 'The appointment remains scheduled while you wait.',
        ),
      ],
    );
  }
}

class _VideoStage extends StatelessWidget {
  const _VideoStage({required this.provider});

  final HealthcareProviderSummary provider;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Container(
      constraints: const BoxConstraints(minHeight: 280),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: const Color(0xFF18181B),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              _LightBadge(
                label: provider.name,
                icon: Icons.medical_services_outlined,
              ),
              const _LightBadge(
                label: 'Connection checks active',
                icon: Icons.network_check_rounded,
              ),
            ],
          ),
          Center(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(
                  Icons.video_call_outlined,
                  color: Colors.white,
                  size: 56,
                ),
                const SizedBox(height: 10),
                Text(
                  'Provider video area',
                  textAlign: TextAlign.center,
                  style: theme.textTheme.titleLarge?.copyWith(
                    color: Colors.white,
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  'Session controls stay clinical and quiet.',
                  textAlign: TextAlign.center,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: Colors.white70,
                  ),
                ),
              ],
            ),
          ),
          const _ConsultationControls(),
        ],
      ),
    );
  }
}

class _ConsultationControls extends StatelessWidget {
  const _ConsultationControls();

  @override
  Widget build(BuildContext context) {
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: const [
        _ControlButton(
          tooltip: 'Mute microphone',
          icon: Icons.mic_off_outlined,
          label: 'Mute',
        ),
        _ControlButton(
          tooltip: 'Camera',
          icon: Icons.videocam_outlined,
          label: 'Camera',
        ),
        _ControlButton(
          tooltip: 'Open chat',
          icon: Icons.chat_bubble_outline_rounded,
          label: 'Chat',
        ),
        _ControlButton(
          tooltip: 'Open patient notes',
          icon: Icons.note_alt_outlined,
          label: 'Notes',
        ),
        _ControlButton(
          tooltip: 'End session',
          icon: Icons.call_end_rounded,
          label: 'End session',
          danger: true,
        ),
      ],
    );
  }
}

class _ControlButton extends StatelessWidget {
  const _ControlButton({
    required this.tooltip,
    required this.icon,
    required this.label,
    this.danger = false,
  });

  final String tooltip;
  final IconData icon;
  final String label;
  final bool danger;

  @override
  Widget build(BuildContext context) {
    final background = danger ? const Color(0xFF7F1D1D) : Colors.white12;

    return Tooltip(
      message: tooltip,
      child: Material(
        color: background,
        borderRadius: BorderRadius.circular(8),
        child: InkWell(
          borderRadius: BorderRadius.circular(8),
          onTap: () {
            ScaffoldMessenger.maybeOf(context)?.showSnackBar(
              SnackBar(content: Text('$tooltip is active inside a joined live room.')),
            );
          },
          child: SizedBox(
            width: 78,
            height: 58,
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(icon, color: Colors.white, size: 20),
                const SizedBox(height: 4),
                Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 12,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _ConsultationSidePanel extends StatelessWidget {
  const _ConsultationSidePanel({required this.provider});

  final HealthcareProviderSummary provider;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _SummaryRow(
          icon: Icons.badge_outlined,
          label: provider.name,
          body: '${provider.role}. ${provider.credentialLabel}.',
        ),
        const SizedBox(height: 12),
        const _MessagePanel(),
        const SizedBox(height: 12),
        const _PatientNotesPanel(),
      ],
    );
  }
}

class _MessagePanel extends StatelessWidget {
  const _MessagePanel();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: const Color(0xFFFDFCFA),
        border: Border.all(color: const Color(0xFFE7E5E4)),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Patient-visible chat',
            style: theme.textTheme.titleSmall?.copyWith(
              color: const Color(0xFF18181B),
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(height: 10),
          const _ChatBubble(
            author: 'Provider',
            body: 'I will review your patient-visible notes with you.',
          ),
          const SizedBox(height: 8),
          const _ChatBubble(
            author: 'You',
            body: 'I have added my current questions.',
            own: true,
          ),
        ],
      ),
    );
  }
}

class _PatientNotesPanel extends StatelessWidget {
  const _PatientNotesPanel();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: const Color(0xFFEFF6FF),
        border: Border.all(color: const Color(0xFFBFDBFE)),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Your notes',
            style: theme.textTheme.titleSmall?.copyWith(
              color: const Color(0xFF1E3A8A),
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            'Only your own notes are shown here. Internal care notes stay outside the patient room view.',
            style: theme.textTheme.bodySmall?.copyWith(
              color: const Color(0xFF1E3A8A),
              height: 1.35,
            ),
          ),
        ],
      ),
    );
  }
}

class _ConsentChoiceCard extends StatelessWidget {
  const _ConsentChoiceCard({
    required this.item,
    required this.value,
    required this.onChanged,
  });

  final _ConsentChoiceData item;
  final bool? value;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white,
        border: Border.all(color: const Color(0xFFE7E5E4)),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            item.title,
            style: theme.textTheme.titleSmall?.copyWith(
              color: const Color(0xFF18181B),
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            item.body,
            style: theme.textTheme.bodySmall?.copyWith(
              color: const Color(0xFF52525B),
              height: 1.35,
            ),
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              _ConsentChoiceButton(
                key: Key('rooms-consent-${item.testKey}-yes'),
                selected: value == true,
                label: 'Yes, I consent',
                onPressed: () => onChanged(true),
              ),
              _ConsentChoiceButton(
                key: Key('rooms-consent-${item.testKey}-no'),
                selected: value == false,
                label: 'No, not for this session.',
                onPressed: () => onChanged(false),
              ),
            ],
          ),
          if (value == false) ...[
            const SizedBox(height: 8),
            Text(
              'Your care is not affected by this choice.',
              style: theme.textTheme.bodySmall?.copyWith(
                color: const Color(0xFF18181B),
                fontWeight: FontWeight.w800,
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _ConsentChoiceButton extends StatelessWidget {
  const _ConsentChoiceButton({
    super.key,
    required this.selected,
    required this.label,
    required this.onPressed,
  });

  final bool selected;
  final String label;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final color = selected ? const Color(0xFF18181B) : const Color(0xFF52525B);

    return OutlinedButton.icon(
      onPressed: onPressed,
      icon: Icon(
        selected ? Icons.check_circle_rounded : Icons.circle_outlined,
        size: 18,
      ),
      label: Text(label),
      style: OutlinedButton.styleFrom(
        foregroundColor: color,
        side: BorderSide(color: color.withValues(alpha: 0.45)),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
      ),
    );
  }
}

class _SupportMessage extends StatelessWidget {
  const _SupportMessage({
    required this.author,
    required this.body,
    required this.state,
  });

  final String author;
  final String body;
  final String state;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white,
        border: Border.all(color: const Color(0xFFBFDBFE)),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  author,
                  style: theme.textTheme.labelLarge?.copyWith(
                    color: const Color(0xFF1E3A8A),
                    fontWeight: FontWeight.w900,
                  ),
                ),
              ),
              LifeNestStatusBadge(
                label: state,
                icon: Icons.admin_panel_settings_outlined,
                color: const Color(0xFF2563EB),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            body,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: const Color(0xFF18181B),
              height: 1.35,
            ),
          ),
        ],
      ),
    );
  }
}

class _ChatBubble extends StatelessWidget {
  const _ChatBubble({
    required this.author,
    required this.body,
    this.own = false,
  });

  final String author;
  final String body;
  final bool own;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final background = own ? const Color(0xFFEFF6FF) : Colors.white;

    return Align(
      alignment: own ? Alignment.centerRight : Alignment.centerLeft,
      child: Container(
        constraints: const BoxConstraints(maxWidth: 280),
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(
          color: background,
          borderRadius: BorderRadius.circular(8),
          border: Border.all(color: const Color(0xFFE7E5E4)),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              author,
              style: theme.textTheme.labelSmall?.copyWith(
                color: const Color(0xFF52525B),
                fontWeight: FontWeight.w900,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              body,
              style: theme.textTheme.bodySmall?.copyWith(
                color: const Color(0xFF18181B),
                height: 1.3,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SummaryRow extends StatelessWidget {
  const _SummaryRow({
    required this.icon,
    required this.label,
    required this.body,
  });

  final IconData icon;
  final String label;
  final String body;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white,
        border: Border.all(color: const Color(0xFFE7E5E4)),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 20, color: const Color(0xFF18181B)),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: theme.textTheme.labelLarge?.copyWith(
                    color: const Color(0xFF18181B),
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  body,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: const Color(0xFF52525B),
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

class _RoomSectionHeading extends StatelessWidget {
  const _RoomSectionHeading({
    required this.icon,
    required this.title,
    required this.subtitle,
  });

  final IconData icon;
  final String title;
  final String subtitle;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, color: const Color(0xFF18181B), size: 24),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: theme.textTheme.titleLarge?.copyWith(
                  color: const Color(0xFF18181B),
                  fontWeight: FontWeight.w900,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                subtitle,
                style: theme.textTheme.bodySmall?.copyWith(
                  color: const Color(0xFF52525B),
                  height: 1.35,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _InlineNotice extends StatelessWidget {
  const _InlineNotice({
    required this.icon,
    required this.label,
    required this.tone,
  });

  final IconData icon;
  final String label;
  final Color tone;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return DecoratedBox(
      decoration: BoxDecoration(
        color: tone.withValues(alpha: 0.1),
        border: Border.all(color: tone.withValues(alpha: 0.24)),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Padding(
        padding: const EdgeInsets.all(10),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(icon, size: 18, color: tone),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                label,
                style: theme.textTheme.bodySmall?.copyWith(
                  color: tone,
                  fontWeight: FontWeight.w800,
                  height: 1.35,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ResponsiveRoomsGrid extends StatelessWidget {
  const _ResponsiveRoomsGrid({required this.children, this.minTileWidth = 280});

  final List<Widget> children;
  final double minTileWidth;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        const spacing = 12.0;
        final maxWidth = constraints.maxWidth.isFinite
            ? constraints.maxWidth
            : minTileWidth;
        final columns = (maxWidth / minTileWidth).floor().clamp(1, 3);
        final tileWidth = (maxWidth - (spacing * (columns - 1))) / columns;

        return Wrap(
          spacing: spacing,
          runSpacing: spacing,
          children: [
            for (final child in children)
              SizedBox(width: tileWidth, child: child),
          ],
        );
      },
    );
  }
}

class _IconTile extends StatelessWidget {
  const _IconTile({required this.icon, required this.color});

  final IconData icon;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 42,
      height: 42,
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Icon(icon, color: color, size: 22),
    );
  }
}

class _LightBadge extends StatelessWidget {
  const _LightBadge({required this.label, required this.icon});

  final String label;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: Colors.white12,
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
              style: const TextStyle(
                color: Colors.white,
                fontSize: 12,
                fontWeight: FontWeight.w900,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

enum _ConsentChoiceKey { roomUse, history, careTeam }

@immutable
class _ConsentChoiceData {
  const _ConsentChoiceData({
    required this.key,
    required this.testKey,
    required this.title,
    required this.body,
  });

  final _ConsentChoiceKey key;
  final String testKey;
  final String title;
  final String body;

  static const List<_ConsentChoiceData> requiredChoices = [
    _ConsentChoiceData(
      key: _ConsentChoiceKey.roomUse,
      testKey: 'room-use',
      title: 'Use this room for the scheduled session',
      body:
          'Confirm that you want to enter this healthcare room for the appointment shown.',
    ),
    _ConsentChoiceData(
      key: _ConsentChoiceKey.history,
      testKey: 'history',
      title: 'Save patient-visible room history',
      body:
          'Patient-visible notes and chat context can remain available for care continuity.',
    ),
    _ConsentChoiceData(
      key: _ConsentChoiceKey.careTeam,
      testKey: 'care-team',
      title: 'Share room status with your care team',
      body:
          'Your care team can see basic session status needed to coordinate support.',
    ),
  ];
}
