import '../../../core/services/fcm_notification_service.dart';
import 'auth_repository.dart';

abstract class LifeNestAuthSessionStore {
  Future<LifeNestAuthSession?> read();
  Future<void> write(LifeNestAuthSession session);
  Future<void> clear();
}

abstract class LifeNestBiometricUnlock {
  Future<bool> get isAvailable;
  Future<bool> unlock({required String reason});
}

class MemoryLifeNestAuthSessionStore implements LifeNestAuthSessionStore {
  LifeNestAuthSession? _session;

  @override
  Future<LifeNestAuthSession?> read() async => _session;

  @override
  Future<void> write(LifeNestAuthSession session) async {
    _session = session;
  }

  @override
  Future<void> clear() async {
    _session = null;
  }
}

class DisabledLifeNestBiometricUnlock implements LifeNestBiometricUnlock {
  const DisabledLifeNestBiometricUnlock();

  @override
  Future<bool> get isAvailable async => false;

  @override
  Future<bool> unlock({required String reason}) async => false;
}

class LifeNestAuthSessionController {
  LifeNestAuthSessionController({
    required this.repository,
    required this.sessionStore,
    this.biometricUnlock = const DisabledLifeNestBiometricUnlock(),
    this.device,
    this.fcmService,
  });

  final LifeNestAuthRepository repository;
  final LifeNestAuthSessionStore sessionStore;
  final LifeNestBiometricUnlock biometricUnlock;
  final LifeNestDeviceDescriptor? device;
  final FcmNotificationService? fcmService;

  Future<LifeNestAuthSession> register(LifeNestRegisterRequest request) async {
    final session = await repository.register(
      LifeNestRegisterRequest(
        email: request.email,
        password: request.password,
        phoneNumber: request.phoneNumber,
        pin: request.pin,
        fullName: request.fullName,
        recoveryQuestions: request.recoveryQuestions,
        device: request.device ?? device,
      ),
    );
    await sessionStore.write(session);
    await _registerFcmToken();
    return session;
  }

  Future<LifeNestAuthSession> login(LifeNestLoginRequest request) async {
    final session = await repository.login(
      LifeNestLoginRequest(
        email: request.email,
        password: request.password,
        device: request.device ?? device,
      ),
    );
    await sessionStore.write(session);
    await _registerFcmToken();
    return session;
  }

  Future<LifeNestAuthSession?> restore() async {
    final current = await sessionStore.read();
    if (current == null) {
      return null;
    }

    final refreshed = await repository.refresh(
      refreshToken: current.refreshToken,
      device: device,
    );
    await sessionStore.write(refreshed);
    await _registerFcmToken();
    return refreshed;
  }

  Future<bool> enableBiometricQuickUnlock() async {
    return setBiometricQuickUnlock(enabled: true);
  }

  Future<bool> setBiometricQuickUnlock({required bool enabled}) async {
    if (enabled) {
      final available = await biometricUnlock.isAvailable;
      if (!available) {
        return false;
      }
    }

    await repository.updateBiometricPreference(
      enabled: enabled,
      device: device == null
          ? null
          : LifeNestDeviceDescriptor(
              deviceId: device!.deviceId,
              installId: device!.installId,
              deviceFingerprint: device!.deviceFingerprint,
              os: device!.os,
              appVersion: device!.appVersion,
              ipRegion: device!.ipRegion,
              biometricEnabled: enabled,
            ),
    );
    return true;
  }

  Future<LifeNestAuthSession?> biometricQuickUnlock() async {
    final current = await sessionStore.read();
    if (current == null || !current.session.biometricEnabled) {
      return null;
    }

    final unlocked = await biometricUnlock.unlock(
      reason: 'Unlock your LifeNest healthcare session',
    );
    if (!unlocked) {
      return null;
    }

    return restore();
  }

  Future<LifeNestPinVerification> verifyPinForSensitiveAction({
    required String pin,
    required String purpose,
  }) {
    return repository.verifyPin(pin: pin, purpose: purpose);
  }

  Future<LifeNestAuthSession> completeRecovery(
    LifeNestRecoveryCompleteRequest request,
  ) async {
    final session = await repository.completeRecovery(
      LifeNestRecoveryCompleteRequest(
        email: request.email,
        pin: request.pin,
        newPassword: request.newPassword,
        answers: request.answers,
        device: request.device ?? device,
      ),
    );
    await sessionStore.write(session);
    return session;
  }

  Future<void> logout() async {
    await fcmService?.unregisterTokenFromBackend();
    final current = await sessionStore.read();
    if (current != null) {
      await repository.logout(current.refreshToken);
    }
    await sessionStore.clear();
  }

  Future<void> _registerFcmToken() async {
    final svc = fcmService;
    if (svc == null) return;
    await svc.registerTokenWithBackend(
      platform: device?.os ?? 'unknown',
      appVersion: device?.appVersion,
    );
  }
}
