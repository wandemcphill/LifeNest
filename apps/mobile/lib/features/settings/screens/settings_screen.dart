import 'package:flutter/material.dart';

import '../../../core/widgets/lifenest_primitives.dart';
import '../../auth/auth.dart';
import '../../consultations/data/clinical_data_governance_repository.dart';
import '../../consultations/ui/data_governance_requests_screen.dart';

enum LifeNestSettingsMode {
  home,
  privacyConsent,
}

class LifeNestSettingsScreen extends StatefulWidget {
  const LifeNestSettingsScreen({
    super.key,
    required this.controller,
    this.mode = LifeNestSettingsMode.home,
    this.onSignedOut,
    this.dataGovernanceRepository,
  });

  final LifeNestAuthSessionController controller;
  final LifeNestSettingsMode mode;
  final VoidCallback? onSignedOut;
  // Optional so existing/test callers that don't pass one keep working —
  // the "Your data" shortcut simply doesn't render without it.
  final ClinicalDataGovernanceRepository? dataGovernanceRepository;

  @override
  State<LifeNestSettingsScreen> createState() => _LifeNestSettingsScreenState();
}

class _LifeNestSettingsScreenState extends State<LifeNestSettingsScreen> {
  bool _loading = true;
  bool _saving = false;
  String? _error;
  String? _message;
  LifeNestAuthSession? _session;
  List<LifeNestTrustedDevice> _trustedDevices = const <LifeNestTrustedDevice>[];
  bool _biometricEnabled = false;
  bool _shareProfile = true;
  bool _shareWellness = false;
  bool _readReceipts = true;

  @override
  void initState() {
    super.initState();
    _loadState();
  }

  Future<void> _loadState() async {
    try {
      final session = await widget.controller.sessionStore.read();
      final devices = await widget.controller.repository.listTrustedDevices();
      if (!mounted) {
        return;
      }

      setState(() {
        _session = session;
        _trustedDevices = devices;
        _biometricEnabled = session?.session.biometricEnabled ?? false;
        _loading = false;
      });
    } catch (error) {
      if (!mounted) {
        return;
      }

      setState(() {
        _error = _messageForError(error);
        _loading = false;
      });
    }
  }

  Future<void> _updateBiometric(bool enabled) async {
    setState(() {
      _saving = true;
      _error = null;
      _message = null;
    });

    try {
      final success = await widget.controller.setBiometricQuickUnlock(
        enabled: enabled,
      );
      if (!mounted) {
        return;
      }

      setState(() {
        _saving = false;
        _biometricEnabled = success ? enabled : _biometricEnabled;
        _message = success
            ? (enabled
                  ? 'Biometric quick unlock is now enabled for this device.'
                  : 'Biometric quick unlock is now disabled for this device.')
            : 'Biometric unlock is not available on this device.';
      });
    } catch (error) {
      if (!mounted) {
        return;
      }

      setState(() {
        _saving = false;
        _error = _messageForError(error);
      });
    }
  }

  Future<void> _revokeDevice(LifeNestTrustedDevice device) async {
    setState(() {
      _saving = true;
      _error = null;
      _message = null;
    });

    try {
      await widget.controller.repository.revokeTrustedDevice(device.id);
      await _loadState();
      if (!mounted) {
        return;
      }
      setState(() {
        _saving = false;
        _message = 'Trusted device revoked.';
      });
    } catch (error) {
      if (!mounted) {
        return;
      }
      setState(() {
        _saving = false;
        _error = _messageForError(error);
      });
    }
  }

  Future<void> _signOut() async {
    setState(() {
      _saving = true;
      _error = null;
      _message = null;
    });

    try {
      await widget.controller.logout();
      if (!mounted) {
        return;
      }

      widget.onSignedOut?.call();
      if (widget.onSignedOut == null) {
        Navigator.of(context).pushNamedAndRemoveUntil(
          '/auth/welcome',
          (route) => false,
        );
      }
    } catch (error) {
      if (!mounted) {
        return;
      }
      setState(() {
        _saving = false;
        _error = _messageForError(error);
      });
    }
  }

  void _openDataRequests() {
    final repository = widget.dataGovernanceRepository;
    final session = _session;
    if (repository == null || session == null) {
      return;
    }
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        settings: const RouteSettings(name: '/settings/data-requests'),
        builder: (_) => DataGovernanceRequestsScreen(
          repository: repository,
          patientId: session.user.id,
        ),
      ),
    );
  }

  String _titleForMode() {
    return switch (widget.mode) {
      LifeNestSettingsMode.home => 'Settings',
      LifeNestSettingsMode.privacyConsent => 'Privacy and consent',
    };
  }

  String _bodyForMode() {
    return switch (widget.mode) {
      LifeNestSettingsMode.home =>
        'Account controls, trusted devices, and privacy shortcuts stay visible here.',
      LifeNestSettingsMode.privacyConsent =>
        'Privacy and consent controls stay local-first, with explicit device trust and sharing choices.',
    };
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF6F7F4),
      appBar: AppBar(
        title: Text(_titleForMode()),
        backgroundColor: const Color(0xFFF6F7F4),
        foregroundColor: const Color(0xFF17211B),
      ),
      body: SafeArea(
        child: ListView(
          key: const ValueKey('settings-scroll-view'),
          padding: const EdgeInsets.fromLTRB(18, 18, 18, 32),
          children: [
            LifeNestSurfaceCard(
              backgroundColor: const Color(0xFFF8FAF6),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    _titleForMode(),
                    style: const TextStyle(
                      fontSize: 26,
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(_bodyForMode()),
                ],
              ),
            ),
            const SizedBox(height: 16),
            if (_error != null)
              LifeNestStatePanel.error(
                title: 'Settings issue',
                body: _error!,
              ),
            if (_message != null) ...[
              const SizedBox(height: 12),
              LifeNestStatePanel.empty(
                title: 'Settings updated',
                body: _message!,
              ),
            ],
            if (_loading)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 24),
                child: LinearProgressIndicator(minHeight: 3),
              )
            else ...[
              const SizedBox(height: 16),
              _SessionSummaryCard(session: _session),
              const SizedBox(height: 16),
              _PrivacySwitchCard(
                biometricEnabled: _biometricEnabled,
                shareProfile: _shareProfile,
                shareWellness: _shareWellness,
                readReceipts: _readReceipts,
                saving: _saving,
                onBiometricChanged: _updateBiometric,
                onShareProfileChanged: (value) {
                  setState(() => _shareProfile = value);
                },
                onShareWellnessChanged: (value) {
                  setState(() => _shareWellness = value);
                },
                onReadReceiptsChanged: (value) {
                  setState(() => _readReceipts = value);
                },
              ),
              if (widget.dataGovernanceRepository != null && _session != null) ...[
                const SizedBox(height: 16),
                _DataRequestsCard(onOpen: _openDataRequests),
              ],
              const SizedBox(height: 16),
              _TrustedDevicesCard(
                devices: _trustedDevices,
                saving: _saving,
                onRevoke: _revokeDevice,
              ),
              const SizedBox(height: 16),
              _ShortcutCard(
                title: 'Privacy shortcuts',
                body:
                    'Move between the local settings home, privacy consent, and guardian consent surfaces.',
                actions: [
                  _ShortcutAction(
                    label: 'Settings home',
                    route: '/settings',
                    icon: Icons.settings_outlined,
                  ),
                  _ShortcutAction(
                    label: 'Privacy consent',
                    route: '/settings/privacy-consent',
                    icon: Icons.privacy_tip_outlined,
                  ),
                  _ShortcutAction(
                    label: 'Guardian consent',
                    route: '/settings/parent-guardian-consent',
                    icon: Icons.family_restroom_outlined,
                  ),
                ],
              ),
              const SizedBox(height: 16),
              FilledButton.tonalIcon(
                onPressed: _saving ? null : _signOut,
                icon: const Icon(Icons.logout_rounded),
                label: const Text('Sign out'),
              ),
            ],
          ],
        ),
      ),
    );
  }

  String _messageForError(Object error) {
    if (error is Exception) {
      return error.toString().replaceFirst('Exception: ', '');
    }
    return 'Settings could not be updated right now.';
  }
}

class _SessionSummaryCard extends StatelessWidget {
  const _SessionSummaryCard({required this.session});

  final LifeNestAuthSession? session;

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Account summary',
            style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
          ),
          const SizedBox(height: 10),
          if (session == null)
            const Text("You're not signed in yet.")
          else ...[
            Text(
              session!.user.fullName,
              style: const TextStyle(fontWeight: FontWeight.w800),
            ),
            Text(session!.user.email),
            const SizedBox(height: 8),
            Text('Account type: ${switch (session!.user.role) {
              'creator' => 'Creator',
              'doctor' => 'Verified doctor',
              'pharmacist' => 'Pharmacy partner',
              'admin' || 'moderator' => 'LifeNest team',
              _ => 'Member',
            }}'),
            Text('Status: ${switch (session!.user.trustState) {
              'suspicious_restricted' => 'Restricted',
              'recovery_locked' => 'Locked',
              'disabled' => 'Disabled',
              _ => 'Active',
            }}'),
            Text(
              'Biometric unlock: ${session!.session.biometricEnabled ? 'On' : 'Off'}',
            ),
          ],
        ],
      ),
    );
  }
}

class _PrivacySwitchCard extends StatelessWidget {
  const _PrivacySwitchCard({
    required this.biometricEnabled,
    required this.shareProfile,
    required this.shareWellness,
    required this.readReceipts,
    required this.saving,
    required this.onBiometricChanged,
    required this.onShareProfileChanged,
    required this.onShareWellnessChanged,
    required this.onReadReceiptsChanged,
  });

  final bool biometricEnabled;
  final bool shareProfile;
  final bool shareWellness;
  final bool readReceipts;
  final bool saving;
  final ValueChanged<bool> onBiometricChanged;
  final ValueChanged<bool> onShareProfileChanged;
  final ValueChanged<bool> onShareWellnessChanged;
  final ValueChanged<bool> onReadReceiptsChanged;

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Privacy and consent',
            style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
          ),
          const SizedBox(height: 10),
          SwitchListTile.adaptive(
            key: const ValueKey('settings-biometric-quick-unlock'),
            contentPadding: EdgeInsets.zero,
            value: biometricEnabled,
            onChanged: saving ? null : onBiometricChanged,
            title: const Text('Biometric quick unlock'),
            subtitle: const Text('Allows a trusted device to resume the session faster.'),
          ),
          SwitchListTile.adaptive(
            contentPadding: EdgeInsets.zero,
            value: shareProfile,
            onChanged: saving ? null : onShareProfileChanged,
            title: const Text('Profile discoverability'),
            subtitle: const Text('Controls whether your profile appears in search and discovery.'),
          ),
          SwitchListTile.adaptive(
            contentPadding: EdgeInsets.zero,
            value: shareWellness,
            onChanged: saving ? null : onShareWellnessChanged,
            title: const Text('Wellness sharing'),
            subtitle: const Text('Controls how much of your wellness activity is shared with the community.'),
          ),
          SwitchListTile.adaptive(
            contentPadding: EdgeInsets.zero,
            value: readReceipts,
            onChanged: saving ? null : onReadReceiptsChanged,
            title: const Text('Message read receipts'),
            subtitle: const Text('Lets contacts know when messages are read.'),
          ),
        ],
      ),
    );
  }
}

class _TrustedDevicesCard extends StatelessWidget {
  const _TrustedDevicesCard({
    required this.devices,
    required this.saving,
    required this.onRevoke,
  });

  final List<LifeNestTrustedDevice> devices;
  final bool saving;
  final ValueChanged<LifeNestTrustedDevice> onRevoke;

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      key: const ValueKey('trusted-devices-card'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Trusted devices',
            style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
          ),
          const SizedBox(height: 10),
          if (devices.isEmpty)
            const Text('No trusted devices are stored yet.')
          else
            for (final device in devices) ...[
              _TrustedDeviceRow(
                device: device,
                saving: saving,
                onRevoke: onRevoke,
              ),
              const SizedBox(height: 10),
            ],
        ],
      ),
    );
  }
}

class _TrustedDeviceRow extends StatelessWidget {
  const _TrustedDeviceRow({
    required this.device,
    required this.saving,
    required this.onRevoke,
  });

  final LifeNestTrustedDevice device;
  final bool saving;
  final ValueChanged<LifeNestTrustedDevice> onRevoke;

  @override
  Widget build(BuildContext context) {
    final displayName = device.os ?? 'Trusted device';
    return LifeNestSurfaceCard(
      backgroundColor: const Color(0xFFF8FAF6),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(displayName, style: const TextStyle(fontWeight: FontWeight.w900)),
          const SizedBox(height: 6),
          Text('Status: ${switch (device.trustState) {
            'suspicious_restricted' => 'Restricted',
            'recovery_locked' => 'Locked',
            'disabled' => 'Disabled',
            _ => 'Trusted',
          }}'),
          Text('Last active: ${device.lastSeenAt}'),
          if (device.ipRegion != null) Text('Region: ${device.ipRegion}'),
          if (device.appVersion != null) Text('App version: ${device.appVersion}'),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              if (device.biometricEnabled)
                const LifeNestStatusBadge(
                  label: 'Biometric enabled',
                  icon: Icons.fingerprint_rounded,
                  color: Color(0xFF0F766E),
                ),
              if (device.trusted)
                const LifeNestStatusBadge(
                  label: 'Trusted',
                  icon: Icons.verified_rounded,
                  color: Color(0xFF1A5F7A),
                ),
              if (device.revokedAt != null)
                const LifeNestStatusBadge(
                  label: 'Revoked',
                  icon: Icons.block_outlined,
                  color: Color(0xFF991B1B),
                ),
            ],
          ),
          const SizedBox(height: 8),
          TextButton.icon(
            key: ValueKey('revoke-device-${device.id}'),
            onPressed: saving ? null : () => onRevoke(device),
            icon: const Icon(Icons.logout_outlined),
            label: const Text('Revoke'),
          ),
        ],
      ),
    );
  }
}

class _DataRequestsCard extends StatelessWidget {
  const _DataRequestsCard({required this.onOpen});

  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Your data',
            style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
          ),
          const SizedBox(height: 8),
          const Text(
            'Request a copy of your clinical record, or request it be deleted.',
          ),
          const SizedBox(height: 12),
          FilledButton.tonalIcon(
            key: const ValueKey('open-data-requests'),
            onPressed: onOpen,
            icon: const Icon(Icons.folder_shared_outlined),
            label: const Text('Manage your data requests'),
          ),
        ],
      ),
    );
  }
}

class _ShortcutCard extends StatelessWidget {
  const _ShortcutCard({
    required this.title,
    required this.body,
    required this.actions,
  });

  final String title;
  final String body;
  final List<_ShortcutAction> actions;

  @override
  Widget build(BuildContext context) {
    return LifeNestSurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
          ),
          const SizedBox(height: 8),
          Text(body),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final action in actions)
                FilledButton.tonalIcon(
                  onPressed: () => Navigator.of(context).pushNamed(action.route),
                  icon: Icon(action.icon),
                  label: Text(action.label),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

class _ShortcutAction {
  const _ShortcutAction({
    required this.label,
    required this.route,
    required this.icon,
  });

  final String label;
  final String route;
  final IconData icon;
}
