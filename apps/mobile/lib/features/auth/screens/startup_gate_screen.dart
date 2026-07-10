import 'package:flutter/material.dart';

import '../../../core/providers/lifenest_providers.dart';
import '../../../core/widgets/lifenest_primitives.dart';
import '../../../navigation/app_shell.dart';
import '../data/auth_repository.dart';
import 'auth_flow_screen.dart';

class LifeNestStartupGate extends StatefulWidget {
  const LifeNestStartupGate({
    super.key,
    required this.providers,
    this.notificationUserId = 'demo-user',
  });

  final LifeNestProviders providers;
  final String notificationUserId;

  @override
  State<LifeNestStartupGate> createState() => _LifeNestStartupGateState();
}

class _LifeNestStartupGateState extends State<LifeNestStartupGate> {
  bool _loading = true;
  bool _restoredSession = false;
  String? _currentUserId;
  LifeNestAuthFlowMode _authMode = LifeNestAuthFlowMode.welcome;
  String? _error;

  @override
  void initState() {
    super.initState();
    _restoreSession();
  }

  Future<void> _restoreSession() async {
    try {
      final session =
          await widget.providers.authSessionController.read().restore();
      if (!mounted) {
        return;
      }

      if (session != null) {
        await widget.providers.connectRealtimeSession();
      } else {
        await widget.providers.clearRealtimeSession();
      }

      widget.providers.currentUserId = session?.user.id;
      setState(() {
        _restoredSession = session != null;
        _currentUserId = session?.user.id;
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

  void _handleOpenRoute(String route) {
    setState(() {
      _authMode = switch (route) {
        '/auth/sign-in' => LifeNestAuthFlowMode.signIn,
        '/auth/create-account' => LifeNestAuthFlowMode.createAccount,
        '/auth/verify-contact' => LifeNestAuthFlowMode.verifyContact,
        '/auth/password-recovery' => LifeNestAuthFlowMode.passwordRecovery,
        _ => LifeNestAuthFlowMode.welcome,
      };
    });
  }

  Future<void> _handleAuthenticated(LifeNestAuthSession session) async {
    await widget.providers.connectRealtimeSession();
    if (!mounted) {
      return;
    }

    widget.providers.currentUserId = session.user.id;
    setState(() {
      _restoredSession = true;
      _currentUserId = session.user.id;
    });
  }

  Future<void> _handleSignedOut() async {
    await widget.providers.clearRealtimeSession();
    if (!mounted) {
      return;
    }

    widget.providers.currentUserId = null;
    setState(() {
      _restoredSession = false;
      _currentUserId = null;
      _authMode = LifeNestAuthFlowMode.welcome;
    });
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return Scaffold(
        backgroundColor: const Color(0xFFF6F7F4),
        body: SafeArea(
          child: Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 460),
                child: LifeNestSurfaceCard(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Starting LifeNest',
                        style: TextStyle(
                          fontSize: 22,
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                      const SizedBox(height: 10),
                      const Text(
                        'Checking for a saved session and preparing the app shell.',
                      ),
                      const SizedBox(height: 16),
                      const LinearProgressIndicator(minHeight: 3),
                      if (_error != null) ...[
                        const SizedBox(height: 16),
                        Text(
                          _error!,
                          style: const TextStyle(color: Color(0xFF991B1B)),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      );
    }

    if (_restoredSession) {
      return AppShell(
        providers: widget.providers,
        notificationUserId: _currentUserId ?? widget.notificationUserId,
        onSignedOut: _handleSignedOut,
      );
    }

    return LifeNestAuthFlowScreen(
      mode: _authMode,
      controller: widget.providers.authSessionController.read(),
      onOpenRoute: _handleOpenRoute,
      onAuthenticated: _handleAuthenticated,
    );
  }

  String _messageForError(Object error) {
    if (error is Exception) {
      return error.toString().replaceFirst('Exception: ', '');
    }
    return 'Unable to restore the session right now.';
  }
}
