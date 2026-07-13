import 'package:flutter/material.dart';

import '../data/user_profile_repository.dart';

/// Captures display name, bio, and safety-consent acknowledgement during
/// onboarding. Backed by UserProfileRepository (GET/PATCH /users/:id) --
/// district selection happens separately in the District Picker (S008).
class ProfileSetupScreen extends StatefulWidget {
  const ProfileSetupScreen({
    super.key,
    required this.repository,
    required this.userId,
  });

  final UserProfileRepository repository;
  final String userId;

  @override
  State<ProfileSetupScreen> createState() => _ProfileSetupScreenState();
}

class _ProfileSetupScreenState extends State<ProfileSetupScreen> {
  bool _loading = true;
  bool _saving = false;
  String? _error;
  UserProfile? _profile;
  bool _saved = false;

  late final TextEditingController _displayNameController;
  late final TextEditingController _bioController;
  bool _safetyConsentAccepted = false;

  @override
  void initState() {
    super.initState();
    _displayNameController = TextEditingController();
    _bioController = TextEditingController();
    _load();
  }

  @override
  void dispose() {
    _displayNameController.dispose();
    _bioController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final profile = await widget.repository.getProfile(widget.userId);
      if (!mounted) return;
      setState(() {
        _profile = profile;
        _displayNameController.text = profile.displayName;
        _bioController.text = profile.bio ?? '';
      });
    } catch (_) {
      if (!mounted) return;
      setState(
        () => _error = 'Could not load your profile. Please try again.',
      );
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _save() async {
    setState(() {
      _saving = true;
      _error = null;
      _saved = false;
    });
    try {
      final profile = await widget.repository.updateProfile(
        widget.userId,
        displayName: _displayNameController.text.trim(),
        bio: _bioController.text.trim(),
        safetyConsentAccepted: _safetyConsentAccepted,
      );
      if (!mounted) return;
      setState(() {
        _profile = profile;
        _saved = true;
      });
    } catch (_) {
      if (!mounted) return;
      setState(
        () => _error = 'Could not save your profile. Please try again.',
      );
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Profile setup')),
      body: SafeArea(
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : _error != null && _profile == null
                ? _ErrorState(message: _error!, onRetry: _load)
                : ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      TextField(
                        controller: _displayNameController,
                        decoration: const InputDecoration(
                          labelText: 'Display name',
                          border: OutlineInputBorder(),
                        ),
                      ),
                      const SizedBox(height: 16),
                      TextField(
                        controller: _bioController,
                        maxLines: 3,
                        decoration: const InputDecoration(
                          labelText: 'Bio',
                          border: OutlineInputBorder(),
                        ),
                      ),
                      const SizedBox(height: 16),
                      CheckboxListTile(
                        contentPadding: EdgeInsets.zero,
                        controlAffinity: ListTileControlAffinity.leading,
                        value: _safetyConsentAccepted,
                        onChanged: (value) => setState(
                          () => _safetyConsentAccepted = value ?? false,
                        ),
                        title: const Text('I accept the community safety guidelines'),
                      ),
                      const SizedBox(height: 8),
                      if (_saved)
                        const Padding(
                          padding: EdgeInsets.only(bottom: 12),
                          child: Text(
                            'Profile saved.',
                            style: TextStyle(color: Color(0xFF1F6E43)),
                          ),
                        ),
                      if (_error != null) ...[
                        Text(_error!, style: const TextStyle(color: Color(0xFFB91C1C))),
                        const SizedBox(height: 12),
                      ],
                      SizedBox(
                        width: double.infinity,
                        child: FilledButton(
                          onPressed: _saving ? null : _save,
                          child: _saving
                              ? const SizedBox(
                                  width: 20,
                                  height: 20,
                                  child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                                )
                              : const Text('Finish profile'),
                        ),
                      ),
                    ],
                  ),
      ),
    );
  }
}

class _ErrorState extends StatelessWidget {
  const _ErrorState({required this.message, required this.onRetry});

  final String message;
  final Future<void> Function() onRetry;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(message, style: const TextStyle(color: Color(0xFFB91C1C))),
          const SizedBox(height: 12),
          TextButton(onPressed: () => onRetry(), child: const Text('Retry')),
        ],
      ),
    );
  }
}
