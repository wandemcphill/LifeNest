import 'package:flutter/material.dart';
import 'package:lifenest_design_system/components/lifenest_experience.dart';

import '../../../core/widgets/lifenest_primitives.dart';
import '../data/auth_repository.dart';
import '../data/auth_session_controller.dart';

const _paper = Color(0xFFF6F6F2);
const _ink = Color(0xFF18181B);

InputDecoration _field(String label) {
  return InputDecoration(
    labelText: label,
    labelStyle: const TextStyle(color: _ink),
    filled: true,
    fillColor: const Color(0xFFFDFCFA),
    enabledBorder: const OutlineInputBorder(
      borderSide: BorderSide(color: Color(0xFFE7E5E4)),
    ),
    focusedBorder: const OutlineInputBorder(
      borderSide: BorderSide(color: _ink),
    ),
  );
}

class _PaperPage extends StatelessWidget {
  const _PaperPage({required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: _paper,
      body: DefaultTextStyle.merge(
        style: const TextStyle(color: _ink),
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 20, 16, 32),
          children: children,
        ),
      ),
    );
  }
}

class SignInScreen extends StatefulWidget {
  const SignInScreen({
    super.key,
    this.repository,
    this.sessionStore,
    this.sessionController,
    this.onSignedIn,
  });

  final LifeNestAuthRepository? repository;
  final LifeNestAuthSessionStore? sessionStore;
  final LifeNestAuthSessionController? sessionController;
  final ValueChanged<LifeNestAuthSession>? onSignedIn;

  @override
  State<SignInScreen> createState() => _SignInScreenState();
}

class _SignInScreenState extends State<SignInScreen> {
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _busy = false;
  String? _status;
  LifeNestAuthSession? _session;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final controller = widget.sessionController;
    final repository = widget.repository ?? controller?.repository;
    if ((controller == null && repository == null) || _busy) {
      setState(() {
        _status = 'Sign-in unavailable.';
      });
      return;
    }

    final email = _email.text.trim();
    final password = _password.text;
    if (email.isEmpty || password.isEmpty) {
      setState(() {
        _status = 'Enter an email and password.';
      });
      return;
    }

    setState(() {
      _busy = true;
      _status = null;
    });

    try {
      final request = LifeNestLoginRequest(email: email, password: password);
      final session = controller != null
          ? await controller.login(request)
          : await repository!.login(request);
      if (controller == null) {
        await widget.sessionStore?.write(session);
      }
      widget.onSignedIn?.call(session);
      if (!mounted) {
        return;
      }
      setState(() {
        _session = session;
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() {
        _status = 'Sign-in needs another try.';
      });
    } finally {
      if (mounted) {
        setState(() {
          _busy = false;
        });
      }
    }
  }

  void _open(String route) {
    Navigator.of(context).pushNamed(route);
  }

  @override
  Widget build(BuildContext context) {
    final session = _session;
    if (session != null) {
      final name = session.user.fullName.trim().isEmpty
          ? session.user.email
          : session.user.fullName;
      return _PaperPage(
        children: [
          const LifeNestPageHeader(
            title: 'Sign in',
            line: 'Returning members use email and password.',
          ),
          const SizedBox(height: 16),
          LifeNestStatusMessage(title: 'Signed in', body: name),
          const SizedBox(height: 16),
          LifeNestButton(
            label: 'Continue home',
            icon: Icons.home_outlined,
            onPressed: () {
              Navigator.of(
                context,
              ).pushNamedAndRemoveUntil('/', (route) => false);
            },
          ),
        ],
      );
    }

    return _PaperPage(
      children: [
        const LifeNestPageHeader(
          title: 'Sign in',
          line: 'Returning members use email and password.',
        ),
        const SizedBox(height: 16),
        TextField(
          key: const ValueKey('sign-in-email'),
          controller: _email,
          keyboardType: TextInputType.emailAddress,
          style: const TextStyle(color: _ink),
          decoration: _field('Email'),
        ),
        const SizedBox(height: 12),
        TextField(
          key: const ValueKey('sign-in-password'),
          controller: _password,
          obscureText: true,
          style: const TextStyle(color: _ink),
          decoration: _field('Password'),
        ),
        if (_status != null) ...[
          const SizedBox(height: 12),
          LifeNestStatusMessage(title: 'Sign-in', body: _status!),
        ],
        const SizedBox(height: 16),
        LifeNestButton(
          key: const ValueKey('sign-in-submit'),
          label: _busy ? 'Signing in…' : 'Sign in',
          icon: Icons.login_rounded,
          loading: _busy,
          onPressed: _busy ? null : _submit,
        ),
        const SizedBox(height: 8),
        LifeNestButton(
          label: 'Create account',
          tone: LifeNestButtonTone.quiet,
          icon: Icons.person_add_alt_1_rounded,
          onPressed: _busy ? null : () => _open('/auth/create-account'),
        ),
        const SizedBox(height: 8),
        LifeNestButton(
          label: 'Password recovery',
          tone: LifeNestButtonTone.quiet,
          icon: Icons.lock_reset_rounded,
          onPressed: _busy ? null : () => _open('/auth/password-recovery'),
        ),
      ],
    );
  }
}

class CreateAccountScreen extends StatefulWidget {
  const CreateAccountScreen({
    super.key,
    this.repository,
    this.sessionStore,
    this.sessionController,
    this.onSignedIn,
  });

  final LifeNestAuthRepository? repository;
  final LifeNestAuthSessionStore? sessionStore;
  final LifeNestAuthSessionController? sessionController;
  final ValueChanged<LifeNestAuthSession>? onSignedIn;

  @override
  State<CreateAccountScreen> createState() => _CreateAccountScreenState();
}

class _CreateAccountScreenState extends State<CreateAccountScreen> {
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _pin = TextEditingController();
  final _recoveryQuestion = TextEditingController(text: 'First school');
  final _recoveryAnswer = TextEditingController();
  final _secondRecoveryQuestion = TextEditingController();
  final _secondRecoveryAnswer = TextEditingController();
  bool _busy = false;
  String? _status;
  LifeNestAuthSession? _session;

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
    final controller = widget.sessionController;
    final repository = widget.repository ?? controller?.repository;
    if ((controller == null && repository == null) || _busy) {
      setState(() {
        _status = 'Account creation unavailable.';
      });
      return;
    }

    final email = _email.text.trim();
    final password = _password.text;
    final phone = _phone.text.trim();
    final pin = _pin.text.trim();
    final firstQuestion = _recoveryQuestion.text.trim();
    final secondQuestion = _secondRecoveryQuestion.text.trim();
    if (email.isEmpty ||
        password.length < 8 ||
        phone.isEmpty ||
        pin.length != 4 ||
        firstQuestion.isEmpty ||
        secondQuestion.isEmpty ||
        _recoveryAnswer.text.isEmpty ||
        _secondRecoveryAnswer.text.isEmpty) {
      setState(() {
        _status =
            'Use an email, a password of at least 8 characters, a phone number, a 4-digit PIN, and two recovery questions.';
      });
      return;
    }

    setState(() {
      _busy = true;
      _status = null;
    });

    try {
      final name = _name.text.trim();
      final request = LifeNestRegisterRequest(
        email: email,
        password: password,
        phoneNumber: phone,
        pin: pin,
        fullName: name.isEmpty ? null : name,
        recoveryQuestions: [
          LifeNestRecoveryQuestionSetup(
            question: firstQuestion,
            answer: _recoveryAnswer.text,
          ),
          LifeNestRecoveryQuestionSetup(
            question: secondQuestion,
            answer: _secondRecoveryAnswer.text,
          ),
        ],
      );
      final session = controller != null
          ? await controller.register(request)
          : await repository!.register(request);
      if (controller == null) {
        await widget.sessionStore?.write(session);
      }
      widget.onSignedIn?.call(session);
      if (!mounted) {
        return;
      }
      setState(() {
        _session = session;
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() {
        _status = 'Account creation needs another try.';
      });
    } finally {
      if (mounted) {
        setState(() {
          _busy = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final session = _session;
    if (session != null) {
      final name = session.user.fullName.trim().isEmpty
          ? session.user.email
          : session.user.fullName;
      return _PaperPage(
        children: [
          const LifeNestPageHeader(
            title: 'Create account',
            line: 'A member account with a PIN and two recovery questions.',
          ),
          const SizedBox(height: 16),
          LifeNestStatusMessage(title: 'Account created', body: name),
          const SizedBox(height: 16),
          LifeNestButton(
            label: 'Continue home',
            icon: Icons.home_outlined,
            onPressed: () {
              Navigator.of(
                context,
              ).pushNamedAndRemoveUntil('/', (route) => false);
            },
          ),
        ],
      );
    }

    return _PaperPage(
      children: [
        const LifeNestPageHeader(
          title: 'Create account',
          line: 'A member account with a PIN and two recovery questions.',
        ),
        const SizedBox(height: 16),
        TextField(
          key: const ValueKey('create-account-email'),
          controller: _email,
          keyboardType: TextInputType.emailAddress,
          style: const TextStyle(color: _ink),
          decoration: _field('Email'),
        ),
        const SizedBox(height: 12),
        TextField(
          key: const ValueKey('create-account-password'),
          controller: _password,
          obscureText: true,
          style: const TextStyle(color: _ink),
          decoration: _field('Password'),
        ),
        const SizedBox(height: 12),
        TextField(
          key: const ValueKey('create-account-name'),
          controller: _name,
          style: const TextStyle(color: _ink),
          decoration: _field('Full name'),
        ),
        const SizedBox(height: 12),
        TextField(
          key: const ValueKey('create-account-phone'),
          controller: _phone,
          style: const TextStyle(color: _ink),
          decoration: _field('Phone'),
        ),
        const SizedBox(height: 12),
        TextField(
          key: const ValueKey('create-account-pin'),
          controller: _pin,
          keyboardType: TextInputType.number,
          style: const TextStyle(color: _ink),
          decoration: _field('PIN'),
        ),
        const SizedBox(height: 12),
        TextField(
          key: const ValueKey('create-account-question'),
          controller: _recoveryQuestion,
          style: const TextStyle(color: _ink),
          decoration: _field('Recovery question'),
        ),
        const SizedBox(height: 12),
        TextField(
          key: const ValueKey('create-account-answer'),
          controller: _recoveryAnswer,
          style: const TextStyle(color: _ink),
          decoration: _field('Recovery answer'),
        ),
        const SizedBox(height: 12),
        TextField(
          key: const ValueKey('create-account-second-question'),
          controller: _secondRecoveryQuestion,
          style: const TextStyle(color: _ink),
          decoration: _field('Second recovery question'),
        ),
        const SizedBox(height: 12),
        TextField(
          key: const ValueKey('create-account-second-answer'),
          controller: _secondRecoveryAnswer,
          style: const TextStyle(color: _ink),
          decoration: _field('Second recovery answer'),
        ),
        if (_status != null) ...[
          const SizedBox(height: 12),
          LifeNestStatusMessage(title: 'Create account', body: _status!),
        ],
        const SizedBox(height: 16),
        LifeNestButton(
          key: const ValueKey('create-account-submit'),
          label: _busy ? 'Creating…' : 'Create account',
          icon: Icons.person_add_alt_1_rounded,
          loading: _busy,
          onPressed: _busy ? null : _submit,
        ),
        const SizedBox(height: 8),
        LifeNestButton(
          label: 'I already have an account',
          tone: LifeNestButtonTone.quiet,
          icon: Icons.login_rounded,
          onPressed: _busy
              ? null
              : () => Navigator.of(context).pushNamed('/auth/sign-in'),
        ),
      ],
    );
  }
}

class PasswordRecoveryScreen extends StatefulWidget {
  const PasswordRecoveryScreen({
    super.key,
    this.repository,
    this.sessionStore,
    this.sessionController,
    this.onSignedIn,
  });

  final LifeNestAuthRepository? repository;
  final LifeNestAuthSessionStore? sessionStore;
  final LifeNestAuthSessionController? sessionController;
  final ValueChanged<LifeNestAuthSession>? onSignedIn;

  @override
  State<PasswordRecoveryScreen> createState() => _PasswordRecoveryScreenState();
}

class _PasswordRecoveryScreenState extends State<PasswordRecoveryScreen> {
  final _email = TextEditingController();
  final _pin = TextEditingController();
  final _password = TextEditingController();
  final List<TextEditingController> _answers = <TextEditingController>[];
  LifeNestRecoveryChallenge? _challenge;
  LifeNestAuthSession? _session;
  bool _busy = false;
  String? _status;

  @override
  void dispose() {
    _email.dispose();
    _pin.dispose();
    _password.dispose();
    for (final answer in _answers) {
      answer.dispose();
    }
    super.dispose();
  }

  Future<void> _start() async {
    final repository =
        widget.repository ?? widget.sessionController?.repository;
    if (repository == null || _busy) {
      setState(() {
        _status = 'Password recovery unavailable.';
      });
      return;
    }

    final email = _email.text.trim();
    if (email.isEmpty) {
      setState(() {
        _status = 'Enter the account email.';
      });
      return;
    }

    setState(() {
      _busy = true;
      _status = null;
    });

    try {
      final challenge = await repository.startRecovery(email);
      if (!mounted) {
        return;
      }
      if (challenge.questions.isEmpty) {
        setState(() {
          _status = 'Password recovery unavailable.';
        });
        return;
      }
      for (final answer in _answers) {
        answer.dispose();
      }
      _answers
        ..clear()
        ..addAll(
          List<TextEditingController>.generate(
            challenge.questions.length,
            (_) => TextEditingController(),
          ),
        );
      setState(() {
        _challenge = challenge;
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() {
        _status = 'Password recovery unavailable.';
      });
    } finally {
      if (mounted) {
        setState(() {
          _busy = false;
        });
      }
    }
  }

  Future<void> _complete() async {
    final controller = widget.sessionController;
    final repository = widget.repository ?? controller?.repository;
    final challenge = _challenge;
    if ((controller == null && repository == null) ||
        challenge == null ||
        _busy) {
      setState(() {
        _status = 'Password recovery unavailable.';
      });
      return;
    }

    final pin = _pin.text.trim();
    if (pin.length != 4 ||
        _password.text.length < 8 ||
        _answers.any((answer) => answer.text.trim().isEmpty)) {
      setState(() {
        _status =
            'Enter each recovery answer, a 4-digit PIN, and a new password of at least 8 characters.';
      });
      return;
    }

    setState(() {
      _busy = true;
      _status = null;
    });

    try {
      final request = LifeNestRecoveryCompleteRequest(
        email: challenge.email.isEmpty ? _email.text.trim() : challenge.email,
        pin: pin,
        newPassword: _password.text,
        answers: [
          for (var index = 0; index < challenge.questions.length; index += 1)
            LifeNestRecoveryAnswer(
              questionId: challenge.questions[index].id,
              question: challenge.questions[index].question,
              answer: _answers[index].text,
            ),
        ],
      );
      final session = controller != null
          ? await controller.completeRecovery(request)
          : await repository!.completeRecovery(request);
      if (controller == null) {
        await widget.sessionStore?.write(session);
      }
      widget.onSignedIn?.call(session);
      if (!mounted) {
        return;
      }
      setState(() {
        _session = session;
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() {
        _status = 'Password recovery unavailable.';
      });
    } finally {
      if (mounted) {
        setState(() {
          _busy = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final session = _session;
    if (session != null) {
      return _PaperPage(
        children: [
          const LifeNestPageHeader(
            title: 'Password recovery',
            line: 'Recovery uses the account PIN and saved questions.',
          ),
          const SizedBox(height: 16),
          LifeNestStatusMessage(
            title: 'Password updated',
            body: session.user.email,
          ),
          const SizedBox(height: 16),
          LifeNestButton(
            label: 'Continue home',
            icon: Icons.home_outlined,
            onPressed: () {
              Navigator.of(
                context,
              ).pushNamedAndRemoveUntil('/', (route) => false);
            },
          ),
        ],
      );
    }

    final challenge = _challenge;
    return _PaperPage(
      children: [
        const LifeNestPageHeader(
          title: 'Password recovery',
          line: 'Recovery uses the account PIN and saved questions.',
        ),
        const SizedBox(height: 16),
        if (challenge == null) ...[
          TextField(
            key: const ValueKey('recovery-email'),
            controller: _email,
            keyboardType: TextInputType.emailAddress,
            style: const TextStyle(color: _ink),
            decoration: _field('Email'),
          ),
          if (_status != null) ...[
            const SizedBox(height: 12),
            LifeNestStatusMessage(title: 'Password recovery', body: _status!),
          ],
          const SizedBox(height: 16),
          LifeNestButton(
            key: const ValueKey('recovery-start'),
            label: _busy ? 'Starting…' : 'Start recovery',
            icon: Icons.lock_reset_rounded,
            loading: _busy,
            onPressed: _busy ? null : _start,
          ),
        ] else ...[
          Text(challenge.email, style: const TextStyle(color: _ink)),
          const SizedBox(height: 12),
          for (
            var index = 0;
            index < challenge.questions.length;
            index += 1
          ) ...[
            TextField(
              key: ValueKey('recovery-answer-$index'),
              controller: _answers[index],
              style: const TextStyle(color: _ink),
              decoration: _field(challenge.questions[index].question),
            ),
            const SizedBox(height: 12),
          ],
          TextField(
            key: const ValueKey('recovery-pin'),
            controller: _pin,
            keyboardType: TextInputType.number,
            style: const TextStyle(color: _ink),
            decoration: _field('PIN'),
          ),
          const SizedBox(height: 12),
          TextField(
            key: const ValueKey('recovery-password'),
            controller: _password,
            obscureText: true,
            style: const TextStyle(color: _ink),
            decoration: _field('New password'),
          ),
          if (_status != null) ...[
            const SizedBox(height: 12),
            LifeNestStatusMessage(title: 'Password recovery', body: _status!),
          ],
          const SizedBox(height: 16),
          LifeNestButton(
            key: const ValueKey('recovery-complete'),
            label: _busy ? 'Updating…' : 'Update password',
            icon: Icons.check_rounded,
            loading: _busy,
            onPressed: _busy ? null : _complete,
          ),
        ],
        const SizedBox(height: 8),
        LifeNestButton(
          label: 'Back to sign in',
          tone: LifeNestButtonTone.quiet,
          icon: Icons.login_rounded,
          onPressed: _busy
              ? null
              : () => Navigator.of(context).pushNamed('/auth/sign-in'),
        ),
      ],
    );
  }
}

class VerifyContactScreen extends StatefulWidget {
  const VerifyContactScreen({super.key, this.repository});

  final LifeNestAuthRepository? repository;

  @override
  State<VerifyContactScreen> createState() => _VerifyContactScreenState();
}

class _VerifyContactScreenState extends State<VerifyContactScreen> {
  static const _purpose = 'verify_contact';

  final _email = TextEditingController();
  final _code = TextEditingController();
  bool _busy = false;
  String? _statusTitle;
  String? _statusBody;
  bool _codeRequested = false;

  @override
  void dispose() {
    _email.dispose();
    _code.dispose();
    super.dispose();
  }

  void _unavailable() {
    _statusTitle = 'Contact verification unavailable';
    _statusBody =
        'A one-time code could not be requested or checked. Nothing was marked verified.';
  }

  Future<void> _request() async {
    final repository = widget.repository;
    if (repository == null || _busy) {
      setState(_unavailable);
      return;
    }

    final email = _email.text.trim();
    if (email.isEmpty) {
      setState(() {
        _statusTitle = 'Contact verification';
        _statusBody = 'Enter the email to verify.';
      });
      return;
    }

    setState(() {
      _busy = true;
      _statusTitle = null;
      _statusBody = null;
    });

    try {
      final challenge = await repository.requestOtp(
        email: email,
        purpose: _purpose,
      );
      if (!mounted) {
        return;
      }
      setState(() {
        _codeRequested = true;
        _statusTitle = 'Code requested';
        _statusBody = challenge.expiresAt.isEmpty
            ? 'Check ${challenge.email.isEmpty ? email : challenge.email} for the code.'
            : 'Check ${challenge.email.isEmpty ? email : challenge.email}. The code expires ${challenge.expiresAt}.';
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(_unavailable);
    } finally {
      if (mounted) {
        setState(() {
          _busy = false;
        });
      }
    }
  }

  Future<void> _verify() async {
    final repository = widget.repository;
    if (repository == null || _busy) {
      setState(_unavailable);
      return;
    }

    final email = _email.text.trim();
    final code = _code.text.trim();
    if (email.isEmpty || code.length < 4) {
      setState(() {
        _statusTitle = 'Contact verification';
        _statusBody = 'Enter the email and the code.';
      });
      return;
    }

    setState(() {
      _busy = true;
      _statusTitle = null;
      _statusBody = null;
    });

    try {
      final result = await repository.verifyOtp(
        email: email,
        code: code,
        purpose: _purpose,
      );
      if (!mounted) {
        return;
      }
      if (!result.verified) {
        setState(() {
          _statusTitle = 'Contact verification unavailable';
          _statusBody = 'That code was not accepted.';
        });
        return;
      }
      setState(() {
        _statusTitle = 'Contact code verified';
        _statusBody = result.email.isEmpty ? email : result.email;
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(_unavailable);
    } finally {
      if (mounted) {
        setState(() {
          _busy = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return _PaperPage(
      children: [
        const LifeNestPageHeader(
          title: 'Verify contact',
          line: 'Optional email code. This does not unlock care tools.',
        ),
        const SizedBox(height: 16),
        TextField(
          key: const ValueKey('verify-contact-email'),
          controller: _email,
          keyboardType: TextInputType.emailAddress,
          style: const TextStyle(color: _ink),
          decoration: _field('Email'),
        ),
        const SizedBox(height: 12),
        LifeNestButton(
          key: const ValueKey('verify-contact-request'),
          label: _busy ? 'Requesting…' : 'Request code',
          icon: Icons.mark_email_unread_outlined,
          loading: _busy,
          onPressed: _busy ? null : _request,
        ),
        if (_codeRequested) ...[
          const SizedBox(height: 12),
          TextField(
            key: const ValueKey('verify-contact-code'),
            controller: _code,
            style: const TextStyle(color: _ink),
            decoration: _field('Code'),
          ),
          const SizedBox(height: 12),
          LifeNestButton(
            key: const ValueKey('verify-contact-verify'),
            label: _busy ? 'Checking…' : 'Verify code',
            icon: Icons.verified_outlined,
            loading: _busy,
            onPressed: _busy ? null : _verify,
          ),
        ],
        if (_statusTitle != null && _statusBody != null) ...[
          const SizedBox(height: 12),
          LifeNestStatusMessage(title: _statusTitle!, body: _statusBody!),
        ],
      ],
    );
  }
}
