import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/storage/storage.dart';
import '../../../core/widgets/lifenest_primitives.dart';
import '../data/member_profile_repository.dart';
import '../data/profile_storage_repository.dart';

const _paper = Color(0xFFF6F6F2);
const _ink = Color(0xFF18181B);

class ProfileSetupScreen extends StatefulWidget {
  const ProfileSetupScreen({
    super.key,
    this.profileRepository,
    this.storageRepository,
    this.userId,
    this.photoFile,
  });

  final MemberProfileRepository? profileRepository;
  final ProfileStorageRepository? storageRepository;
  final String? userId;
  final StorageUploadFile? photoFile;

  @override
  State<ProfileSetupScreen> createState() => _ProfileSetupScreenState();
}

class _ProfileSetupScreenState extends State<ProfileSetupScreen> {
  final _name = TextEditingController();
  final _bio = TextEditingController();
  bool _loading = true;
  bool _saving = false;
  String? _statusTitle;
  String? _statusBody;
  bool _unavailable = false;

  @override
  void initState() {
    super.initState();
    final repository = widget.profileRepository;
    final userId = _userId;
    if (repository == null || userId == null) {
      _loading = false;
      _unavailable = true;
      _statusTitle = 'Profile setup unavailable';
      _statusBody = repository == null
          ? 'Profile details are not connected on this screen.'
          : 'Profile setup needs a signed-in member.';
      return;
    }
    _load(repository, userId);
  }

  @override
  void dispose() {
    _name.dispose();
    _bio.dispose();
    super.dispose();
  }

  String? get _userId {
    final userId = widget.userId?.trim() ?? '';
    return userId.isEmpty ? null : userId;
  }

  Future<void> _load(MemberProfileRepository repository, String userId) async {
    try {
      final profile = await repository.getProfile(userId);
      if (!mounted) {
        return;
      }
      _name.text = profile.displayName;
      _bio.text = profile.bio ?? '';
      setState(() {
        _loading = false;
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() {
        _loading = false;
        _unavailable = true;
        _statusTitle = 'Profile setup unavailable';
        _statusBody = 'The member profile could not be loaded.';
      });
    }
  }

  Future<void> _save() async {
    final repository = widget.profileRepository;
    final userId = _userId;
    if (repository == null || userId == null || _saving) {
      return;
    }

    final name = _name.text.trim();
    if (name.isEmpty) {
      setState(() {
        _statusTitle = 'Profile setup';
        _statusBody = 'Enter a display name.';
      });
      return;
    }

    setState(() {
      _saving = true;
      _statusTitle = null;
      _statusBody = null;
    });

    try {
      final profile = await repository.updateProfile(
        userId,
        displayName: name,
        bio: _bio.text.trim(),
      );
      final photo = widget.photoFile;
      final storage = widget.storageRepository;
      String? avatarUrl;
      if (photo != null && storage != null) {
        final uploaded = await storage.uploadProfilePhoto(
          userId: userId,
          file: photo,
        );
        avatarUrl = uploaded.avatarUrl;
      }
      if (!mounted) {
        return;
      }
      setState(() {
        _statusTitle = 'Profile saved';
        _statusBody = avatarUrl == null
            ? profile.displayName
            : '${profile.displayName}. Photo stored.';
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() {
        _statusTitle = 'Profile setup unavailable';
        _statusBody = 'The profile could not be saved.';
      });
    } finally {
      if (mounted) {
        setState(() {
          _saving = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: _paper,
      body: DefaultTextStyle.merge(
        style: const TextStyle(color: _ink),
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : ListView(
                padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
                children: [
                  const LifeNestPageHeader(
                    title: 'Profile setup',
                    line: 'Display name and a short bio for this member.',
                  ),
                  const SizedBox(height: 16),
                  if (_unavailable)
                    LifeNestStatusMessage(
                      title: _statusTitle ?? 'Profile setup unavailable',
                      body:
                          _statusBody ??
                          'Profile setup needs a signed-in member.',
                    )
                  else ...[
                    TextField(
                      key: const ValueKey('profile-setup-name'),
                      controller: _name,
                      style: const TextStyle(color: _ink),
                      decoration: const InputDecoration(
                        labelText: 'Display name',
                        labelStyle: TextStyle(color: _ink),
                      ),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      key: const ValueKey('profile-setup-bio'),
                      controller: _bio,
                      style: const TextStyle(color: _ink),
                      decoration: const InputDecoration(
                        labelText: 'Bio',
                        labelStyle: TextStyle(color: _ink),
                      ),
                    ),
                    const SizedBox(height: 12),
                    const Text(
                      'A profile photo is stored only when a file is already attached. This screen does not pick one from the device.',
                    ),
                    if (_statusTitle != null && _statusBody != null) ...[
                      const SizedBox(height: 12),
                      LifeNestStatusMessage(
                        title: _statusTitle!,
                        body: _statusBody!,
                      ),
                    ],
                    const SizedBox(height: 16),
                    LifeNestButton(
                      key: const ValueKey('profile-setup-save'),
                      label: _saving ? 'Saving…' : 'Save profile',
                      icon: Icons.save_outlined,
                      loading: _saving,
                      onPressed: _saving ? null : _save,
                    ),
                  ],
                ],
              ),
      ),
    );
  }
}
