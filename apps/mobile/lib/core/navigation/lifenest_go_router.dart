import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../features/auth/screens/live_auth_screen.dart';
import '../../features/consultations/screens/live_consultation_booking_screen.dart';
import '../../features/tipping/screens/live_appreciation_screen.dart';
import '../../features/wallet/screens/live_wallet_screen.dart';
import '../providers/lifenest_providers.dart';
import 'lifenest_route_dispatcher.dart';
import 'lifenest_route_registry.dart';

class LifeNestGoRouter {
  static GoRouter create({LifeNestProviders? providers}) {
    final resolvedProviders = providers ?? LifeNestProviders.fromEnvironment();
    final dependencies = LifeNestRouteDependencies.fromProviders(
      resolvedProviders,
    );

    return GoRouter(
      initialLocation: '/',
      routes: [
        GoRoute(
          path: '/',
          builder: (_, _) =>
              _LegacyRouteSurface(location: '/', dependencies: dependencies),
        ),
        GoRoute(
          path: '/auth/sign-in',
          builder: (_, _) => LiveAuthScreen(
            controller: resolvedProviders.read(
              resolvedProviders.authSessionController,
            ),
          ),
        ),
        GoRoute(
          path: '/auth/create-account',
          builder: (_, _) => LiveAuthScreen(
            controller: resolvedProviders.read(
              resolvedProviders.authSessionController,
            ),
            initialMode: LiveAuthMode.createAccount,
          ),
        ),
        GoRoute(
          path: '/wallet',
          builder: (_, state) => LiveWalletScreen(
            walletRepository: resolvedProviders.read(
              resolvedProviders.walletRepository,
            ),
            paymentRepository: resolvedProviders.read(
              resolvedProviders.paymentRepository,
            ),
            accountId: state.uri.queryParameters['accountId'] ?? 'demo-user',
            accountType: state.uri.queryParameters['accountType'] ?? 'customer',
          ),
        ),
        GoRoute(
          path: '/wallet/add-money',
          builder: (_, state) => LiveWalletScreen(
            walletRepository: resolvedProviders.read(
              resolvedProviders.walletRepository,
            ),
            paymentRepository: resolvedProviders.read(
              resolvedProviders.paymentRepository,
            ),
            accountId: state.uri.queryParameters['accountId'] ?? 'demo-user',
            accountType: state.uri.queryParameters['accountType'] ?? 'customer',
          ),
        ),
        GoRoute(
          path: '/wallet/tips',
          builder: (_, state) => LiveAppreciationScreen(
            apiClient: resolvedProviders.read(resolvedProviders.apiClient),
            walletRepository: resolvedProviders.read(
              resolvedProviders.walletRepository,
            ),
            accountId: state.uri.queryParameters['accountId'],
            recipientId:
                state.uri.queryParameters['recipientId'] ??
                state.uri.queryParameters['creatorId'],
            recipientLabel:
                state.uri.queryParameters['recipientLabel'] ?? 'this creator',
            source: state.uri.queryParameters['source'] ?? 'wallet',
            contentType: state.uri.queryParameters['contentType'],
            contentId: state.uri.queryParameters['contentId'],
          ),
        ),
        GoRoute(
          path: '/consultations/book',
          builder: (_, state) => LiveConsultationBookingScreen(
            consultationRepository: resolvedProviders.read(
              resolvedProviders.consultationBookingRepository,
            ),
            protectedTransactionsRepository: resolvedProviders.read(
              resolvedProviders.protectedTransactionsRepository,
            ),
            patientId: state.uri.queryParameters['patientId'] ?? 'demo-user',
            professionalId:
                state.uri.queryParameters['professionalId'] ??
                'professional:demo',
          ),
        ),
      ],
      errorBuilder: (_, state) => _LegacyRouteSurface(
        location: state.uri.toString(),
        dependencies: dependencies,
      ),
    );
  }

  const LifeNestGoRouter._();
}

class _LegacyRouteSurface extends StatelessWidget {
  const _LegacyRouteSurface({
    required this.location,
    required this.dependencies,
  });

  final String location;
  final LifeNestRouteDependencies dependencies;

  @override
  Widget build(BuildContext context) {
    return LifeNestRouteDispatcher.buildRoute(
      LifeNestUiRouteRegistry.resolve(location),
      dependencies: dependencies,
      routeLocation: location,
    );
  }
}
