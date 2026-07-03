import 'package:flutter/material.dart';

import '../data/auth_repository.dart';
import '../data/auth_session_controller.dart';

enum LifeNestAuthFlowMode {
  welcome,
  signIn,
  createAccount,
  verifyContact,
  passwordRecovery,
}

class LifeNestAuthFlowScreen extends StatefulWidget {
  const LifeNestAuthFlowScreen({
    super.key,
    required this.mode,
    required this.controller,
    this.onOpenRoute,
    this.onAuthenticated,
  });

  final LifeNestAuthFlowMode mode;
  final LifeNestAuthSessionController controller;
  final void Function(String route)? onOpenRoute;
  final ValueChanged<LifeNestAuthSession>? onAuthenticated;

  @override
  State<LifeNestAuthFlowScreen> createState() => _LifeNestAuthFlowScreenState();
}

class _LifeNestAuthFlowScreenState extends State<LifeNestAuthFlowScreen> {
  final _emailController = TextEditingController(text: 'demo@lifenest.app');
  final _passwordController = TextEditingController(text: 'demo-password-123');
  final _fullNameController = TextEditingController(text: 'Demo User');
  final _phoneController = TextEditingController(text: '+2348000000000');
  final _pinController = TextEditingController(text: '1234');
  final _recoveryQuestion1Controller = TextEditingController(
    text: 'What district do you use most?',
  );
  final _recoveryAnswer1Controller = TextEditingController(text: 'Vively');
  final _recoveryQuestion2Controller = TextEditingController(
    text: 'What is your favorite care routine?',
  );
  final _recoveryAnswer2Controller = TextEditingController(text: 'Breathing');
  final _recoveryNewPasswordController = TextEditingController(
    text: 'new-demo-password-123',
  );
  final _recoveryCodeController = TextEditingController();

  bool _busy = false;
  String? _message;
  String? _error;
  LifeNestAuthSession? _session;
  LifeNestRecoveryChallenge? _recoveryChallenge;

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    _fullNameController.dispose();
    _phoneController.dispose();
    _pinController.dispose();
    _recoveryQuestion1Controller.dispose();
    _recoveryAnswer1Controller.dispose();
    _recoveryQuestion2Controller.dispose();
    _recoveryAnswer2Controller.dispose();
    _recoveryNewPasswordController.dispose();
    _recoveryCodeController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final mode = widget.mode;

    return Scaffold(
      backgroundColor: const Color(0xFFF6F7F4),
      appBar: AppBar(
        title: Text(_titleForMode(mode)),
        backgroundColor: const Color(0xFFF6F7F4),
        foregroundColor: const Color(0xFF17211B),
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(18, 18, 18, 32),
          children: [
            _HeroPanel(mode: mode, onOpenRoute: widget.onOpenRoute),
            const SizedBox(height: 16),
            if (_error != null) _StatusBanner.error(_error!),
            if (_message != null) _StatusBanner.info(_message!),
            if (_busy) const LinearProgressIndicator(minHeight: 3),
            const SizedBox(height: 16),
            if (mode == LifeNestAuthFlowMode.welcome)
              _WelcomeActions(onOpenRoute: widget.onOpenRoute)
            else if (mode == LifeNestAuthFlowMode.signIn)
              _SignInForm(
                emailController: _emailController,
                passwordController: _passwordController,
                busy: _busy,
                onSubmit: _signIn,
                onOpenRoute: widget.onOpenRoute,
                session: _session,
              )
            else if (mode == LifeNestAuthFlowMode.createAccount)
              _CreateAccountForm(
                emailController: _emailController,
                passwordController: _passwordController,
                fullNameController: _fullNameController,
                phoneController: _phoneController,
                pinController: _pinController,
                recoveryQuestion1Controller: _recoveryQuestion1Controller,
                recoveryAnswer1Controller: _recoveryAnswer1Controller,
                recoveryQuestion2Controller: _recoveryQuestion2Controller,
                recoveryAnswer2Controller: _recoveryAnswer2Controller,
                busy: _busy,
                onSubmit: _register,
                session: _session,
              )
            else if (mode == LifeNestAuthFlowMode.passwordRecovery)
              _RecoveryForm(
                emailController: _emailController,
                pinController: _pinController,
                newPasswordController: _recoveryNewPasswordController,
                codeController: _recoveryCodeController,
                challenge: _recoveryChallenge,
                busy: _busy,
                onStartRecovery: _startRecovery,
                onCompleteRecovery: _completeRecovery,
              )
            else
              const _VerifyContactPanel(),
          ],
        ),
      ),
    );
  }

  Future<void> _signIn() async {
    if (!_validateBasicCredentials()) {
      return;
    }

    await _run(() async {
      final session = await widget.controller.login(
        LifeNestLoginRequest(
          email: _emailController.text.trim(),
          password: _passwordController.text,
        ),
      );
      setState(() {
        _session = session;
        _message =
            'Signed in as ${session.user.fullName}. Session refreshed and saved locally.';
      });
      widget.onAuthenticated?.call(session);
    });
  }

  Future<void> _register() async {
    if (!_validateBasicCredentials()) {
      return;
    }

    await _run(() async {
      final session = await widget.controller.register(
        LifeNestRegisterRequest(
          email: _emailController.text.trim(),
          password: _passwordController.text,
          phoneNumber: _phoneController.text.trim(),
          pin: _pinController.text.trim(),
          fullName: _fullNameController.text.trim(),
          recoveryQuestions: <LifeNestRecoveryQuestionSetup>[
            LifeNestRecoveryQuestionSetup(
              question: _recoveryQuestion1Controller.text.trim(),
              answer: _recoveryAnswer1Controller.text.trim(),
            ),
            LifeNestRecoveryQuestionSetup(
              question: _recoveryQuestion2Controller.text.trim(),
              answer: _recoveryAnswer2Controller.text.trim(),
            ),
          ],
        ),
      );
      setState(() {
        _session = session;
        _message =
            'Account created for ${session.user.fullName}. Session saved locally.';
      });
      widget.onAuthenticated?.call(session);
    });
  }

  Future<void> _startRecovery() async {
    if (!_validateEmailOnly()) {
      return;
    }

    await _run(() async {
      final challenge = await widget.controller.repository.startRecovery(
        _emailController.text.trim(),
      );
      setState(() {
        _recoveryChallenge = challenge;
        _message = 'Recovery questions loaded for ${challenge.email}.';
      });
    });
  }

  Future<void> _completeRecovery() async {
    if (!_validateRecovery()) {
      return;
    }

    await _run(() async {
      final session = await widget.controller.completeRecovery(
        LifeNestRecoveryCompleteRequest(
          email: _emailController.text.trim(),
          pin: _pinController.text.trim(),
          newPassword: _recoveryNewPasswordController.text,
          answers: <LifeNestRecoveryAnswer>[
            LifeNestRecoveryAnswer(
              question: _recoveryChallenge?.questions.isNotEmpty == true
                  ? _recoveryChallenge!.questions.first.question
                  : _recoveryQuestion1Controller.text.trim(),
              answer: _recoveryAnswer1Controller.text.trim(),
            ),
            LifeNestRecoveryAnswer(
              question: (_recoveryChallenge?.questions.length ?? 0) > 1
                  ? _recoveryChallenge!.questions[1].question
                  : _recoveryQuestion2Controller.text.trim(),
              answer: _recoveryAnswer2Controller.text.trim(),
            ),
          ],
        ),
      );
      setState(() {
        _session = session;
        _message = 'Recovery completed and session restored locally.';
      });
      widget.onAuthenticated?.call(session);
    });
  }

  Future<void> _run(Future<void> Function() action) async {
    setState(() {
      _busy = true;
      _error = null;
      _message = null;
    });

    try {
      await action();
    } catch (error) {
      if (!mounted) {
        return;
      }
      setState(() => _error = _messageForError(error));
    } finally {
      if (mounted) {
        setState(() => _busy = false);
      }
    }
  }

  bool _validateBasicCredentials() {
    if (_emailController.text.trim().isEmpty || _passwordController.text.isEmpty) {
      setState(() => _error = 'Enter an email and password to continue.');
      return false;
    }
    return true;
  }

  bool _validateEmailOnly() {
    if (_emailController.text.trim().isEmpty) {
      setState(() => _error = 'Enter an email to start recovery.');
      return false;
    }
    return true;
  }

  bool _validateRecovery() {
    if (!_validateEmailOnly()) {
      return false;
    }
    if (_pinController.text.trim().isEmpty || _recoveryNewPasswordController.text.isEmpty) {
      setState(() => _error = 'Enter the PIN and a new password to complete recovery.');
      return false;
    }
    return true;
  }

  String _messageForError(Object error) {
    if (error is Exception) {
      return error.toString().replaceFirst('Exception: ', '');
    }
    return 'Authentication request failed. Try again when the app can reach the API.';
  }
}

class _HeroPanel extends StatelessWidget {
  const _HeroPanel({
    required this.mode,
    required this.onOpenRoute,
  });

  final LifeNestAuthFlowMode mode;
  final void Function(String route)? onOpenRoute;

  @override
  Widget build(BuildContext context) {
    final title = switch (mode) {
      LifeNestAuthFlowMode.welcome => 'Welcome to LifeNest',
      LifeNestAuthFlowMode.signIn => 'Sign in to continue',
      LifeNestAuthFlowMode.createAccount => 'Create your account',
      LifeNestAuthFlowMode.verifyContact => 'Verify contact later',
      LifeNestAuthFlowMode.passwordRecovery => 'Recover access',
    };

    final body = switch (mode) {
      LifeNestAuthFlowMode.welcome =>
        'LifeNest is your whole-health community — consult verified doctors, join live '
            'wellness rooms, follow trusted creators, and discover safe remedies. '
            'Sign in or create an account to get started.',
      LifeNestAuthFlowMode.signIn =>
        'Welcome back. Sign in with your email and password to pick up where you left off.',
      LifeNestAuthFlowMode.createAccount =>
        'Create your account with email, phone, a password, and a security PIN. '
            'It takes less than a minute.',
      LifeNestAuthFlowMode.verifyContact =>
        'Verifying your email or phone adds an extra layer of account security. '
            "It's optional, and you can do it anytime.",
      LifeNestAuthFlowMode.passwordRecovery =>
        'Forgot your password? Start with your email, then confirm your PIN and '
            'recovery answers to set a new one.',
    };

    return _Panel(
      title: title,
      body: body,
      onOpenRoute: onOpenRoute,
    );
  }
}

class _WelcomeActions extends StatelessWidget {
  const _WelcomeActions({required this.onOpenRoute});

  final void Function(String route)? onOpenRoute;

  @override
  Widget build(BuildContext context) {
    return _Panel(
      title: 'Get started',
      body: 'Sign in, create a new account, or recover access.',
      child: Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          _NavButton(
            label: 'Sign in',
            route: '/auth/sign-in',
            onOpenRoute: onOpenRoute,
            icon: Icons.login_rounded,
          ),
          _NavButton(
            label: 'Create account',
            route: '/auth/create-account',
            onOpenRoute: onOpenRoute,
            icon: Icons.person_add_alt_1_outlined,
          ),
          _NavButton(
            label: 'Verify contact',
            route: '/auth/verify-contact',
            onOpenRoute: onOpenRoute,
            icon: Icons.mark_email_read_outlined,
          ),
          _NavButton(
            label: 'Password recovery',
            route: '/auth/password-recovery',
            onOpenRoute: onOpenRoute,
            icon: Icons.key_outlined,
          ),
        ],
      ),
    );
  }
}

class _SignInForm extends StatelessWidget {
  const _SignInForm({
    required this.emailController,
    required this.passwordController,
    required this.busy,
    required this.onSubmit,
    required this.onOpenRoute,
    required this.session,
  });

  final TextEditingController emailController;
  final TextEditingController passwordController;
  final bool busy;
  final VoidCallback onSubmit;
  final void Function(String route)? onOpenRoute;
  final LifeNestAuthSession? session;

  @override
  Widget build(BuildContext context) {
    return _Panel(
      title: 'Sign in',
      body: 'Local web preview sign-in uses the existing auth repository and session controller.',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _TextField(controller: emailController, label: 'Email'),
          const SizedBox(height: 12),
          _TextField(
            controller: passwordController,
            label: 'Password',
            obscureText: true,
          ),
          const SizedBox(height: 14),
          FilledButton.icon(
            onPressed: busy ? null : onSubmit,
            icon: const Icon(Icons.login_rounded),
            label: const Text('Sign in'),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              TextButton(
                onPressed: busy ? null : () => _openRoute('/auth/create-account'),
                child: const Text('Create account'),
              ),
              TextButton(
                onPressed: busy ? null : () => _openRoute('/auth/password-recovery'),
                child: const Text('Forgot password'),
              ),
            ],
          ),
          if (session != null) ...[
            const SizedBox(height: 14),
            _SessionCard(session: session!),
          ],
        ],
      ),
    );
  }

  void _openRoute(String route) {
    if (onOpenRoute != null) {
      onOpenRoute!(route);
    }
  }
}

class _CreateAccountForm extends StatelessWidget {
  const _CreateAccountForm({
    required this.emailController,
    required this.passwordController,
    required this.fullNameController,
    required this.phoneController,
    required this.pinController,
    required this.recoveryQuestion1Controller,
    required this.recoveryAnswer1Controller,
    required this.recoveryQuestion2Controller,
    required this.recoveryAnswer2Controller,
    required this.busy,
    required this.onSubmit,
    required this.session,
  });

  final TextEditingController emailController;
  final TextEditingController passwordController;
  final TextEditingController fullNameController;
  final TextEditingController phoneController;
  final TextEditingController pinController;
  final TextEditingController recoveryQuestion1Controller;
  final TextEditingController recoveryAnswer1Controller;
  final TextEditingController recoveryQuestion2Controller;
  final TextEditingController recoveryAnswer2Controller;
  final bool busy;
  final VoidCallback onSubmit;
  final LifeNestAuthSession? session;

  @override
  Widget build(BuildContext context) {
    return _Panel(
      title: 'Create account',
      body: 'Fill in your details and set up recovery questions so you can always get '
          'back into your account.',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _TextField(controller: fullNameController, label: 'Full name'),
          const SizedBox(height: 12),
          _TextField(controller: emailController, label: 'Email'),
          const SizedBox(height: 12),
          _TextField(controller: phoneController, label: 'Phone number'),
          const SizedBox(height: 12),
          _TextField(
            controller: passwordController,
            label: 'Password',
            obscureText: true,
          ),
          const SizedBox(height: 12),
          _TextField(controller: pinController, label: 'Security PIN'),
          const SizedBox(height: 14),
          const Text(
            'Recovery questions',
            style: TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF17211B)),
          ),
          const SizedBox(height: 10),
          _TextField(controller: recoveryQuestion1Controller, label: 'Question 1'),
          const SizedBox(height: 10),
          _TextField(controller: recoveryAnswer1Controller, label: 'Answer 1'),
          const SizedBox(height: 10),
          _TextField(controller: recoveryQuestion2Controller, label: 'Question 2'),
          const SizedBox(height: 10),
          _TextField(controller: recoveryAnswer2Controller, label: 'Answer 2'),
          const SizedBox(height: 14),
          FilledButton.icon(
            onPressed: busy ? null : onSubmit,
            icon: const Icon(Icons.person_add_alt_1_outlined),
            label: const Text('Create account'),
          ),
          if (session != null) ...[
            const SizedBox(height: 14),
            _SessionCard(session: session!),
          ],
        ],
      ),
    );
  }
}

class _RecoveryForm extends StatelessWidget {
  const _RecoveryForm({
    required this.emailController,
    required this.pinController,
    required this.newPasswordController,
    required this.codeController,
    required this.challenge,
    required this.busy,
    required this.onStartRecovery,
    required this.onCompleteRecovery,
  });

  final TextEditingController emailController;
  final TextEditingController pinController;
  final TextEditingController newPasswordController;
  final TextEditingController codeController;
  final LifeNestRecoveryChallenge? challenge;
  final bool busy;
  final VoidCallback onStartRecovery;
  final VoidCallback onCompleteRecovery;

  @override
  Widget build(BuildContext context) {
    final challengeQuestions = challenge?.questions ?? const <LifeNestRecoveryQuestionPrompt>[];

    return _Panel(
      title: 'Password recovery',
      body: 'Start recovery with email, then complete it with PIN and recovery answers.',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _TextField(controller: emailController, label: 'Email'),
          const SizedBox(height: 12),
          _TextField(controller: pinController, label: 'Security PIN'),
          const SizedBox(height: 12),
          _TextField(
            controller: newPasswordController,
            label: 'New password',
            obscureText: true,
          ),
          const SizedBox(height: 12),
          _TextField(
            controller: codeController,
            label: 'Recovery code or confirmation note',
          ),
          const SizedBox(height: 14),
          FilledButton(
            onPressed: busy ? null : onStartRecovery,
            child: const Text('Start recovery'),
          ),
          const SizedBox(height: 8),
          OutlinedButton(
            onPressed: busy ? null : onCompleteRecovery,
            child: const Text('Complete recovery'),
          ),
          if (challengeQuestions.isNotEmpty) ...[
            const SizedBox(height: 14),
            const Text(
              'Recovery questions returned by the API',
              style: TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF17211B)),
            ),
            const SizedBox(height: 8),
            for (final question in challengeQuestions)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Text('• ${question.question}'),
              ),
          ],
        ],
      ),
    );
  }
}

class _VerifyContactPanel extends StatelessWidget {
  const _VerifyContactPanel();

  @override
  Widget build(BuildContext context) {
    return const _Panel(
      title: 'Verify contact',
      body:
          'This surface stays lightweight for now. Contact verification is preserved in the route map, but sign-in and account creation are the primary live entry points.',
    );
  }
}

class _SessionCard extends StatelessWidget {
  const _SessionCard({required this.session});

  final LifeNestAuthSession session;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: const Color(0xFFEAF6EE),
        border: Border.all(color: const Color(0xFFBFDCC8)),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Session ready',
              style: TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF166534)),
            ),
            const SizedBox(height: 6),
            Text('User: ${session.user.fullName}'),
            Text('Email: ${session.user.email}'),
            Text('Role: ${session.user.role}'),
            Text('Trust state: ${session.user.trustState}'),
          ],
        ),
      ),
    );
  }
}

class _Panel extends StatelessWidget {
  const _Panel({
    required this.title,
    required this.body,
    this.child,
    this.onOpenRoute,
  });

  final String title;
  final String body;
  final Widget? child;
  final void Function(String route)? onOpenRoute;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: Colors.white,
        border: Border.all(color: const Color(0xFFDDE3DA)),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              title,
              style: const TextStyle(
                color: Color(0xFF17211B),
                fontSize: 20,
                fontWeight: FontWeight.w900,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              body,
              style: const TextStyle(
                color: Color(0xFF5D665F),
                height: 1.45,
              ),
            ),
            if (child != null) ...[
              const SizedBox(height: 14),
              child!,
            ],
          ],
        ),
      ),
    );
  }
}

class _NavButton extends StatelessWidget {
  const _NavButton({
    required this.label,
    required this.route,
    required this.onOpenRoute,
    required this.icon,
  });

  final String label;
  final String route;
  final void Function(String route)? onOpenRoute;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return FilledButton.icon(
      onPressed: () {
        if (onOpenRoute != null) {
          onOpenRoute!(route);
          return;
        }
        Navigator.of(context).pushNamed(route);
      },
      icon: Icon(icon),
      label: Text(label),
    );
  }
}

class _TextField extends StatelessWidget {
  const _TextField({
    required this.controller,
    required this.label,
    this.obscureText = false,
  });

  final TextEditingController controller;
  final String label;
  final bool obscureText;

  @override
  Widget build(BuildContext context) {
    return TextFormField(
      controller: controller,
      obscureText: obscureText,
      decoration: InputDecoration(
        labelText: label,
        border: const OutlineInputBorder(),
      ),
    );
  }
}

class _StatusBanner extends StatelessWidget {
  const _StatusBanner._({
    required this.message,
    required this.borderColor,
    required this.backgroundColor,
    required this.textColor,
    required this.icon,
  });

  final String message;
  final Color borderColor;
  final Color backgroundColor;
  final Color textColor;
  final IconData icon;

  factory _StatusBanner.info(String message) {
    return _StatusBanner._(
      message: message,
      borderColor: const Color(0xFFBFDCC8),
      backgroundColor: const Color(0xFFEAF6EE),
      textColor: const Color(0xFF166534),
      icon: Icons.info_outline,
    );
  }

  factory _StatusBanner.error(String message) {
    return _StatusBanner._(
      message: message,
      borderColor: const Color(0xFFE7B8B8),
      backgroundColor: const Color(0xFFFFF4F4),
      textColor: const Color(0xFF8B2D2D),
      icon: Icons.error_outline,
    );
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: backgroundColor,
          border: Border.all(color: borderColor),
          borderRadius: BorderRadius.circular(10),
        ),
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(icon, color: textColor, size: 20),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  message,
                  style: TextStyle(color: textColor, height: 1.35),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

String _titleForMode(LifeNestAuthFlowMode mode) {
  return switch (mode) {
    LifeNestAuthFlowMode.welcome => 'Welcome',
    LifeNestAuthFlowMode.signIn => 'Sign in',
    LifeNestAuthFlowMode.createAccount => 'Create account',
    LifeNestAuthFlowMode.verifyContact => 'Verify contact',
    LifeNestAuthFlowMode.passwordRecovery => 'Password recovery',
  };
}
