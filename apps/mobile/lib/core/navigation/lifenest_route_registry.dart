enum LifeNestUiRouteStatus {
  scaffolded,
  sourceOnlyPlanned,
  reviewGatedPlaceholder,
}

enum LifeNestRouteReviewGate {
  nextGen,
  crisis,
  clinical,
  prescription,
  parent,
  regulatory,
}

enum LifeNestCanonicalTerm { korapay, paystack, tips, tipping }

enum LifeNestDeepLinkFallbackReason { emptyLocation, unknownRoute }

extension LifeNestRouteReviewGateLabel on LifeNestRouteReviewGate {
  String get label {
    return switch (this) {
      LifeNestRouteReviewGate.nextGen => 'NextGen',
      LifeNestRouteReviewGate.crisis => 'crisis',
      LifeNestRouteReviewGate.clinical => 'clinical',
      LifeNestRouteReviewGate.prescription => 'prescription',
      LifeNestRouteReviewGate.parent => 'parent/guardian',
      LifeNestRouteReviewGate.regulatory => 'regulatory',
    };
  }
}

extension LifeNestCanonicalTermLabel on LifeNestCanonicalTerm {
  String get label {
    return switch (this) {
      LifeNestCanonicalTerm.korapay => 'Korapay',
      LifeNestCanonicalTerm.paystack => 'Paystack',
      LifeNestCanonicalTerm.tips => 'Appreciation',
      LifeNestCanonicalTerm.tipping => 'Appreciation setup',
    };
  }
}

class LifeNestRoutePlaceholder {
  final String title;
  final String body;
  final List<LifeNestRouteReviewGate> reviewGates;

  const LifeNestRoutePlaceholder({
    required this.title,
    required this.body,
    required this.reviewGates,
  });
}

class LifeNestUiRoute {
  final String screenId;
  final String wave;
  final String screenName;
  final String path;
  final String sourceArea;
  final LifeNestUiRouteStatus status;
  final List<String> aliases;
  final List<LifeNestRouteReviewGate> reviewGates;
  final List<LifeNestCanonicalTerm> canonicalTerms;
  final String? reviewNote;

  const LifeNestUiRoute({
    required this.screenId,
    required this.wave,
    required this.screenName,
    required this.path,
    required this.sourceArea,
    required this.status,
    this.aliases = const <String>[],
    this.reviewGates = const <LifeNestRouteReviewGate>[],
    this.canonicalTerms = const <LifeNestCanonicalTerm>[],
    this.reviewNote,
  });

  bool get isReviewGated => reviewGates.isNotEmpty;

  LifeNestUiRouteStatus get effectiveStatus {
    if (isReviewGated) {
      return LifeNestUiRouteStatus.reviewGatedPlaceholder;
    }
    return status;
  }

  Uri get deepLinkUri => Uri(scheme: 'lifenest', host: 'app', path: path);

  LifeNestRoutePlaceholder? get placeholder {
    if (!isReviewGated) {
      return null;
    }

    final gateLabels = reviewGates.map((gate) => gate.label).join(', ');
    return LifeNestRoutePlaceholder(
      title: '$screenName placeholder',
      body:
          reviewNote ??
          'This route stays metadata-only until $gateLabels review is approved.',
      reviewGates: reviewGates,
    );
  }

  bool matchesPath(String location) {
    return LifeNestUiRouteRegistry.matchesPattern(path, location) ||
        aliases.any(
          (alias) => LifeNestUiRouteRegistry.matchesPattern(alias, location),
        );
  }
}

class LifeNestDeepLinkFallback {
  final String attemptedLocation;
  final LifeNestDeepLinkFallbackReason reason;
  final LifeNestUiRoute route;

  const LifeNestDeepLinkFallback({
    required this.attemptedLocation,
    required this.reason,
    required this.route,
  });

  String get title => route.screenName;

  String get body {
    return switch (reason) {
      LifeNestDeepLinkFallbackReason.emptyLocation =>
        'The deep link did not include a route target.',
      LifeNestDeepLinkFallbackReason.unknownRoute =>
        'The deep link is missing, expired, unauthorized, or not registered.',
    };
  }
}

class LifeNestRouteResolution {
  final LifeNestUiRoute route;
  final LifeNestDeepLinkFallback? fallback;

  const LifeNestRouteResolution({required this.route, this.fallback});

  bool get isFallback => fallback != null;
  bool get isReviewGated => route.isReviewGated;
  LifeNestRoutePlaceholder? get placeholder => route.placeholder;
}

class LifeNestUiRouteRegistry {
  static const rootShellScreenId = 'S009';
  static const searchOverlayScreenId = 'S010';
  static const fallbackScreenId = 'S012';
  static const fallbackPath = '/deep-link/fallback';

  static const routes = <LifeNestUiRoute>[
    LifeNestUiRoute(
      screenId: 'S001',
      wave: 'Wave 1',
      screenName: 'Splash / Launch',
      path: '/launch',
      sourceArea: 'app shell',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S002',
      wave: 'Wave 1',
      screenName: 'Auth Welcome',
      path: '/auth/welcome',
      sourceArea: 'account',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S003',
      wave: 'Wave 1',
      screenName: 'Sign In',
      path: '/auth/sign-in',
      sourceArea: 'account',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S004',
      wave: 'Wave 1',
      screenName: 'Create Account',
      path: '/auth/create-account',
      sourceArea: 'account',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S005',
      wave: 'Wave 1',
      screenName: 'Verify Contact',
      path: '/auth/verify-contact',
      sourceArea: 'account',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S006',
      wave: 'Wave 1',
      screenName: 'Password Recovery',
      path: '/auth/password-recovery',
      sourceArea: 'account',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S007',
      wave: 'Wave 1',
      screenName: 'Profile Setup',
      path: '/profile/setup',
      sourceArea: 'profile',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S008',
      wave: 'Wave 1',
      screenName: 'District Picker',
      path: '/districts/picker',
      sourceArea: 'districts',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
      reviewGates: <LifeNestRouteReviewGate>[LifeNestRouteReviewGate.nextGen],
      reviewNote:
          'NextGen selection remains guarded until entitlement and consent policy is approved.',
    ),
    LifeNestUiRoute(
      screenId: 'S009',
      wave: 'Wave 1',
      screenName: 'App Shell / Home Tabs',
      path: '/home',
      sourceArea: 'navigation',
      status: LifeNestUiRouteStatus.scaffolded,
      aliases: <String>['/', '/app'],
    ),
    LifeNestUiRoute(
      screenId: 'S010',
      wave: 'Wave 1',
      screenName: 'Global Search',
      path: '/search',
      sourceArea: 'search',
      status: LifeNestUiRouteStatus.scaffolded,
      aliases: <String>['/global-search'],
    ),
    LifeNestUiRoute(
      screenId: 'S011',
      wave: 'Wave 1',
      screenName: 'Notifications Inbox',
      path: '/notifications',
      sourceArea: 'notifications',
      status: LifeNestUiRouteStatus.scaffolded,
    ),
    LifeNestUiRoute(
      screenId: fallbackScreenId,
      wave: 'Wave 1',
      screenName: 'Deep Link Fallback',
      path: fallbackPath,
      sourceArea: 'navigation',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S013',
      wave: 'Wave 2',
      screenName: 'Home Feed',
      path: '/feed/home',
      sourceArea: 'home/feed',
      status: LifeNestUiRouteStatus.scaffolded,
    ),
    LifeNestUiRoute(
      screenId: 'S014',
      wave: 'Wave 2',
      screenName: 'For You Feed',
      path: '/feed/for-you',
      sourceArea: 'feed/discovery',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
      aliases: <String>['/feed'],
    ),
    LifeNestUiRoute(
      screenId: 'S015',
      wave: 'Wave 2',
      screenName: 'Following Feed',
      path: '/feed/following',
      sourceArea: 'feed',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S016',
      wave: 'Wave 2',
      screenName: 'Discovery Highlights',
      path: '/discovery/highlights',
      sourceArea: 'discovery',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S017',
      wave: 'Wave 2',
      screenName: 'LifeNest Wellness Home',
      path: '/districts/wellness',
      sourceArea: 'districts',
      status: LifeNestUiRouteStatus.scaffolded,
    ),
    LifeNestUiRoute(
      screenId: 'S018',
      wave: 'Wave 2',
      screenName: 'ThriveMen Home',
      path: '/districts/thrivemen',
      sourceArea: 'districts',
      status: LifeNestUiRouteStatus.scaffolded,
    ),
    LifeNestUiRoute(
      screenId: 'S019',
      wave: 'Wave 2',
      screenName: 'NextGen Home',
      path: '/districts/nextgen',
      sourceArea: 'districts',
      status: LifeNestUiRouteStatus.scaffolded,
      reviewGates: <LifeNestRouteReviewGate>[
        LifeNestRouteReviewGate.nextGen,
        LifeNestRouteReviewGate.parent,
      ],
      reviewNote:
          'Minor and parent flows remain placeholder metadata until child-safety review is approved.',
    ),
    LifeNestUiRoute(
      screenId: 'S020',
      wave: 'Wave 2',
      screenName: 'MedSphere Home',
      path: '/districts/medsphere',
      sourceArea: 'healthcare/districts',
      status: LifeNestUiRouteStatus.scaffolded,
      reviewGates: <LifeNestRouteReviewGate>[LifeNestRouteReviewGate.clinical],
      reviewNote:
          'Healthcare district copy stays review-gated until clinical content boundaries are approved.',
    ),
    LifeNestUiRoute(
      screenId: 'S021',
      wave: 'Wave 2',
      screenName: 'HerbalNest Home',
      path: '/districts/herbalnest',
      sourceArea: 'districts/storefronts',
      status: LifeNestUiRouteStatus.scaffolded,
      reviewGates: <LifeNestRouteReviewGate>[
        LifeNestRouteReviewGate.regulatory,
      ],
      reviewNote:
          'Herbal wellness copy uses regulatory placeholder metadata until product-claim review is approved.',
    ),
    LifeNestUiRoute(
      screenId: 'S022',
      wave: 'Wave 2',
      screenName: 'FitCircle Home',
      path: '/districts/fitcircle',
      sourceArea: 'districts',
      status: LifeNestUiRouteStatus.scaffolded,
    ),
    LifeNestUiRoute(
      screenId: 'S023',
      wave: 'Wave 2',
      screenName: 'District Detail',
      path: '/districts/:districtId',
      sourceArea: 'districts',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S024',
      wave: 'Wave 2',
      screenName: 'Topic Detail',
      path: '/topics/:topicId',
      sourceArea: 'discovery',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S025',
      wave: 'Wave 2',
      screenName: 'Creator Profile Preview',
      path: '/creators/:creatorId/preview',
      sourceArea: 'profile/creator',
      status: LifeNestUiRouteStatus.scaffolded,
      canonicalTerms: <LifeNestCanonicalTerm>[LifeNestCanonicalTerm.tips],
    ),
    LifeNestUiRoute(
      screenId: 'S026',
      wave: 'Wave 2',
      screenName: 'Content Detail',
      path: '/content/:contentId',
      sourceArea: 'feed',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
      reviewGates: <LifeNestRouteReviewGate>[LifeNestRouteReviewGate.clinical],
      reviewNote:
          'Health content detail routes stay in placeholder mode until clinical review status is available.',
    ),
    LifeNestUiRoute(
      screenId: 'S027',
      wave: 'Wave 3',
      screenName: 'Live Lobby',
      path: '/live',
      sourceArea: 'live/rooms',
      status: LifeNestUiRouteStatus.scaffolded,
      aliases: <String>['/rooms'],
    ),
    LifeNestUiRoute(
      screenId: 'S028',
      wave: 'Wave 3',
      screenName: 'Live Room Viewer',
      path: '/live/rooms/:roomId',
      sourceArea: 'live',
      status: LifeNestUiRouteStatus.scaffolded,
      aliases: <String>['/rooms/:roomId'],
      canonicalTerms: <LifeNestCanonicalTerm>[
        LifeNestCanonicalTerm.tips,
        LifeNestCanonicalTerm.tipping,
      ],
    ),
    LifeNestUiRoute(
      screenId: 'S029',
      wave: 'Wave 3',
      screenName: 'Live Room Host',
      path: '/live/rooms/:roomId/host',
      sourceArea: 'live',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S030',
      wave: 'Wave 3',
      screenName: 'Request To Speak',
      path: '/live/rooms/:roomId/request-to-speak',
      sourceArea: 'live',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S031',
      wave: 'Wave 3',
      screenName: 'Live Appreciation Sheet',
      path: '/live/rooms/:roomId/tips',
      sourceArea: 'tipping/live',
      status: LifeNestUiRouteStatus.scaffolded,
      aliases: <String>['/rooms/:roomId/tips'],
      canonicalTerms: <LifeNestCanonicalTerm>[
        LifeNestCanonicalTerm.korapay,
        LifeNestCanonicalTerm.paystack,
        LifeNestCanonicalTerm.tips,
        LifeNestCanonicalTerm.tipping,
      ],
    ),
    LifeNestUiRoute(
      screenId: 'S032',
      wave: 'Wave 3',
      screenName: 'Live Reconnect',
      path: '/live/reconnect',
      sourceArea: 'live',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S033',
      wave: 'Wave 3',
      screenName: 'Support Group Directory',
      path: '/support/groups',
      sourceArea: 'support/community',
      status: LifeNestUiRouteStatus.scaffolded,
    ),
    LifeNestUiRoute(
      screenId: 'S034',
      wave: 'Wave 3',
      screenName: 'Support Group Detail',
      path: '/support/groups/:groupId',
      sourceArea: 'support/community',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S035',
      wave: 'Wave 3',
      screenName: 'Anonymous Support Thread',
      path: '/support/threads/:threadId/anonymous',
      sourceArea: 'support/community',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S036',
      wave: 'Wave 3',
      screenName: 'Support Group Live Session',
      path: '/support/groups/:groupId/live',
      sourceArea: 'support/live',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
      reviewGates: <LifeNestRouteReviewGate>[LifeNestRouteReviewGate.crisis],
      reviewNote:
          'Support live crisis escalation affordances stay as placeholder metadata until safety routing is approved.',
    ),
    LifeNestUiRoute(
      screenId: 'S037',
      wave: 'Wave 3',
      screenName: 'Support Moderator Queue',
      path: '/support/moderation',
      sourceArea: 'support/moderation',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S038',
      wave: 'Wave 3',
      screenName: 'Replay Library',
      path: '/replays',
      sourceArea: 'replays/live',
      status: LifeNestUiRouteStatus.scaffolded,
    ),
    LifeNestUiRoute(
      screenId: 'S039',
      wave: 'Wave 3',
      screenName: 'Replay Detail',
      path: '/replays/:replayId',
      sourceArea: 'replays/live',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
      canonicalTerms: <LifeNestCanonicalTerm>[LifeNestCanonicalTerm.tips],
    ),
    LifeNestUiRoute(
      screenId: 'S040',
      wave: 'Wave 3',
      screenName: 'Replay Processing',
      path: '/replays/:replayId/processing',
      sourceArea: 'replays/live',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S041',
      wave: 'Wave 3',
      screenName: 'Replay Locked',
      path: '/replays/:replayId/locked',
      sourceArea: 'replays/live',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S042',
      wave: 'Wave 3',
      screenName: 'Creator Studio Home',
      path: '/creator/studio',
      sourceArea: 'creator/creator_studio',
      status: LifeNestUiRouteStatus.scaffolded,
    ),
    LifeNestUiRoute(
      screenId: 'S043',
      wave: 'Wave 3',
      screenName: 'Creator Content Manager',
      path: '/creator/content',
      sourceArea: 'creator/creator_studio',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S044',
      wave: 'Wave 3',
      screenName: 'Creator Scheduling',
      path: '/creator/scheduling',
      sourceArea: 'creator/creator_studio',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S045',
      wave: 'Wave 4',
      screenName: 'Wallet Overview',
      path: '/wallet',
      sourceArea: 'wallet',
      status: LifeNestUiRouteStatus.scaffolded,
      aliases: <String>['/wallet/overview'],
    ),
    LifeNestUiRoute(
      screenId: 'S046',
      wave: 'Wave 4',
      screenName: 'Add Money / Payment Method',
      path: '/wallet/add-money',
      sourceArea: 'wallet',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
      canonicalTerms: <LifeNestCanonicalTerm>[
        LifeNestCanonicalTerm.korapay,
        LifeNestCanonicalTerm.paystack,
      ],
    ),
    LifeNestUiRoute(
      screenId: 'S047',
      wave: 'Wave 4',
      screenName: 'Payment Provider Choice',
      path: '/wallet/payments/providers',
      sourceArea: 'wallet',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
      canonicalTerms: <LifeNestCanonicalTerm>[
        LifeNestCanonicalTerm.korapay,
        LifeNestCanonicalTerm.paystack,
      ],
    ),
    LifeNestUiRoute(
      screenId: 'S048',
      wave: 'Wave 4',
      screenName: 'Payment Status',
      path: '/wallet/payments/status/:paymentId',
      sourceArea: 'wallet',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
      aliases: <String>['/payments/:paymentId/status'],
      canonicalTerms: <LifeNestCanonicalTerm>[
        LifeNestCanonicalTerm.korapay,
        LifeNestCanonicalTerm.paystack,
      ],
    ),
    LifeNestUiRoute(
      screenId: 'S049',
      wave: 'Wave 4',
      screenName: 'Transaction Detail',
      path: '/wallet/transactions/:transactionId',
      sourceArea: 'wallet',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
      canonicalTerms: <LifeNestCanonicalTerm>[
        LifeNestCanonicalTerm.korapay,
        LifeNestCanonicalTerm.paystack,
      ],
    ),
    LifeNestUiRoute(
      screenId: 'S050',
      wave: 'Wave 4',
      screenName: 'Appreciation History',
      path: '/wallet/tips',
      sourceArea: 'wallet/tipping',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
      canonicalTerms: <LifeNestCanonicalTerm>[
        LifeNestCanonicalTerm.tips,
        LifeNestCanonicalTerm.tipping,
      ],
    ),
    LifeNestUiRoute(
      screenId: 'S051',
      wave: 'Wave 4',
      screenName: 'Payouts Overview',
      path: '/wallet/payouts',
      sourceArea: 'wallet/creator_economy',
      status: LifeNestUiRouteStatus.scaffolded,
    ),
    LifeNestUiRoute(
      screenId: 'S052',
      wave: 'Wave 4',
      screenName: 'Payout Request',
      path: '/wallet/payouts/request',
      sourceArea: 'wallet/creator_economy',
      status: LifeNestUiRouteStatus.scaffolded,
    ),
    LifeNestUiRoute(
      screenId: 'S053',
      wave: 'Wave 4',
      screenName: 'Payout Review Status',
      path: '/wallet/payouts/:payoutId/review',
      sourceArea: 'wallet/creator_economy',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S054',
      wave: 'Wave 4',
      screenName: 'Storefront Directory',
      path: '/storefronts',
      sourceArea: 'storefronts',
      status: LifeNestUiRouteStatus.scaffolded,
    ),
    LifeNestUiRoute(
      screenId: 'S055',
      wave: 'Wave 4',
      screenName: 'Storefront Catalog',
      path: '/storefronts/:storefrontId/catalog',
      sourceArea: 'storefronts',
      status: LifeNestUiRouteStatus.scaffolded,
    ),
    LifeNestUiRoute(
      screenId: 'S056',
      wave: 'Wave 4',
      screenName: 'Product Detail',
      path: '/storefronts/products/:productId',
      sourceArea: 'storefronts',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
      reviewGates: <LifeNestRouteReviewGate>[
        LifeNestRouteReviewGate.regulatory,
      ],
      reviewNote:
          'Product claim copy remains regulatory placeholder metadata until review is approved.',
    ),
    LifeNestUiRoute(
      screenId: 'S057',
      wave: 'Wave 4',
      screenName: 'Cart',
      path: '/cart',
      sourceArea: 'storefronts',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S058',
      wave: 'Wave 4',
      screenName: 'Checkout',
      path: '/checkout',
      sourceArea: 'storefronts/wallet',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
      canonicalTerms: <LifeNestCanonicalTerm>[
        LifeNestCanonicalTerm.korapay,
        LifeNestCanonicalTerm.paystack,
      ],
    ),
    LifeNestUiRoute(
      screenId: 'S059',
      wave: 'Wave 4',
      screenName: 'Order Status',
      path: '/orders/:orderId/status',
      sourceArea: 'storefronts/wallet',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S060',
      wave: 'Wave 4',
      screenName: 'Consultation Directory',
      path: '/consultations',
      sourceArea: 'consultations/professionals',
      status: LifeNestUiRouteStatus.scaffolded,
      aliases: <String>['/healthcare/professionals'],
      reviewGates: <LifeNestRouteReviewGate>[LifeNestRouteReviewGate.clinical],
      reviewNote:
          'Consultation discovery remains placeholder metadata until clinical directory policy is approved.',
    ),
    LifeNestUiRoute(
      screenId: 'S061',
      wave: 'Wave 4',
      screenName: 'Professional Profile',
      path: '/professionals/:professionalId',
      sourceArea: 'professionals',
      status: LifeNestUiRouteStatus.scaffolded,
      reviewGates: <LifeNestRouteReviewGate>[LifeNestRouteReviewGate.clinical],
      reviewNote:
          'Professional profiles stay clinical placeholders until credential display rules are approved.',
    ),
    LifeNestUiRoute(
      screenId: 'S062',
      wave: 'Wave 4',
      screenName: 'Book Consultation',
      path: '/consultations/book',
      sourceArea: 'consultations/appointments',
      status: LifeNestUiRouteStatus.scaffolded,
      reviewGates: <LifeNestRouteReviewGate>[LifeNestRouteReviewGate.clinical],
      reviewNote:
          'Booking intake and upload copy remain clinical placeholders until review is approved.',
    ),
    LifeNestUiRoute(
      screenId: 'S063',
      wave: 'Wave 5',
      screenName: 'Consultation Detail',
      path: '/consultations/:consultationId',
      sourceArea: 'consultations/appointments',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
      reviewGates: <LifeNestRouteReviewGate>[LifeNestRouteReviewGate.clinical],
      reviewNote:
          'Consultation lifecycle detail remains review-gated until clinical and messaging boundaries are approved.',
    ),
    LifeNestUiRoute(
      screenId: 'S064',
      wave: 'Wave 5',
      screenName: 'Video Consultation Lobby',
      path: '/consultations/:consultationId/video-lobby',
      sourceArea: 'consultations',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
      reviewGates: <LifeNestRouteReviewGate>[LifeNestRouteReviewGate.clinical],
      reviewNote:
          'Video consent and device-check copy remains clinical placeholder metadata.',
    ),
    LifeNestUiRoute(
      screenId: 'S065',
      wave: 'Wave 5',
      screenName: 'Video Consultation Session',
      path: '/consultations/:consultationId/video',
      sourceArea: 'consultations',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
      reviewGates: <LifeNestRouteReviewGate>[LifeNestRouteReviewGate.clinical],
      reviewNote:
          'Clinical session routing stays placeholder-only until approved retry and safety copy exists.',
    ),
    LifeNestUiRoute(
      screenId: 'S066',
      wave: 'Wave 5',
      screenName: 'Prescription Detail',
      path: '/consultations/prescriptions/:prescriptionId',
      sourceArea: 'consultations',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
      reviewGates: <LifeNestRouteReviewGate>[
        LifeNestRouteReviewGate.clinical,
        LifeNestRouteReviewGate.prescription,
      ],
      reviewNote:
          'Prescription routes are read-only placeholders until lifecycle and clinician-signature policy is approved.',
    ),
    LifeNestUiRoute(
      screenId: 'S067',
      wave: 'Wave 5',
      screenName: 'Healthcare Facility Directory',
      path: '/healthcare/facilities',
      sourceArea: 'hospitals/laboratories/search',
      status: LifeNestUiRouteStatus.scaffolded,
      aliases: <String>['/medical/facilities'],
      reviewGates: <LifeNestRouteReviewGate>[LifeNestRouteReviewGate.clinical],
      reviewNote:
          'Facility directories stay clinical placeholders until data freshness and verification rules are approved.',
    ),
    LifeNestUiRoute(
      screenId: 'S068',
      wave: 'Wave 5',
      screenName: 'Healthcare Facility Profile',
      path: '/healthcare/facilities/:facilityId',
      sourceArea: 'hospitals/laboratories/professionals',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
      aliases: <String>['/medical/facilities/:facilityId'],
      reviewGates: <LifeNestRouteReviewGate>[LifeNestRouteReviewGate.clinical],
      reviewNote:
          'Facility profile routes remain placeholders until clinical directory metadata is approved.',
    ),
    LifeNestUiRoute(
      screenId: 'S069',
      wave: 'Wave 5',
      screenName: 'Verification Submission',
      path: '/verification/submit',
      sourceArea: 'trust/moderation',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S070',
      wave: 'Wave 5',
      screenName: 'Verification Appeal',
      path: '/verification/appeals/:appealId',
      sourceArea: 'trust/moderation',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S071',
      wave: 'Wave 5',
      screenName: 'Crisis Support',
      path: '/support/crisis',
      sourceArea: 'support/trust',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
      aliases: <String>['/crisis'],
      reviewGates: <LifeNestRouteReviewGate>[
        LifeNestRouteReviewGate.crisis,
        LifeNestRouteReviewGate.clinical,
      ],
      reviewNote:
          'Crisis support routing remains placeholder metadata until approved destinations, availability copy, and escalation events exist.',
    ),
    LifeNestUiRoute(
      screenId: 'S072',
      wave: 'Wave 5',
      screenName: 'Report Content',
      path: '/reports/new',
      sourceArea: 'moderation/trust',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S073',
      wave: 'Wave 5',
      screenName: 'Moderation Case Detail',
      path: '/moderation/cases/:caseId',
      sourceArea: 'moderation/trust',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S074',
      wave: 'Wave 5',
      screenName: 'Admin Dashboard',
      path: '/admin',
      sourceArea: 'moderation/trust/analytics',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S075',
      wave: 'Wave 5',
      screenName: 'Analytics Overview',
      path: '/analytics',
      sourceArea: 'analytics',
      status: LifeNestUiRouteStatus.scaffolded,
    ),
    LifeNestUiRoute(
      screenId: 'S076',
      wave: 'Wave 5',
      screenName: 'Creator Metrics',
      path: '/creators/:creatorId/metrics',
      sourceArea: 'analytics/creator_dashboard',
      status: LifeNestUiRouteStatus.scaffolded,
      canonicalTerms: <LifeNestCanonicalTerm>[LifeNestCanonicalTerm.tips],
    ),
    LifeNestUiRoute(
      screenId: 'S077',
      wave: 'Wave 6',
      screenName: 'Settings',
      path: '/settings',
      sourceArea: 'settings',
      status: LifeNestUiRouteStatus.scaffolded,
    ),
    LifeNestUiRoute(
      screenId: 'S078',
      wave: 'Wave 6',
      screenName: 'Privacy And Consent',
      path: '/settings/privacy-consent',
      sourceArea: 'settings/profile',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S079',
      wave: 'Wave 6',
      screenName: 'Parent/Guardian Consent',
      path: '/settings/parent-guardian-consent',
      sourceArea: 'nextgen/settings',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
      reviewGates: <LifeNestRouteReviewGate>[
        LifeNestRouteReviewGate.nextGen,
        LifeNestRouteReviewGate.parent,
      ],
      reviewNote:
          'Parent and guardian consent routes remain placeholders until child-safety policy and review trail contracts are approved.',
    ),
    LifeNestUiRoute(
      screenId: 'S080',
      wave: 'Wave 6',
      screenName: 'Direct Messages',
      path: '/messages',
      sourceArea: 'profile/notifications',
      status: LifeNestUiRouteStatus.sourceOnlyPlanned,
    ),
    LifeNestUiRoute(
      screenId: 'S081',
      wave: 'Wave 6',
      screenName: 'Protected Checkout',
      path: '/protected-checkout',
      sourceArea: 'protected-transactions/checkout',
      status: LifeNestUiRouteStatus.scaffolded,
      aliases: <String>['/checkout/protected'],
      canonicalTerms: <LifeNestCanonicalTerm>[
        LifeNestCanonicalTerm.korapay,
        LifeNestCanonicalTerm.paystack,
      ],
    ),
    LifeNestUiRoute(
      screenId: 'S082',
      wave: 'Wave 6',
      screenName: 'Escrow Detail',
      path: '/protected-transactions/:transactionId',
      sourceArea: 'protected-transactions/escrow',
      status: LifeNestUiRouteStatus.scaffolded,
    ),
    LifeNestUiRoute(
      screenId: 'S083',
      wave: 'Wave 6',
      screenName: 'QR And PIN Release',
      path: '/protected-transactions/:transactionId/release',
      sourceArea: 'protected-transactions/release',
      status: LifeNestUiRouteStatus.scaffolded,
    ),
    LifeNestUiRoute(
      screenId: 'S084',
      wave: 'Wave 6',
      screenName: 'Protected Dispute',
      path: '/protected-transactions/:transactionId/dispute',
      sourceArea: 'protected-transactions/disputes',
      status: LifeNestUiRouteStatus.scaffolded,
    ),
    LifeNestUiRoute(
      screenId: 'S085',
      wave: 'Wave 6',
      screenName: 'Visit Safety',
      path: '/visit-safety',
      sourceArea: 'visit-safety',
      status: LifeNestUiRouteStatus.scaffolded,
    ),
  ];

  const LifeNestUiRouteRegistry._();

  static LifeNestRouteResolution resolve(String? location) {
    final normalized = normalizeLocation(location);
    if (normalized.isEmpty) {
      return _fallback(
        location ?? '',
        LifeNestDeepLinkFallbackReason.emptyLocation,
      );
    }

    final byScreenId = findByScreenId(normalized);
    if (byScreenId != null) {
      return LifeNestRouteResolution(route: byScreenId);
    }

    for (final route in routes) {
      if (route.matchesPath(normalized)) {
        return LifeNestRouteResolution(route: route);
      }
    }

    return _fallback(normalized, LifeNestDeepLinkFallbackReason.unknownRoute);
  }

  static LifeNestRouteResolution resolveUri(Uri uri) {
    return resolve(uri.toString());
  }

  static LifeNestUiRoute? findByScreenId(String screenId) {
    final normalized = screenId.trim().toUpperCase();
    for (final route in routes) {
      if (route.screenId == normalized) {
        return route;
      }
    }
    return null;
  }

  static String normalizeLocation(String? location) {
    final trimmed = location?.trim() ?? '';
    if (trimmed.isEmpty) {
      return '';
    }

    if (_isScreenId(trimmed)) {
      return trimmed.toUpperCase();
    }

    final parsed = Uri.tryParse(trimmed);
    var path = trimmed;

    if (parsed != null) {
      if (parsed.hasScheme) {
        path = parsed.path;
        if (path.isEmpty && parsed.host.isNotEmpty && parsed.host != 'app') {
          path = '/${parsed.host}';
        }
      } else if (trimmed.startsWith('/') &&
          (trimmed.contains('?') || trimmed.contains('#'))) {
        path = parsed.path;
      }
    }

    if (path.isEmpty) {
      return '';
    }

    if (!path.startsWith('/')) {
      path = '/$path';
    }

    while (path.length > 1 && path.endsWith('/')) {
      path = path.substring(0, path.length - 1);
    }

    return path;
  }

  static bool matchesPattern(String pattern, String location) {
    final normalizedPattern = normalizeLocation(pattern);
    final normalizedLocation = normalizeLocation(location);

    final patternSegments = _pathSegments(normalizedPattern);
    final locationSegments = _pathSegments(normalizedLocation);
    if (patternSegments.length != locationSegments.length) {
      return false;
    }

    for (var index = 0; index < patternSegments.length; index += 1) {
      final patternSegment = patternSegments[index];
      final locationSegment = locationSegments[index];
      if (patternSegment.startsWith(':') && locationSegment.isNotEmpty) {
        continue;
      }
      if (patternSegment.toLowerCase() != locationSegment.toLowerCase()) {
        return false;
      }
    }

    return true;
  }

  static LifeNestRouteResolution _fallback(
    String attemptedLocation,
    LifeNestDeepLinkFallbackReason reason,
  ) {
    final fallbackRoute = findByScreenId(fallbackScreenId);
    if (fallbackRoute == null) {
      throw StateError('Missing LifeNest fallback route $fallbackScreenId.');
    }

    return LifeNestRouteResolution(
      route: fallbackRoute,
      fallback: LifeNestDeepLinkFallback(
        attemptedLocation: attemptedLocation,
        reason: reason,
        route: fallbackRoute,
      ),
    );
  }

  static bool _isScreenId(String value) {
    final normalized = value.trim().toUpperCase();
    if (normalized.length != 4 || !normalized.startsWith('S')) {
      return false;
    }

    return int.tryParse(normalized.substring(1)) != null;
  }

  static List<String> _pathSegments(String path) {
    if (path == '/') {
      return const <String>[];
    }
    return path.split('/').where((segment) => segment.isNotEmpty).toList();
  }
}
