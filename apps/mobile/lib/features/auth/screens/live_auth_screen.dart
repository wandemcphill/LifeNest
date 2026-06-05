import 'dart:io';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../data/auth_repository.dart';
import '../data/auth_session_controller.dart';

enum LiveAuthMode { signIn, createAccount }

class LiveAuthScreen extends StatefulWidget {
  const LiveAuthScreen({
    super.key,
    required this.controller,
    this.initialMode = LiveAuthMode.signIn,
  });

  final LifeNestAuthSessionController controller;
  final LiveAuthMode initialMode;

  @override
  State<LiveAuthScreen> createState() => _LiveAuthScreenState();
}

class _LiveAuthScreenState extends State<LiveAuthScreen> {
  late LiveAuthMode _mode = widget.initialMode;
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _phone = TextEditingController();
  final _password = TextEditingController();
  final _pin = TextEditingController();
  bool _busy = false;
  String? _error;

  bool get _creating => _mode == LiveAuthMode.createAccount;

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _phone.dispose();
    _password.dispose();
    _pin.dispose();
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
                recoveryQuestions: const [
                  LifeNestRecoveryQuestionSetup(
                    question: 'LifeNest recovery question',
                    answer: 'configured during mobile account creation',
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
      if (!mounted) {
        return;
      }
      context.go('/wallet?accountId=${Uri.encodeComponent(session.user.id)}');
    } on SocketException {
      _fail('Network unavailable. Check your connection and try again.');
    } catch (error) {
      _fail('Account request failed. ${error.toString()}');
    }
  }

  void _fail(String message) {
    if (!mounted) {
      return;
    }
    setState(() {
      _busy = false;
      _error = message;
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('LifeNest account')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(24),
          children: [
            SegmentedButton<LiveAuthMode>(
              selected: {_mode},
              segments: const [
                ButtonSegment(
                  value: LiveAuthMode.signIn,
                  label: Text('Sign in'),
                  icon: Icon(Icons.login_outlined),
                ),
                ButtonSegment(
                  value: LiveAuthMode.createAccount,
                  label: Text('Create'),
                  icon: Icon(Icons.person_add_alt_1_outlined),
                ),
              ],
              onSelectionChanged: _busy
                  ? null
                  : (value) => setState(() => _mode = value.first),
            ),
            const SizedBox(height: 20),
            if (_creating) ...[
              TextField(
                controller: _name,
                enabled: !_busy,
                decoration: const InputDecoration(labelText: 'Full name'),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _phone,
                enabled: !_busy,
                decoration: const InputDecoration(labelText: 'Phone number'),
              ),
              const SizedBox(height: 12),
            ],
            TextField(
              controller: _email,
              enabled: !_busy,
              keyboardType: TextInputType.emailAddress,
              decoration: const InputDecoration(labelText: 'Email'),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _password,
              enabled: !_busy,
              obscureText: true,
              decoration: const InputDecoration(labelText: 'Password'),
            ),
            if (_creating) ...[
              const SizedBox(height: 12),
              TextField(
                controller: _pin,
                enabled: !_busy,
                obscureText: true,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(labelText: 'Security PIN'),
              ),
            ],
            if (_error != null) ...[
              const SizedBox(height: 16),
              _Panel(
                icon: Icons.error_outline,
                title: 'Account issue',
                body: _error!,
              ),
            ],
            const SizedBox(height: 20),
            FilledButton.icon(
              onPressed: _busy ? null : _submit,
              icon: _busy
                  ? const SizedBox.square(
                      dimension: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Icon(Icons.verified_user_outlined),
              label: Text(_creating ? 'Create account' : 'Sign in'),
            ),
          ],
        ),
      ),
    );
  }
}

class _Panel extends StatelessWidget {
  const _Panel({required this.icon, required this.title, required this.body});
  final IconData icon;
  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: const Color(0xFFFFF7ED),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Row(
          children: [
            Icon(icon),
            const SizedBox(width: 10),
            Expanded(child: Text('$title\n$body')),
          ],
        ),
      ),
    );
  }
}
