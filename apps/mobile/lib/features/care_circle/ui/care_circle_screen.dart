import 'package:flutter/material.dart';

import '../../../core/network/api_client.dart';
import '../../auth/data/auth_session_controller.dart';
import '../../consultations/ui/care_paper.dart';
import '../data/care_circle_repository.dart';

const _careCircleInk = Color(0xFF20262D);
const _careCircleMuted = Color(0xFF66717C);
const _careCircleCanvas = Color(0xFFF5F7F8);
const _careCircleAccent = Color(0xFF167D72);

class CareCircleScreen extends StatefulWidget {
  const CareCircleScreen({
    super.key,
    required this.apiClient,
    required this.sessionStore,
    this.repository,
    this.currentUserId,
  });

  final ApiClient apiClient;
  final LifeNestAuthSessionStore sessionStore;
  final CareCircleRepository? repository;
  final String? currentUserId;

  @override
  State<CareCircleScreen> createState() => _CareCircleScreenState();
}

class _CareCircleScreenState extends State<CareCircleScreen> {
  final _emailController = TextEditingController();
  List<CareCircleAppointmentPatient> _dependentChoices = const [];
  String? _selectedDependentPatientId;
  late final Future<void> _initialLoad;

  CareCircleRepository? _repository;
  String? _currentUserId;
  List<CareCircleGrant> _grants = const [];
  final Map<String, List<CareCircleAppointment>> _appointments = {};
  final Map<String, List<CareCircleTask>> _tasksByPatient = {};
  final Set<String> _workingTaskIds = {};
  final Set<String> _expandedGrantIds = {};
  final Set<String> _loadingAppointmentGrantIds = {};
  final Set<String> _workingGrantIds = {};
  final Set<String> _selectedPermissions = {'appointments'};
  int? _inviteExpiryDays = 14;
  bool _loading = true;
  bool _submittingInvite = false;
  String? _error;
  String? _appointmentError;

  @override
  void initState() {
    super.initState();
    _repository = widget.repository;
    _currentUserId = widget.currentUserId;
    _initialLoad = _load();
  }

  @override
  void dispose() {
    _emailController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      if (_repository == null) {
        final session = await widget.sessionStore.read();
        if (session == null || session.accessToken.trim().isEmpty) {
          throw const _CareCircleSignInRequired();
        }
        _currentUserId = session.user.id;
        widget.apiClient.setBearerToken(session.accessToken);
        _repository = CareCircleRepository(widget.apiClient);
      }

      final grants = await _repository!.listGrants();
      final dependentChoices = await _loadDependentChoices();
      final taskPatientIds = _coordinationPatientIds(grants);
      final taskResults = await _fetchTasks(taskPatientIds);
      if (!mounted) return;
      setState(() {
        _grants = grants;
        _dependentChoices = dependentChoices;
        if (_selectedDependentPatientId != null &&
            !dependentChoices.any((patient) => patient.id == _selectedDependentPatientId)) {
          _selectedDependentPatientId = null;
        }
        _tasksByPatient
          ..clear()
          ..addAll(taskResults);
        _loading = false;
      });
    } on _CareCircleSignInRequired {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = 'Sign in to manage your Care Circle.';
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = apiFailureText(
          error,
          fallback: 'Care Circle could not be loaded. Check your connection and retry.',
        );
      });
    }
  }

  Future<void> _refresh() async {
    final repository = _repository;
    if (repository == null) {
      await _load();
      return;
    }
    setState(() => _loading = true);
    try {
      final grants = await repository.listGrants();
      final dependentChoices = await _loadDependentChoices();
      final taskPatientIds = _coordinationPatientIds(grants);
      final taskResults = await _fetchTasks(taskPatientIds);
      if (!mounted) return;
      setState(() {
        _grants = grants;
        _dependentChoices = dependentChoices;
        if (_selectedDependentPatientId != null &&
            !dependentChoices.any((patient) => patient.id == _selectedDependentPatientId)) {
          _selectedDependentPatientId = null;
        }
        _tasksByPatient
          ..clear()
          ..addAll(taskResults);
        _loading = false;
        _error = null;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = apiFailureText(error, fallback: 'Care Circle could not be refreshed.');
      });
    }
  }

  Future<List<CareCircleAppointmentPatient>> _loadDependentChoices() async {
    try {
      final patients = await _repository!.listAppointmentPatients();
      return patients
          .where((patient) => patient.relationship == 'dependent')
          .toList(growable: false);
    } catch (_) {
      // A missing dependent directory must not prevent members managing
      // their own Care Circle grants.
      return const [];
    }
  }

  List<String> _coordinationPatientIds(List<CareCircleGrant> grants) {
    final userId = _currentUserId ?? '';
    final ids = <String>{if (userId.isNotEmpty) userId};
    for (final grant in grants) {
      final active = grant.status == 'active' && !grant.isExpiredAt(DateTime.now());
      final isAuthorizedActor = userId == grant.caregiverId || userId == grant.invitedById;
      if (active && isAuthorizedActor && grant.permissions.contains('care_coordination')) {
        ids.add(grant.patientId);
      }
    }
    return ids.toList(growable: false);
  }

  Future<Map<String, List<CareCircleTask>>> _fetchTasks(
    List<String> patientIds,
  ) async {
    final repository = _repository;
    if (repository == null) return {};
    final results = <String, List<CareCircleTask>>{};
    for (final patientId in patientIds) {
      try {
        results[patientId] = await repository.listTasks(patientId);
      } catch (_) {
        // A patient-only task board can still render when other family
        // members have not granted care-coordination permission.
      }
    }
    return results;
  }

  Future<void> _createTask(String patientId) async {
    final titleController = TextEditingController();
    final descriptionController = TextEditingController();
    DateTime? dueAt;
    final result = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (dialogContext, setDialogState) => AlertDialog(
          title: const Text('Add a care task'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: titleController,
                  autofocus: true,
                  maxLength: 120,
                  decoration: const InputDecoration(
                    labelText: 'Task',
                    hintText: 'Arrange transport',
                  ),
                ),
                TextField(
                  controller: descriptionController,
                  maxLength: 500,
                  minLines: 2,
                  maxLines: 4,
                  decoration: const InputDecoration(
                    labelText: 'Practical details (optional)',
                  ),
                ),
                const SizedBox(height: 8),
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton.icon(
                    onPressed: () async {
                      final today = DateTime.now();
                      final selected = await showDatePicker(
                        context: dialogContext,
                        initialDate: dueAt ?? today,
                        firstDate: DateTime(today.year - 1),
                        lastDate: DateTime(today.year + 5),
                      );
                      if (selected != null) {
                        setDialogState(() => dueAt = selected);
                      }
                    },
                    icon: const Icon(Icons.event_outlined),
                    label: Text(
                      dueAt == null ? 'Add due date' : 'Due ${_formatDate(dueAt!)}',
                    ),
                  ),
                ),
                const Text(
                  'Use tasks for practical coordination only. Do not enter diagnoses or clinical details.',
                  style: TextStyle(color: _careCircleMuted, fontSize: 11, height: 1.35),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(dialogContext).pop(false),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () {
                if (titleController.text.trim().isEmpty) return;
                Navigator.of(dialogContext).pop(true);
              },
              child: const Text('Add task'),
            ),
          ],
        ),
      ),
    );
    final title = titleController.text.trim();
    final description = descriptionController.text.trim();
    titleController.dispose();
    descriptionController.dispose();
    if (result != true || title.isEmpty || !mounted) return;
    try {
      await _repository!.createTask(
        patientId: patientId,
        title: title,
        description: description,
        dueAt: dueAt,
      );
      await _refresh();
      if (mounted) _showMessage('Care task added.');
    } catch (error) {
      if (mounted) {
        _showMessage(apiFailureText(error, fallback: 'The care task could not be created.'));
      }
    }
  }

  Future<void> _changeTaskStatus(CareCircleTask task, String status) async {
    if (_workingTaskIds.contains(task.id)) return;
    setState(() => _workingTaskIds.add(task.id));
    try {
      await _repository!.updateTaskStatus(task.id, status);
      await _refresh();
    } catch (error) {
      if (mounted) {
        _showMessage(apiFailureText(error, fallback: 'The task status could not be updated.'));
      }
    } finally {
      if (mounted) setState(() => _workingTaskIds.remove(task.id));
    }
  }

  Future<void> _invite() async {
    final email = _emailController.text.trim();
    if (email.isEmpty || !email.contains('@')) {
      _showMessage('Enter the email address used by the LifeNest member.');
      return;
    }
    if (_selectedPermissions.isEmpty) {
      _showMessage('Select at least one permission.');
      return;
    }
    final patientId = _selectedDependentPatientId;
    final expiryDays = _inviteExpiryDays;
    final expiresAt = expiryDays == null
        ? null
        : DateTime.now().toUtc().add(Duration(days: expiryDays));
    setState(() => _submittingInvite = true);
    try {
      await _repository!.invite(
        caregiverEmail: email,
        permissions: _selectedPermissions.toList(growable: false),
        patientId: patientId,
        expiresAt: expiresAt,
      );
      _emailController.clear();
      await _refresh();
      if (!mounted) return;
      _showMessage('Invitation created. The member can accept it from Family Care.');
    } catch (error) {
      if (!mounted) return;
      _showMessage(apiFailureText(error, fallback: 'The invitation could not be sent.'));
    } finally {
      if (mounted) setState(() => _submittingInvite = false);
    }
  }

  Future<void> _accept(CareCircleGrant grant) async {
    await _runGrantAction(
      grant,
      action: (repository) => repository.accept(grant.id),
      successMessage: 'Caregiver invitation accepted.',
    );
  }

  Future<void> _revoke(CareCircleGrant grant) async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Revoke caregiver access?'),
        content: const Text(
          'This immediately removes the permissions granted through this Care Circle connection.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Keep access'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text('Revoke access'),
          ),
        ],
      ),
    );
    if (confirm != true || !mounted) return;
    await _runGrantAction(
      grant,
      action: (repository) => repository.revoke(grant.id),
      successMessage: 'Caregiver access revoked.',
    );
  }

  Future<void> _runGrantAction(
    CareCircleGrant grant, {
    required Future<CareCircleGrant> Function(CareCircleRepository repository) action,
    required String successMessage,
  }) async {
    final repository = _repository;
    if (repository == null) return;
    setState(() => _workingGrantIds.add(grant.id));
    try {
      await action(repository);
      await _refresh();
      if (mounted) _showMessage(successMessage);
    } catch (error) {
      if (mounted) {
        _showMessage(apiFailureText(error, fallback: 'That Care Circle action failed.'));
      }
    } finally {
      if (mounted) setState(() => _workingGrantIds.remove(grant.id));
    }
  }

  Future<void> _toggleAppointments(CareCircleGrant grant) async {
    if (_expandedGrantIds.contains(grant.id)) {
      setState(() => _expandedGrantIds.remove(grant.id));
      return;
    }
    setState(() {
      _expandedGrantIds.add(grant.id);
      _appointmentError = null;
    });
    if (_appointments.containsKey(grant.id)) return;

    setState(() => _loadingAppointmentGrantIds.add(grant.id));
    try {
      final rows = await _repository!.listAppointments(grant.patientId);
      if (!mounted) return;
      setState(() => _appointments[grant.id] = rows);
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _appointmentError = apiFailureText(
          error,
          fallback: 'Appointment summaries could not be loaded.',
        );
        _expandedGrantIds.remove(grant.id);
      });
    } finally {
      if (mounted) {
        setState(() => _loadingAppointmentGrantIds.remove(grant.id));
      }
    }
  }

  void _showMessage(String message) {
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: _careCircleCanvas,
      appBar: AppBar(
        title: const Text('Family Care'),
        backgroundColor: _careCircleCanvas,
        foregroundColor: _careCircleInk,
        elevation: 0,
        actions: [
          IconButton(
            tooltip: 'Refresh',
            onPressed: _loading ? null : _refresh,
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
      ),
      body: FutureBuilder<void>(
        future: _initialLoad,
        builder: (context, _) => RefreshIndicator(
          onRefresh: _refresh,
          child: ListView(
            padding: const EdgeInsets.fromLTRB(18, 10, 18, 28),
            children: [
              _introCard(),
              const SizedBox(height: 18),
              if (_error != null) _errorCard(_error!),
              if (_error != null) const SizedBox(height: 14),
              if (_error == null) ...[
                if (_coordinationPatientIds(_grants).isNotEmpty) ...[
                  _sectionHeader('Care coordination', _tasksByPatient.values.fold<int>(0, (sum, tasks) => sum + tasks.length)),
                  const SizedBox(height: 10),
                  for (final patientId in _coordinationPatientIds(_grants))
                    _taskBoard(patientId),
                  const SizedBox(height: 14),
                ],
                _invitationForm(),
                const SizedBox(height: 22),
                _sectionHeader('Your Care Circle', _grants.length),
                const SizedBox(height: 10),
                if (_loading && _grants.isEmpty)
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 30),
                    child: Center(child: CircularProgressIndicator()),
                  )
                else if (_grants.isEmpty)
                  _emptyState()
                else
                  ..._grants.map(_grantCard),
              ],
            ],
          ),
        ),
      ),
    );
  }

  Widget _introCard() {
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(20),
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFF145B58), Color(0xFF238C7E)],
        ),
      ),
      child: const Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(Icons.diversity_3_rounded, color: Colors.white, size: 24),
              SizedBox(width: 9),
              Text(
                'Care, together',
                style: TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.w900),
              ),
            ],
          ),
          SizedBox(height: 9),
          Text(
            'Invite someone you trust to help coordinate care and appointments. You stay in control of what they can access.',
            style: TextStyle(color: Colors.white, height: 1.4),
          ),
          SizedBox(height: 12),
          Row(
            children: [
              Icon(Icons.lock_outline_rounded, color: Colors.white70, size: 16),
              SizedBox(width: 6),
              Expanded(
                child: Text(
                  'Clinical records and Health Vault are not shared here.',
                  style: TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w700),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _invitationForm() {
    return _panel(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Invite a caregiver',
            style: TextStyle(color: _careCircleInk, fontSize: 17, fontWeight: FontWeight.w900),
          ),
          const SizedBox(height: 5),
          const Text(
            'They must have a LifeNest account. The request remains pending until they accept it in Family Care.',
            style: TextStyle(color: _careCircleMuted, height: 1.35, fontSize: 13),
          ),
          const SizedBox(height: 14),
          TextField(
            controller: _emailController,
            keyboardType: TextInputType.emailAddress,
            textInputAction: TextInputAction.next,
            autocorrect: false,
            decoration: const InputDecoration(
              labelText: 'Caregiver email address',
              hintText: 'name@example.com',
              prefixIcon: Icon(Icons.email_outlined),
              border: OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 10),
          if (_dependentChoices.isNotEmpty) ...[
            DropdownButtonFormField<String>(
              key: ValueKey('dependent-${_selectedDependentPatientId ?? 'none'}'),
              initialValue: _selectedDependentPatientId,
              isExpanded: true,
              decoration: const InputDecoration(
                labelText: 'Invite on behalf of a dependent',
                helperText: 'Leave unselected to invite for your own account.',
                prefixIcon: Icon(Icons.family_restroom_rounded),
                border: OutlineInputBorder(),
              ),
              items: [
                for (final patient in _dependentChoices)
                  DropdownMenuItem(
                    value: patient.id,
                    child: Text(patient.displayName, overflow: TextOverflow.ellipsis),
                  ),
              ],
              onChanged: _submittingInvite
                  ? null
                  : (patientId) => setState(() => _selectedDependentPatientId = patientId),
            ),
            const SizedBox(height: 10),
          ],
          DropdownButtonFormField<int?>(
            key: ValueKey('invite-expiry-$_inviteExpiryDays'),
            initialValue: _inviteExpiryDays,
            isExpanded: true,
            decoration: const InputDecoration(
              labelText: 'Invitation expiry',
              helperText: 'Expired invitations cannot be accepted.',
              prefixIcon: Icon(Icons.timer_outlined),
              border: OutlineInputBorder(),
            ),
            items: const [
              DropdownMenuItem(value: 7, child: Text('Expires in 7 days')),
              DropdownMenuItem(value: 14, child: Text('Expires in 14 days')),
              DropdownMenuItem(value: 30, child: Text('Expires in 30 days')),
              DropdownMenuItem(value: null, child: Text('No automatic expiry')),
            ],
            onChanged: _submittingInvite
                ? null
                : (days) => setState(() => _inviteExpiryDays = days),
          ),
          const SizedBox(height: 14),
          const Text(
            'Permissions to grant',
            style: TextStyle(color: _careCircleInk, fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 4),
          _permissionToggle(
            permission: 'appointments',
            title: 'Appointments',
            subtitle: 'Coordinate and view appointment schedules.',
            icon: Icons.calendar_month_rounded,
          ),
          _permissionToggle(
            permission: 'care_coordination',
            title: 'Care coordination',
            subtitle: 'Allow care coordination updates when available.',
            icon: Icons.support_agent_rounded,
          ),
          const SizedBox(height: 12),
          SizedBox(
            width: double.infinity,
            child: FilledButton.icon(
              onPressed: _submittingInvite || _loading || _repository == null ? null : _invite,
              icon: _submittingInvite
                  ? const SizedBox.square(
                      dimension: 17,
                      child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                    )
                  : const Icon(Icons.person_add_alt_1_rounded),
              label: Text(_submittingInvite ? 'Sending invitation...' : 'Create invitation'),
              style: FilledButton.styleFrom(
                backgroundColor: _careCircleAccent,
                foregroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(vertical: 14),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _permissionToggle({
    required String permission,
    required String title,
    required String subtitle,
    required IconData icon,
  }) {
    return CheckboxListTile(
      contentPadding: EdgeInsets.zero,
      dense: true,
      controlAffinity: ListTileControlAffinity.leading,
      value: _selectedPermissions.contains(permission),
      activeColor: _careCircleAccent,
      onChanged: _loading
          ? null
          : (selected) {
              setState(() {
                if (selected == true) {
                  _selectedPermissions.add(permission);
                } else {
                  _selectedPermissions.remove(permission);
                }
              });
            },
      secondary: Icon(icon, color: _careCircleAccent),
      title: Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14)),
      subtitle: Text(subtitle, style: const TextStyle(color: _careCircleMuted, fontSize: 12)),
    );
  }

  Widget _grantCard(CareCircleGrant grant) {
    final userId = _currentUserId ?? '';
    final isCaregiver = userId == grant.caregiverId;
    final isOwner = userId == grant.patientId || userId == grant.invitedById;
    final expired = grant.isExpiredAt(DateTime.now());
    final active = grant.status == 'active' && !expired;
    final pending = grant.status == 'pending' && !expired;
    final memberName = isCaregiver
        ? (grant.patientName ?? 'LifeNest member')
        : (grant.caregiverName ?? 'Invited caregiver');
    final statusText = expired ? 'Expired' : _statusLabel(grant.status);
    final statusColor = active
        ? _careCircleAccent
        : pending
            ? const Color(0xFF9A6700)
            : _careCircleMuted;
    final working = _workingGrantIds.contains(grant.id);

    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: _panel(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                CircleAvatar(
                  backgroundColor: const Color(0xFFE5F1EF),
                  foregroundColor: _careCircleAccent,
                  child: Icon(isCaregiver ? Icons.favorite_outline_rounded : Icons.volunteer_activism_rounded),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(memberName, style: const TextStyle(color: _careCircleInk, fontWeight: FontWeight.w900, fontSize: 15)),
                      const SizedBox(height: 3),
                      Text(
                        isCaregiver ? 'You are helping with their care' : 'You are sharing care access',
                        style: const TextStyle(color: _careCircleMuted, fontSize: 12),
                      ),
                    ],
                  ),
                ),
                _statusBadge(statusText, statusColor),
              ],
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: grant.permissions.map(_permissionBadge).toList(growable: false),
            ),
            if (grant.expiresAt != null) ...[
              const SizedBox(height: 8),
              Text(
                'Access expiry: ${_formatDate(grant.expiresAt!)}',
                style: const TextStyle(color: _careCircleMuted, fontSize: 11),
              ),
            ],
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                if (pending && isCaregiver)
                  OutlinedButton.icon(
                    onPressed: working ? null : () => _accept(grant),
                    icon: working
                        ? const SizedBox.square(dimension: 14, child: CircularProgressIndicator(strokeWidth: 2))
                        : const Icon(Icons.check_rounded),
                    label: const Text('Accept'),
                  ),
                if (pending && isOwner)
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 11),
                    child: Text('Waiting for caregiver acceptance', style: TextStyle(color: _careCircleMuted, fontSize: 12)),
                  ),
                if (active && isCaregiver && grant.hasAppointmentAccess)
                  OutlinedButton.icon(
                    onPressed: _loadingAppointmentGrantIds.contains(grant.id)
                        ? null
                        : () => _toggleAppointments(grant),
                    icon: _loadingAppointmentGrantIds.contains(grant.id)
                        ? const SizedBox.square(dimension: 14, child: CircularProgressIndicator(strokeWidth: 2))
                        : const Icon(Icons.calendar_month_outlined),
                    label: Text(_expandedGrantIds.contains(grant.id) ? 'Hide appointments' : 'View appointments'),
                  ),
                if (active || pending || expired)
                  TextButton.icon(
                    onPressed: working ? null : () => _revoke(grant),
                    icon: const Icon(Icons.link_off_rounded, size: 17),
                    label: const Text('Revoke access'),
                    style: TextButton.styleFrom(foregroundColor: const Color(0xFFB42318)),
                  ),
              ],
            ),
            if (_expandedGrantIds.contains(grant.id)) _appointmentPanel(grant),
          ],
        ),
      ),
    );
  }

  Widget _appointmentPanel(CareCircleGrant grant) {
    final appointments = _appointments[grant.id] ?? const <CareCircleAppointment>[];
    if (_appointmentError != null) {
      return Padding(
        padding: const EdgeInsets.only(top: 10),
        child: Text(_appointmentError!, style: const TextStyle(color: Color(0xFFB42318), fontSize: 12)),
      );
    }
    return Container(
      margin: const EdgeInsets.only(top: 12),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: const Color(0xFFF3F7F6),
        borderRadius: BorderRadius.circular(14),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('Appointment schedule', style: TextStyle(color: _careCircleInk, fontWeight: FontWeight.w900)),
          const SizedBox(height: 8),
          if (appointments.isEmpty)
            const Text('No appointments are currently available to display.', style: TextStyle(color: _careCircleMuted, fontSize: 12))
          else
            ...appointments.map((appointment) => Padding(
              padding: const EdgeInsets.symmetric(vertical: 5),
              child: Row(
                children: [
                  const Icon(Icons.event_available_outlined, color: _careCircleAccent, size: 19),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          appointment.scheduledFor == null
                              ? 'Scheduled appointment'
                              : _formatDate(appointment.scheduledFor!),
                          style: const TextStyle(color: _careCircleInk, fontWeight: FontWeight.w700, fontSize: 12),
                        ),
                        Text(
                          '${appointment.deliveryType.replaceAll('_', ' ')} · ${appointment.status.replaceAll('_', ' ')}',
                          style: const TextStyle(color: _careCircleMuted, fontSize: 11),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            )),
          if (grant.patientId.trim().isNotEmpty) ...[
            const SizedBox(height: 10),
            SizedBox(
              width: double.infinity,
              child: FilledButton.icon(
                onPressed: () => openCareRoute(
                  context,
                  carePath('/consultations/book', {
                    'patientId': grant.patientId.trim(),
                  }),
                ),
                icon: const Icon(Icons.event_available_rounded),
                label: const Text('Book appointment for patient'),
                style: FilledButton.styleFrom(
                  backgroundColor: _careCircleAccent,
                  foregroundColor: Colors.white,
                ),
              ),
            ),
          ],
          const SizedBox(height: 5),
          const Text(
            'Only scheduling details are shown. Clinical notes and records remain private.',
            style: TextStyle(color: _careCircleMuted, fontSize: 11, height: 1.3),
          ),
        ],
      ),
    );
  }

  Widget _taskBoard(String patientId) {
    final userId = _currentUserId ?? '';
    CareCircleGrant? grant;
    for (final candidate in _grants) {
      final active = candidate.status == 'active' &&
          !candidate.isExpiredAt(DateTime.now()) &&
          candidate.permissions.contains('care_coordination');
      if (candidate.patientId == patientId &&
          active &&
          (userId == candidate.caregiverId || userId == candidate.invitedById)) {
        grant = candidate;
        break;
      }
    }
    final isOwnBoard = patientId == userId;
    final patientName = isOwnBoard
        ? 'My care tasks'
        : (grant?.patientName ?? 'Family member care tasks');
    final tasks = _tasksByPatient[patientId] ?? const <CareCircleTask>[];
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: _panel(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    patientName,
                    style: const TextStyle(color: _careCircleInk, fontWeight: FontWeight.w900, fontSize: 15),
                  ),
                ),
                TextButton.icon(
                  onPressed: _loading ? null : () => _createTask(patientId),
                  icon: const Icon(Icons.add_task_rounded, size: 18),
                  label: const Text('Add task'),
                ),
              ],
            ),
            const Text(
              'Practical support only — do not add medical records or clinical details.',
              style: TextStyle(color: _careCircleMuted, fontSize: 11, height: 1.3),
            ),
            const SizedBox(height: 8),
            if (tasks.isEmpty)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 10),
                child: Text(
                  'No care tasks yet. Add a practical task to coordinate with family.',
                  style: TextStyle(color: _careCircleMuted, fontSize: 12),
                ),
              )
            else
              ...tasks.map(_taskTile),
          ],
        ),
      ),
    );
  }

  Widget _taskTile(CareCircleTask task) {
    final working = _workingTaskIds.contains(task.id);
    final statusColor = switch (task.status) {
      'completed' => _careCircleAccent,
      'in_progress' => const Color(0xFF1D64A6),
      'cancelled' => _careCircleMuted,
      _ => const Color(0xFF9A6700),
    };
    return Container(
      margin: const EdgeInsets.only(top: 8),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 9),
      decoration: BoxDecoration(
        color: const Color(0xFFF5F7F8),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(
            task.status == 'completed' ? Icons.check_circle_rounded : Icons.task_alt_rounded,
            color: statusColor,
            size: 19,
          ),
          const SizedBox(width: 9),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(task.title, style: const TextStyle(color: _careCircleInk, fontWeight: FontWeight.w800, fontSize: 13)),
                if ((task.description ?? '').isNotEmpty) ...[
                  const SizedBox(height: 3),
                  Text(task.description!, style: const TextStyle(color: _careCircleMuted, fontSize: 11, height: 1.3)),
                ],
                if (task.dueAt != null) ...[
                  const SizedBox(height: 4),
                  Text('Due ${_formatDate(task.dueAt!)}', style: const TextStyle(color: _careCircleMuted, fontSize: 10)),
                ],
              ],
            ),
          ),
          PopupMenuButton<String>(
            tooltip: 'Change task status',
            enabled: !working,
            onSelected: (status) => _changeTaskStatus(task, status),
            itemBuilder: (context) => const [
              PopupMenuItem(value: 'open', child: Text('Open')),
              PopupMenuItem(value: 'in_progress', child: Text('In progress')),
              PopupMenuItem(value: 'completed', child: Text('Completed')),
              PopupMenuItem(value: 'cancelled', child: Text('Cancelled')),
            ],
            child: Padding(
              padding: const EdgeInsets.only(left: 6, top: 2),
              child: working
                  ? const SizedBox.square(
                      dimension: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : _statusBadge(
                      switch (task.status) {
                        'in_progress' => 'In progress',
                        'completed' => 'Completed',
                        'cancelled' => 'Cancelled',
                        _ => 'Open',
                      },
                      statusColor,
                    ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _permissionBadge(String permission) {
    final label = switch (permission) {
      'appointments' => 'Appointments',
      'care_coordination' => 'Care coordination',
      'care_plan' => 'Care plan',
      _ => permission,
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 6),
      decoration: BoxDecoration(
        color: const Color(0xFFEAF2F1),
        borderRadius: BorderRadius.circular(20),
      ),
      child: Text(label, style: const TextStyle(color: _careCircleAccent, fontSize: 11, fontWeight: FontWeight.w800)),
    );
  }

  Widget _statusBadge(String label, Color color) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 6),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.10),
        borderRadius: BorderRadius.circular(20),
      ),
      child: Text(label, style: TextStyle(color: color, fontSize: 11, fontWeight: FontWeight.w900)),
    );
  }

  Widget _sectionHeader(String title, int count) {
    return Row(
      children: [
        Expanded(
          child: Text(title, style: const TextStyle(color: _careCircleInk, fontSize: 17, fontWeight: FontWeight.w900)),
        ),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
          decoration: BoxDecoration(color: const Color(0xFFE5ECEB), borderRadius: BorderRadius.circular(20)),
          child: Text('$count', style: const TextStyle(color: _careCircleInk, fontWeight: FontWeight.w800, fontSize: 12)),
        ),
      ],
    );
  }

  Widget _emptyState() {
    return _panel(
      child: const Column(
        children: [
          Icon(Icons.people_outline_rounded, color: _careCircleMuted, size: 34),
          SizedBox(height: 8),
          Text('Your Care Circle is empty', style: TextStyle(color: _careCircleInk, fontWeight: FontWeight.w900)),
          SizedBox(height: 4),
          Text(
            'Invite a trusted LifeNest member to help coordinate care. They will not receive access until they accept.',
            textAlign: TextAlign.center,
            style: TextStyle(color: _careCircleMuted, fontSize: 12, height: 1.4),
          ),
        ],
      ),
    );
  }

  Widget _errorCard(String message) {
    return _panel(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(Icons.cloud_off_rounded, color: Color(0xFFB42318)),
          const SizedBox(height: 8),
          Text(message, style: const TextStyle(color: _careCircleInk)),
          const SizedBox(height: 8),
          Align(
            alignment: Alignment.centerRight,
            child: TextButton.icon(
              onPressed: _loading ? null : _load,
              icon: const Icon(Icons.refresh_rounded),
              label: const Text('Try again'),
            ),
          ),
        ],
      ),
    );
  }

  Widget _panel({required Widget child}) {
    return Material(
      color: Colors.white,
      elevation: 1.5,
      shadowColor: const Color(0x09000000),
      borderRadius: BorderRadius.circular(18),
      child: Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: const Color(0xFFE6EAEC)),
        ),
        child: child,
      ),
    );
  }

  String _statusLabel(String status) => switch (status) {
    'active' => 'Active',
    'pending' => 'Pending',
    'revoked' => 'Revoked',
    _ => status,
  };

  String _formatDate(DateTime date) {
    final local = date.toLocal();
    final y = local.year.toString().padLeft(4, '0');
    final m = local.month.toString().padLeft(2, '0');
    final d = local.day.toString().padLeft(2, '0');
    final h = local.hour.toString().padLeft(2, '0');
    final min = local.minute.toString().padLeft(2, '0');
    return '$d/$m/$y · $h:$min';
  }
}

class _CareCircleSignInRequired implements Exception {
  const _CareCircleSignInRequired();
}
