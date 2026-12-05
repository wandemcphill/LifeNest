import '../../../core/network/api_client.dart';
import '../../../core/network/lifenest_websocket_client.dart';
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

  LifeNestAuthSession? get current => _session;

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
    required this.apiClient,
    this.websocketClient,
    this.biometricUnlock = const DisabledLifeNestBiometricUnlock(),
    this.device,
    this.onSessionCleared,
  }) {
    apiClient.onUnauthorized = _handleUnauthorized;
  }

  final LifeNestAuthRepository repository;
  final LifeNestAuthSessionStore sessionStore;
  final ApiClient apiClient;
  final LifeNestWebSocketClient? websocketClient;
  final LifeNestBiometricUnlock biometricUnlock;
  final LifeNestDeviceDescriptor? device;
  final Future<void> Function()? onSessionCleared;

  /// Sync snapshot of the signed-in member id for navigation gates.
  String? _currentUserId;
  String? get currentUserId => _currentUserId;

  bool get hasSession =>
      _currentUserId != null && _currentUserId!.trim().isNotEmpty;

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
    await _persist(session);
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
    await _persist(session);
    return session;
  }

  Future<LifeNestAuthSession?> restore() async {
    final current = await sessionStore.read();
    if (current == null) {
      apiClient.clearBearerToken();
      return null;
    }

    try {
      final refreshed = await repository.refresh(
        refreshToken: current.refreshToken,
        device: device,
      );
      await _persist(refreshed);
      return refreshed;
    } catch (_) {
      await _clearLocalSession();
      return null;
    }
  }

  Future<bool> enableBiometricQuickUnlock() async {
    final available = await biometricUnlock.isAvailable;
    if (!available) {
      return false;
    }

    await repository.updateBiometricPreference(
      enabled: true,
      device: device == null
          ? null
          : LifeNestDeviceDescriptor(
              deviceId: device!.deviceId,
              installId: device!.installId,
              deviceFingerprint: device!.deviceFingerprint,
              os: device!.os,
              appVersion: device!.appVersion,
              ipRegion: device!.ipRegion,
              biometricEnabled: true,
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
    await _persist(session);
    return session;
  }

  Future<void> logout() async {
    final current = await sessionStore.read();
    if (current != null) {
      try {
        await repository.logout(current.refreshToken);
      } catch (_) {
        // Local sign-out must continue even when the revoke call fails.
      }
    }
    await _clearLocalSession();
  }

  Future<void> applySession(LifeNestAuthSession session) => _persist(session);

  Future<bool> _handleUnauthorized() async {
    final current = await sessionStore.read();
    if (current == null || current.refreshToken.trim().isEmpty) {
      await _clearLocalSession();
      return false;
    }

    try {
      final refreshed = await repository.refresh(
        refreshToken: current.refreshToken,
        device: device,
      );
      await _persist(refreshed);
      return true;
    } catch (_) {
      await _clearLocalSession();
      return false;
    }
  }

  Future<void> _persist(LifeNestAuthSession session) async {
    await sessionStore.write(session);
    _currentUserId = session.user.id.trim().isEmpty ? null : session.user.id;
    apiClient.setBearerToken(session.accessToken);
    final socket = websocketClient;
    if (socket != null) {
      socket.setAccessToken(session.accessToken);
    }
  }

  Future<void> _clearLocalSession() async {
    await sessionStore.clear();
    _currentUserId = null;
    apiClient.clearBearerToken();
    final socket = websocketClient;
    if (socket != null) {
      socket.setAccessToken(null);
      await socket.close();
    }
    final clearCaches = onSessionCleared;
    if (clearCaches != null) {
      await clearCaches();
    }
  }
}
