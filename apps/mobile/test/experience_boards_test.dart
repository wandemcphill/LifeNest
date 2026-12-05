import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/feed/data/nestreel_repository.dart';
import 'package:lifenest_mobile/features/feed/ui/fyp_reels_shell.dart';
import 'package:lifenest_mobile/features/live/data/live_room_repository.dart';
import 'package:lifenest_mobile/features/live/data/replay_repository.dart';
import 'package:lifenest_mobile/features/live/data/support_group_repository.dart';
import 'package:lifenest_mobile/features/profile/ui/profile_dashboard.dart';
import 'package:lifenest_mobile/features/rooms/ui/live_rooms_board.dart';
import 'package:lifenest_mobile/features/wallet/data/wallet_repository.dart';

void main() {
  testWidgets('feed renders the repository story instead of static copy', (
    tester,
  ) async {
    final repository = _FeedReels();
    await tester.pumpWidget(
      MaterialApp(home: FypReelsShell(repository: repository)),
    );
    await tester.pumpAndSettle();

    expect(repository.fetchCount, 1);
    expect(find.text('Clinic questions before a checkup'), findsWidgets);
    expect(find.textContaining('Static creator prompt'), findsNothing);
  });

  testWidgets('following mode does not reuse the ranked for-you feed', (
    tester,
  ) async {
    final repository = _FeedReels();
    await tester.pumpWidget(
      MaterialApp(home: FollowingFeedScreen(repository: repository)),
    );
    await tester.pumpAndSettle();

    expect(repository.fetchCount, 0);
    expect(find.text('No followed stories'), findsOneWidget);
    expect(find.text('Clinic questions before a checkup'), findsNothing);
  });

  testWidgets('rooms render the live room record', (tester) async {
    final rooms = _Rooms();
    await tester.pumpWidget(
      MaterialApp(
        home: LiveRoomsBoard(
          liveRoomRepository: rooms,
          supportGroupRepository: _Groups(),
          replayRepository: _Replays(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(rooms.listCount, 1);
    expect(find.text('Evening circle'), findsOneWidget);
    expect(find.text('Community learning shells'), findsNothing);
  });

  testWidgets('profile renders the wallet record', (tester) async {
    final wallet = _Wallet();
    await tester.pumpWidget(
      MaterialApp(
        onGenerateRoute: (settings) => MaterialPageRoute(
          builder: (_) => const SizedBox.shrink(),
          settings: settings,
        ),
        home: ProfileDashboard(
          walletRepository: wallet,
          accountId: 'account-1',
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(wallet.reads, 1);
    expect(find.textContaining('42.5'), findsOneWidget);
    await tester.scrollUntilVisible(find.text('Payout readiness'), 300);
    expect(find.text('Wallet activity'), findsOneWidget);
    expect(find.text('Payout readiness'), findsOneWidget);
    await tester.scrollUntilVisible(find.text('Account routes'), 300);
    expect(find.text('Account routes'), findsOneWidget);
    expect(find.text('Creator & Commerce'), findsNothing);
  });
}

class _FeedReels extends NestReelRepository {
  _FeedReels() : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  int fetchCount = 0;

  @override
  Future<NestReelFeedResponse> fetchFeed({
    String category = 'vively',
    String? cursor,
    int limit = 5,
  }) async {
    fetchCount += 1;
    return NestReelFeedResponse(
      strategy: 'vertical_contextual_continuity',
      category: category,
      generatedAt: '2026-12-01T00:00:00.000Z',
      maxDurationSeconds: 180,
      items: [
        NestReelFeedItem(
          id: 'reel-test-001',
          title: 'Clinic questions before a checkup',
          caption: 'A question, not a diagnosis.',
          category: category,
          adjacentCategory: 'thrivemen',
          durationSeconds: 40,
          creator: const NestReelCreatorSummary(
            id: 'creator-test-001',
            displayName: 'Dr. Test Creator',
            trustTier: 'verified_educator',
            verified: true,
          ),
          tags: const ['questions'],
          thumbnailTone: 'blue',
          aiConfidence: 0.5,
          professionalEscalationAvailable: false,
          moderation: const NestReelModerationSummary(
            status: 'approved',
            healthClaimReviewRequired: false,
            amplificationAllowed: true,
            publicLabel: 'Verified Educator',
          ),
          visibility: const NestReelVisibility(
            poweredBy: 'nestpulse',
            ordering: 'healthcare_safety_ranked',
          ),
        ),
      ],
    );
  }
}

class _Rooms extends LiveRoomRepository {
  _Rooms() : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  int listCount = 0;

  @override
  Future<List<LiveRoom>> listRooms() async {
    listCount += 1;
    return [
      LiveRoom.fromJson(<String, Object?>{
        'id': 'room-1',
        'roomNumber': 7,
        'title': 'Evening circle',
        'creatorId': 'host',
        'visibility': 'public',
        'mode': 'live',
        'threadOnly': false,
        'supportMode': false,
        'platform': 'LifeNest',
        'participants': <Object?>[],
        'participantCount': 2,
        'stage': <String, Object?>{},
        'requests': <Object?>[],
        'thread': <Object?>[],
        'createdAt': '2026-12-01T00:00:00.000Z',
      }),
    ];
  }
}

class _Groups extends SupportGroupRepository {
  _Groups() : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  @override
  Future<List<SupportGroup>> listSupportGroups() async => const [];
}

class _Replays extends ReplayRepository {
  _Replays() : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  @override
  Future<List<ReplayRecord>> listReplays({String? roomId}) async => const [];
}

class _Wallet extends WalletRepository {
  _Wallet() : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  int reads = 0;

  @override
  Future<WalletBalance> getWallet(
    String accountId, {
    String accountType = WalletAccountTypes.customer,
  }) async {
    reads += 1;
    return WalletBalance(
      accountId: accountId,
      accountType: accountType,
      availableBalance: 42.5,
      pendingBalance: 0,
      currency: 'NGN',
      ledger: const [],
    );
  }

  @override
  Future<List<WalletLedgerEntry>> getLedger(String accountId) async {
    return const [
      WalletLedgerEntry(
        id: 'ledger-1',
        sequence: 1,
        accountId: 'account-1',
        accountType: WalletAccountTypes.customer,
        direction: 'credit',
        amount: 42.5,
        currency: 'NGN',
        balanceAfter: 42.5,
        reference: 'wallet-credit-1',
        reason: 'member_support',
        previousHash: '0',
        hash: '1',
        createdAt: '2026-12-04T00:00:00.000Z',
      ),
    ];
  }

  @override
  Future<List<WalletPayout>> listPayouts({String? accountId}) async {
    return const [
      WalletPayout(
        id: 'payout-1',
        reference: 'payout-ref-1',
        accountId: 'account-1',
        accountType: WalletAccountTypes.customer,
        amount: 20,
        currency: 'NGN',
        status: WalletPayoutStatuses.requested,
        requestedAt: '2026-12-04T00:00:00.000Z',
        updatedAt: '2026-12-04T00:00:00.000Z',
        ledgerEntry: WalletLedgerEntry(
          id: 'ledger-payout-1',
          sequence: 2,
          accountId: 'account-1',
          accountType: WalletAccountTypes.customer,
          direction: 'debit',
          amount: 20,
          currency: 'NGN',
          balanceAfter: 22.5,
          reference: 'payout-ref-1',
          reason: 'payout_request',
          previousHash: '1',
          hash: '2',
          createdAt: '2026-12-04T00:00:00.000Z',
        ),
        history: [],
      ),
    ];
  }
}
