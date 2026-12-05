import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import 'auth_repository.dart';
import 'auth_session_controller.dart';

class SecureLifeNestAuthSessionStore implements LifeNestAuthSessionStore {
  SecureLifeNestAuthSessionStore({
    FlutterSecureStorage? storage,
    this.storageKey = 'lifenest.auth.session.v1',
  }) : _storage = storage ?? const FlutterSecureStorage();

  final FlutterSecureStorage _storage;
  final String storageKey;
  LifeNestAuthSession? _cached;

  LifeNestAuthSession? get current => _cached;

  @override
  Future<LifeNestAuthSession?> read() async {
    if (_cached != null) {
      return _cached;
    }
    final raw = await _storage.read(key: storageKey);
    if (raw == null || raw.trim().isEmpty) {
      return null;
    }
    try {
      final decoded = jsonDecode(raw);
      if (decoded is! Map) {
        await clear();
        return null;
      }
      final session = LifeNestAuthSession.fromJson(
        Map<String, Object?>.from(decoded),
      );
      if (session.accessToken.trim().isEmpty ||
          session.refreshToken.trim().isEmpty) {
        await clear();
        return null;
      }
      _cached = session;
      return session;
    } catch (_) {
      await clear();
      return null;
    }
  }

  @override
  Future<void> write(LifeNestAuthSession session) async {
    _cached = session;
    await _storage.write(
      key: storageKey,
      value: jsonEncode(session.toJson()),
    );
  }

  @override
  Future<void> clear() async {
    _cached = null;
    await _storage.delete(key: storageKey);
  }
}
