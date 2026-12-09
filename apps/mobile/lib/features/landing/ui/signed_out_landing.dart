import 'dart:ui';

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
              child: CircularProgressIndicator(color: Color(0xFFF6F6F2)),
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
      labelStyle: const TextStyle(
        color: Color(0xFF121C17),
        fontSize: 13.5,
        fontWeight: FontWeight.w600,
      ),
      filled: true,
      fillColor: const Color(0x5CFFFFFF),
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: Color(0x8CFFFFFF)),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: Color(0xFF0F3D2E), width: 1.6),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF0B1F17),
      body: LifeNestVideoHero(
        child: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(20, 40, 20, 32),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 460),
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(20),
                  child: BackdropFilter(
                    filter: ImageFilter.blur(sigmaX: 6, sigmaY: 6),
                    child: Container(
                      padding: const EdgeInsets.fromLTRB(24, 28, 24, 22),
                      decoration: BoxDecoration(
                        color: const Color(0x4DFBFBF8),
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(color: const Color(0x73FFFFFF)),
                        boxShadow: const [
                          BoxShadow(
                            color: Color(0x260B1F17),
                            blurRadius: 24,
                            offset: Offset(0, 10),
                          ),
                        ],
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          const Row(
                            children: [
                              Icon(
                                Icons.health_and_safety_outlined,
                                size: 16,
                                color: Color(0xFF0F3D2E),
                              ),
                              SizedBox(width: 8),
                              Text(
                                'LIFENEST HEALTHCARE',
                                style: TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w800,
                                  letterSpacing: 1.1,
                                  color: Color(0xFF0F3D2E),
                                  shadows: [
                                    Shadow(
                                      color: Color(0xCCFFFFFF),
                                      blurRadius: 8,
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 14),
                          const Text(
                            'What do you want care to feel like?',
                            style: TextStyle(
                              fontFamily: 'Georgia',
                              fontSize: 30,
                              height: 1.15,
                              fontWeight: FontWeight.w700,
                              color: Color(0xFF121C17),
                              shadows: [
                                Shadow(
                                  color: Color(0xCCFFFFFF),
                                  blurRadius: 10,
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 10),
                          const Text(
                            'Sign in or create an account. Districts are chosen inside.',
                            style: TextStyle(
                              color: Color(0xFF121C17),
                              fontSize: 15,
                              fontWeight: FontWeight.w500,
                              height: 1.4,
                              shadows: [
                                Shadow(
                                  color: Color(0xCCFFFFFF),
                                  blurRadius: 8,
                                ),
                              ],
                            ),
                          ),
                      const SizedBox(height: 22),
                      TextField(
                        controller: _email,
                        keyboardType: TextInputType.emailAddress,
                        style: const TextStyle(color: Color(0xFF121C17)),
                        decoration: _clearField('Email'),
                      ),
                      const SizedBox(height: 12),
                      TextField(
                        controller: _password,
                        obscureText: true,
                        style: const TextStyle(color: Color(0xFF121C17)),
                        decoration: _clearField('Password'),
                      ),
                      if (_creating) ...[
                        const SizedBox(height: 12),
                        TextField(
                          controller: _name,
                          style: const TextStyle(color: Color(0xFF121C17)),
                          decoration: _clearField('Full name'),
                        ),
                        const SizedBox(height: 12),
                        TextField(
                          controller: _phone,
                          keyboardType: TextInputType.phone,
                          style: const TextStyle(color: Color(0xFF121C17)),
                          decoration: _clearField('Phone'),
                        ),
                        const SizedBox(height: 12),
                        TextField(
                          controller: _pin,
                          keyboardType: TextInputType.number,
                          obscureText: true,
                          style: const TextStyle(color: Color(0xFF121C17)),
                          decoration: _clearField('PIN'),
                        ),
                        const SizedBox(height: 12),
                        TextField(
                          controller: _recoveryQuestion,
                          style: const TextStyle(color: Color(0xFF121C17)),
                          decoration: _clearField('Recovery question'),
                        ),
                        const SizedBox(height: 12),
                        TextField(
                          controller: _recoveryAnswer,
                          style: const TextStyle(color: Color(0xFF121C17)),
                          decoration: _clearField('Recovery answer'),
                        ),
                        const SizedBox(height: 12),
                        TextField(
                          controller: _secondRecoveryQuestion,
                          style: const TextStyle(color: Color(0xFF121C17)),
                          decoration: _clearField('Second recovery question'),
                        ),
                        const SizedBox(height: 12),
                        TextField(
                          controller: _secondRecoveryAnswer,
                          style: const TextStyle(color: Color(0xFF121C17)),
                          decoration: _clearField('Second recovery answer'),
                        ),
                      ],
                      if (_error != null) ...[
                        const SizedBox(height: 14),
                        LifeNestStatusMessage(
                          title: 'Sign-in needs another try',
                          body: _error!,
                        ),
                      ],
                      const SizedBox(height: 20),
                      FilledButton(
                        style: FilledButton.styleFrom(
                          backgroundColor: const Color(0xFF0F3D2E),
                          foregroundColor: const Color(0xFFF6F6F2),
                          padding: const EdgeInsets.symmetric(vertical: 15),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(12),
                          ),
                          textStyle: const TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        onPressed: _busy ? null : _submit,
                        child: Text(_creating ? 'Create account' : 'Sign in'),
                      ),
                      const SizedBox(height: 12),
                      Wrap(
                        alignment: WrapAlignment.spaceBetween,
                        spacing: 8,
                        runSpacing: 4,
                        children: [
                          TextButton(
                            style: TextButton.styleFrom(
                              foregroundColor: const Color(0xFF0F3D2E),
                              backgroundColor: const Color(0x5CFFFFFF),
                              padding: const EdgeInsets.symmetric(
                                horizontal: 12,
                                vertical: 8,
                              ),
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
                              foregroundColor: const Color(0xFF121C17),
                              backgroundColor: const Color(0x5CFFFFFF),
                              padding: const EdgeInsets.symmetric(
                                horizontal: 12,
                                vertical: 8,
                              ),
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
                    ],
                  ),
                ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
