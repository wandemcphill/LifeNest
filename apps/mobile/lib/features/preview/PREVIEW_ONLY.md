# Preview-only stubs

These files are leftover previews. They are not routed LifeNest surfaces, and their copy is not live product behavior. Routed screens are the registry and dispatcher.

## Fake stubs

Hard-coded rows and older screens. Do not treat their copy as live product data.

- `lib/features/thrivemen/screens/thrivemen_home.dart`
- `lib/features/storefronts/storefront_screen.dart` (older grid; member storefronts use `ui/storefront_route_screens.dart`)
- `lib/features/home/home_screen.dart`
- `lib/features/home/lifenest_home_screen.dart`
- `lib/features/feed/screens/feed_screen.dart`
- `lib/features/discovery/discovery_screen.dart`
- `lib/features/discovery/screens/discovery_screen.dart`
- `lib/features/chat/screens/chat_screen.dart` (quarantined; invented Anonymous User rows were removed and this screen is not a dispatcher route)
- `lib/features/chat/data/chat_attachment_repository.dart` (quarantined; storage can upload a chat attachment asset, but Nest direct messages have no attachment route, so the inbox does not call it)
- `lib/features/preview/ui/wave_preview_hub.dart`

## Wave shells

Static wave shells with sample metrics and cards. They are not dispatcher routes.

- `lib/features/wave3/ui/community_learning_shells.dart`
- `lib/features/wave4/ui/commerce_creator_shells.dart`
- `lib/features/wave5/ui/healthcare_shells.dart`
- `lib/features/wave6/ui/operations_profile_shells.dart`

Leave them in place while tests or older imports may still refer to them.

As of the 2026-12-05 care unlock, NextGen, crisis, clinical, prescription, parent/guardian, and herbal routes are unlocked in the registry/dispatcher. Prefer those routed screens over anything listed here.
