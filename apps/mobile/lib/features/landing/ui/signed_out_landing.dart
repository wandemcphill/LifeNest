import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';

import 'lifenest_video_hero.dart';
import '../../auth/data/auth_repository.dart';
import '../../auth/data/auth_session_controller.dart';
import '../../../core/providers/lifenest_providers.dart';
import '../../../navigation/app_shell.dart';

String? _memberAccountId(String? raw) {
  final id = raw?.trim() ?? '';
  if (id.isEmpty || id == 'demo-user' || id == 'preview-user') {
    return null;
  }
  return id;
}

class LifeNestEntryGate extends StatefulWidget {
  const LifeNestEntryGate({
    super.key,
    required this.providers,
    this.notificationUserId = '',
    this.startSignedIn = false,
  });

  final LifeNestProviders providers;
  final String notificationUserId;
  final bool startSignedIn;

  @override
  State<LifeNestEntryGate> createState() => _LifeNestEntryGateState();
}

class _LifeNestEntryGateState extends State<LifeNestEntryGate> {
  LifeNestAuthSession? _session;
  late final Future<void> _bootstrap;

  @override
  void initState() {
    super.initState();
    _bootstrap = _restoreSession();
  }

  Future<void> _restoreSession() async {
    if (widget.startSignedIn) {
      return;
    }
    final controller = widget.providers.read(
      widget.providers.authSessionController,
    );
    final restored = await controller.restore();
    if (!mounted) return;
    setState(() {
      _session = restored;
    });
  }

  Future<void> _handleSignedIn(LifeNestAuthSession session) async {
    final controller = widget.providers.read(
      widget.providers.authSessionController,
    );
    await controller.applySession(session);
    if (!mounted) return;
    setState(() {
      _session = session;
    });
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<void>(
      future: _bootstrap,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Scaffold(
            backgroundColor: Color(0xFF14120F),
            body: Center(
              child: CircularProgressIndicator(color: Color(0xFFF6F4F0)),
            ),
          );
        }

        final session = _session;
        if (widget.startSignedIn || session != null) {
          final previewOnly = widget.startSignedIn && session == null;
          final hinted = widget.notificationUserId.trim();
          final sessionId = _memberAccountId(session?.user.id);
          final hintedMember = _memberAccountId(hinted);
          final accountId = sessionId ?? (previewOnly ? hintedMember : null);
          final notificationUserId =
              sessionId ??
              (previewOnly
                  ? (hinted.isEmpty ? 'preview-user' : hinted)
                  : (hintedMember ?? ''));
          return AppShell(
            providers: widget.providers,
            notificationUserId: notificationUserId,
            accountId: accountId,
            accountName: session?.user.fullName,
            initialDistrict: session == null ? DistrictRegistry.vively : null,
            startSignedIn: previewOnly,
          );
        }

        return SignedOutLanding(
          controller: widget.providers.read(
            widget.providers.authSessionController,
          ),
          onSignedIn: _handleSignedIn,
        );
      },
    );
  }
}

class SignedOutLanding extends StatefulWidget {
  const SignedOutLanding({
    super.key,
    required this.controller,
    required this.onSignedIn,
    @Deprecated('Use controller instead') this.repository,
  });

  final LifeNestAuthSessionController controller;
  final ValueChanged<LifeNestAuthSession> onSignedIn;
  final LifeNestAuthRepository? repository;

  @override
  State<SignedOutLanding> createState() => _SignedOutLandingState();
}

class _SignedOutLandingState extends State<SignedOutLanding> {
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _pin = TextEditingController();
  final _recoveryQuestion = TextEditingController(text: 'First school');
  final _recoveryAnswer = TextEditingController();
  final _secondRecoveryQuestion = TextEditingController();
  final _secondRecoveryAnswer = TextEditingController();
  bool _creating = false;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    _name.dispose();
    _phone.dispose();
    _pin.dispose();
    _recoveryQuestion.dispose();
    _recoveryAnswer.dispose();
    _secondRecoveryQuestion.dispose();
    _secondRecoveryAnswer.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final session = _creating
          ? await widget.controller.register(
              LifeNestRegisterRequest(
                email: _email.text.trim(),
                password: _password.text,
                phoneNumber: _phone.text.trim(),
                pin: _pin.text.trim(),
                fullName: _name.text.trim(),
                recoveryQuestions: [
                  LifeNestRecoveryQuestionSetup(
                    question: _recoveryQuestion.text.trim(),
                    answer: _recoveryAnswer.text,
                  ),
                  LifeNestRecoveryQuestionSetup(
                    question: _secondRecoveryQuestion.text.trim(),
                    answer: _secondRecoveryAnswer.text,
                  ),
                ],
              ),
            )
          : await widget.controller.login(
              LifeNestLoginRequest(
                email: _email.text.trim(),
                password: _password.text,
              ),
            );
      widget.onSignedIn(session);
    } catch (error) {
      setState(() {
        _error = error.toString();
      });
    } finally {
      if (mounted) {
        setState(() {
          _busy = false;
        });
      }
    }
  }

  InputDecoration _clearField(String label) {
    return InputDecoration(
      labelText: label,
      labelStyle: const TextStyle(color: Color(0xFF18181B)),
      filled: true,
      fillColor: const Color(0x66FFFFFF),
      enabledBorder: const UnderlineInputBorder(
        borderSide: BorderSide(color: Color(0xFF71717A)),
      ),
      focusedBorder: const UnderlineInputBorder(
        borderSide: BorderSide(color: Color(0xFF18181B)),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF14120F),
      body: LifeNestVideoHero(
        child: SafeArea(
          child: ListView(
            padding: const EdgeInsets.fromLTRB(24, 72, 24, 32),
            children: [
              Container(
                padding: const EdgeInsets.fromLTRB(20, 20, 20, 12),
                decoration: BoxDecoration(
                  color: const Color(0x47F6F4F0),
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'What do you want care to feel like?',
                      style: TextStyle(
                        fontFamily: 'Georgia',
                        fontSize: 32,
                        height: 1.15,
                        fontWeight: FontWeight.w700,
                        color: Color(0xFF18181B),
                        shadows: [
                          Shadow(color: Color(0xE6F6F4F0), blurRadius: 12),
                        ],
                      ),
                    ),
                    const SizedBox(height: 12),
                    const Text(
                      'Sign in or create an account. Districts are chosen inside.',
                      style: TextStyle(
                        color: Color(0xFF18181B),
                        fontSize: 16,
                        shadows: [
                          Shadow(color: Color(0xE6F6F4F0), blurRadius: 8),
                        ],
                      ),
                    ),
                    const SizedBox(height: 24),
                    TextField(
                      controller: _email,
                      style: const TextStyle(color: Color(0xFF18181B)),
                      decoration: _clearField('Email'),
                    ),
                    TextField(
                      controller: _password,
                      obscureText: true,
                      style: const TextStyle(color: Color(0xFF18181B)),
                      decoration: _clearField('Password'),
                    ),
                    if (_creating) ...[
                      TextField(
                        controller: _name,
                        style: const TextStyle(color: Color(0xFF18181B)),
                        decoration: _clearField('Full name'),
                      ),
                      TextField(
                        controller: _phone,
                        style: const TextStyle(color: Color(0xFF18181B)),
                        decoration: _clearField('Phone'),
                      ),
                      TextField(
                        controller: _pin,
                        style: const TextStyle(color: Color(0xFF18181B)),
                        decoration: _clearField('PIN'),
                      ),
                      TextField(
                        controller: _recoveryQuestion,
                        style: const TextStyle(color: Color(0xFF18181B)),
                        decoration: _clearField('Recovery question'),
                      ),
                      TextField(
                        controller: _recoveryAnswer,
                        style: const TextStyle(color: Color(0xFF18181B)),
                        decoration: _clearField('Recovery answer'),
                      ),
                      TextField(
                        controller: _secondRecoveryQuestion,
                        style: const TextStyle(color: Color(0xFF18181B)),
                        decoration: _clearField('Second recovery question'),
                      ),
                      TextField(
                        controller: _secondRecoveryAnswer,
                        style: const TextStyle(color: Color(0xFF18181B)),
                        decoration: _clearField('Second recovery answer'),
                      ),
                    ],
                    if (_error != null) ...[
                      const SizedBox(height: 12),
                      LifeNestStatusMessage(
                        title: 'Sign-in needs another try',
                        body: _error!,
                      ),
                    ],
                    const SizedBox(height: 16),
                    FilledButton(
                      style: FilledButton.styleFrom(
                        backgroundColor: const Color(0xFF9D174D),
                        foregroundColor: const Color(0xFFF6F4F0),
                      ),
                      onPressed: _busy ? null : _submit,
                      child: Text(_creating ? 'Create account' : 'Sign in'),
                    ),
                    TextButton(
                      style: TextButton.styleFrom(
                        foregroundColor: const Color(0xFF18181B),
                        backgroundColor: const Color(0x66FFFFFF),
                      ),
                      onPressed: _busy
                          ? null
                          : () => setState(() {
                              _creating = !_creating;
                              _error = null;
                            }),
                      child: Text(
                        _creating
                            ? 'I already have an account'
                            : 'Create account',
                      ),
                    ),
                    TextButton(
                      style: TextButton.styleFrom(
                        foregroundColor: const Color(0xFF18181B),
                        backgroundColor: const Color(0x66FFFFFF),
                      ),
                      onPressed: _busy
                          ? null
                          : () => Navigator.of(
                              context,
                            ).pushNamed('/auth/password-recovery'),
                      child: const Text('Password recovery'),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
