#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';

const DEFAULT_TARGETS = [
  'apps/api/src/modules',
  'apps/mobile/lib',
  'packages/contracts/src',
];

const ARTIFACT_WARNING_TARGETS = ['artifacts'];

const HARD_PROHIBITED_PATTERNS = [
  {
    id: 'VIRAL_SCORE',
    pattern: /\bviral(?:Score|Rank|Ranking|Boost|Factor)\b/i,
    message: 'Viral ranking signals are prohibited in healthcare NestReel ranking paths.',
  },
  {
    id: 'ENGAGEMENT_VELOCITY',
    pattern: /\bengagementVelocity\b|\bengagement\s+velocity\b/i,
    message: 'Engagement velocity is prohibited as healthcare NestReel ranking authority.',
  },
  {
    id: 'HOT_DEAL_BOOST',
    pattern: /\bhotDealBoost\b|\bhot\s+deal\s+boost\b/i,
    message: 'hotDealBoost is commerce ranking vocabulary and is prohibited here.',
  },
  {
    id: 'CHEAP_ITEM_BOOST',
    pattern: /\bcheapItemBoost\b|\bcheap\s+item\s+boost\b/i,
    message: 'cheapItemBoost is commerce ranking vocabulary and is prohibited here.',
  },
  {
    id: 'MERCHANT_INFLUENCE',
    pattern: /\bmerchant(?:Influence|Boost|Rank|Authority)\b|\bmerchant\s+(influence|boost|rank|authority)\b/i,
    message: 'Merchant ranking authority is marketplace vocabulary and is prohibited here.',
  },
  {
    id: 'CART_CTA',
    pattern: /\bcartCTA\b|\bcart_cta\b|\bCartCta\b|\baddToCart\b|\badd_to_cart\b/i,
    message: 'cartCTA is marketplace vocabulary and is prohibited here.',
  },
];

const TEXT_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.mjs', '.dart']);

const RANKING_CONTEXT_PATTERN =
  /\b(rank|ranking|ranker|score|scoring|weight|weighted|sort|orderBy|recommend|recommendation|candidate|authority|primary|feed|fyp|visibility|amplification)\b/i;
const PRIMARY_RANKING_CONTEXT_PATTERN =
  /\b(primary|rank|ranking|ranker|score|scoring|sort|orderBy|authority|weight|weighted|recommend|candidate)\b/i;
const SAFETY_CONTEXT_PATTERN =
  /\b(safety|misinformation|moderation|guardrail|gate|eligible|eligibility|blocked|block|allowed|trust|healthcare|medical|amplification|visibility)\b/i;
const UNSAFE_SOCIAL_PRIMITIVE_PATTERN =
  /\b(trending|viral|hot|growth\s*hack|growthHack)\b/i;
const POPULARITY_AUTHORITY_PATTERN =
  /\b(followCount|followerCount|followersCount|follow\s+count|follower\s+count|rawPopularity|popularityScore|popularity|likeCount|viewCount|shareCount)\b/i;
const COMMERCE_LEAKAGE_PATTERN =
  /\b(checkout|cart|cartCTA|cart_cta|addToCart|add_to_cart|merchant|merchantBoost|merchantRank|merchantInfluence|merchantAuthority|commerceBoost|productBoost|skuBoost|hotDealBoost|cheapItemBoost)\b/i;
const EXACT_RUNTIME_FORBIDDEN_PATTERN =
  /\b(NestPulse\s+score|AI\s+confidence\s+visible|ranker\s+score)\b/i;
const USER_FACING_RAW_LANGUAGE_PATTERN =
  /\b(raw\s+score|AI\s+confidence(?:\s+visible)?|ranker(?:\s+score)?|audit(?:\s+(?:trail|reason|log|code))?|misinformation[_\s-]*score|reason[_\s-]*code)\b/i;
const PUBLIC_NESTREEL_FIELD_LEAK_PATTERN =
  /\b(ranker_score|rankerScore|education_score|educationScore|trust_score_raw|trustScoreRaw|misinformation_score|misinformationScore|misinformationRisk|moderation_reason_code|moderationReasonCode|reason_code|reasonCode|auditReasons|rankReasons|ranker|auditLogId|visibilityScore|visibilitySignals|visibilityReasons|rawScore|scoreBreakdown|tip_total|tipTotal|boost_count|boostCount|boostCoins|tipSupport|diminishingBoost|boostContribution|boostEffectiveScore|amountCoins|creatorEarnings|walletState|walletBalance)\b|visibility\.score/;
const SOCIAL_GROWTH_RUNTIME_PATTERN =
  /\b(trending|viral|hot|popular|growth\s*hack|growthHack)\b/i;
const ROOMS_VIEWER_PATTERN =
  /\b(viewer_count|viewerCount|viewers?|watching_now|watchingNow|attending_count|attendingCount)\b/i;
const VIVELY_RUNTIME_PATTERN = /\bVively\b/;
const TIP_COPY_PATTERN = /\b(Tip|Tips|Tipping)\b/;
const TIP_BOOST_AUTHORITY_PATTERN =
  /\b(tipSupport|tipSupportDelta|tipCoins|tip_total|tipTotal|tipAmount|tipFrequency|tipVolume|appreciationAmount|appreciationCount|appreciationTotal|boostCoins|boost_count|boostCount|boostAmount|boostSpend|boost_spend|boostEffectiveScore|boostContribution|diminishingBoost|amountCoins|creatorEarnings|walletState|walletBalance|paymentStatus|paymentReference|commerce|checkout|cart|merchant|storefront)\b/i;
const FLUTTER_VISIBLE_CONTEXT_PATTERN =
  /\b(Text|SelectableText|RichText|Semantics|Tooltip|SnackBar|AlertDialog|showDialog|InputDecoration|LifeNestStatusBadge|LifeNestButton|ActionChip|_DarkTextChip|_ActionButton|label|semanticLabel|accessLabel|tooltip|title|subtitle|category|chips|message|hintText)\b/i;

function parseArgs(argv) {
  const root = valueAfter(argv, '--root') || valueAfter(argv, '--dir') || '.';
  const jsonPath =
    valueAfter(argv, '--json') ||
    valueAfter(argv, '--report') ||
    'artifacts/nestreel/spec-conformance-current.json';

  return {
    jsonPath,
    root: resolve(root),
  };
}

function valueAfter(argv, flag) {
  const index = argv.indexOf(flag);
  if (index === -1) {
    return undefined;
  }

  return argv[index + 1];
}

function walkFiles(directory, files = []) {
  if (!existsSync(directory)) {
    return files;
  }

  const rootStat = statSync(directory);
  if (rootStat.isFile()) {
    if (TEXT_EXTENSIONS.has(extname(directory))) {
      files.push(directory);
    }

    return files;
  }

  for (const entry of readdirSync(directory)) {
    if (['node_modules', 'dist', 'build', '.git', '.dart_tool', '.tmp', 'coverage'].includes(entry)) {
      continue;
    }

    const fullPath = join(directory, entry);
    const stat = statSync(fullPath);

    if (stat.isDirectory()) {
      walkFiles(fullPath, files);
      continue;
    }

    if (stat.isFile() && TEXT_EXTENSIONS.has(extname(fullPath))) {
      files.push(fullPath);
    }
  }

  return files;
}

function walkAllFiles(directory, files = []) {
  if (!existsSync(directory)) {
    return files;
  }

  const rootStat = statSync(directory);
  if (rootStat.isFile()) {
    files.push(directory);
    return files;
  }

  for (const entry of readdirSync(directory)) {
    if (['node_modules', 'dist', 'build', '.git', '.dart_tool', '.tmp', 'coverage'].includes(entry)) {
      continue;
    }

    const fullPath = join(directory, entry);
    const stat = statSync(fullPath);

    if (stat.isDirectory()) {
      walkAllFiles(fullPath, files);
      continue;
    }

    if (stat.isFile()) {
      files.push(fullPath);
    }
  }

  return files;
}

function lineWindow(lines, index, radius = 2) {
  const start = Math.max(0, index - radius);
  const end = Math.min(lines.length, index + radius + 1);

  return lines.slice(start, end).join('\n');
}

function isCommentOnly(line) {
  const trimmed = line.trim();
  return (
    trimmed.length === 0 ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('*') ||
    trimmed.startsWith('/*') ||
    trimmed.startsWith('#')
  );
}

function relativeFile(root, filePath) {
  return relative(root, filePath).replaceAll('\\', '/');
}

function isWarningOnlyPath(lowerPath) {
  return (
    lowerPath.startsWith('artifacts/') ||
    lowerPath.startsWith('docs/') ||
    lowerPath.startsWith('architecture/') ||
    lowerPath.startsWith('platform-docs/') ||
    isTestOrAuditPath(lowerPath)
  );
}

function isTestOrAuditPath(lowerPath) {
  return (
    /(^|\/)(__tests__|test|tests|fixtures|goldens?|mocks?)(\/|$)/.test(lowerPath) ||
    /\.(spec|test|typecheck)\.[cm]?[jt]s$/.test(lowerPath) ||
    lowerPath.endsWith('_test.dart') ||
    lowerPath.includes('/source-audit/')
  );
}

function isRuntimeSourcePath(lowerPath) {
  return (
    lowerPath.startsWith('apps/api/src/modules/') ||
    lowerPath.startsWith('apps/mobile/lib/') ||
    lowerPath.startsWith('packages/contracts/src/')
  );
}

function isRuntimePath(lowerPath) {
  return (
    lowerPath.startsWith('apps/api/src/modules/nestreel/') ||
    lowerPath.startsWith('apps/api/src/modules/nestpulse/') ||
    lowerPath.startsWith('apps/api/src/modules/rooms/') ||
    lowerPath.startsWith('apps/api/src/modules/tipping/') ||
    lowerPath.startsWith('apps/mobile/lib/features/feed/') ||
    lowerPath.startsWith('apps/mobile/lib/features/tipping/') ||
    lowerPath.startsWith('apps/mobile/lib/features/live/') ||
    lowerPath.startsWith('apps/mobile/lib/features/rooms/') ||
    lowerPath === 'packages/contracts/src/nestreel.ts'
  );
}

function isBackendSafetyPath(lowerPath) {
  return lowerPath.startsWith('apps/api/src/modules/nestreel/');
}

function isMobileRuntimePath(lowerPath) {
  return lowerPath.startsWith('apps/mobile/lib/');
}

function isNestReelPatientFacingPath(lowerPath) {
  return (
    lowerPath.startsWith('apps/mobile/lib/features/feed/') ||
    lowerPath.startsWith('apps/mobile/lib/features/tipping/')
  );
}

function isRoomsOrLiveRuntimePath(lowerPath) {
  return (
    lowerPath.startsWith('apps/mobile/lib/features/live/') ||
    lowerPath.startsWith('apps/mobile/lib/features/rooms/') ||
    lowerPath.includes('/live_room') ||
    lowerPath.includes('/rooms/')
  );
}

function isPublicNestReelContractPath(lowerPath) {
  return (
    lowerPath === 'packages/contracts/src/nestreel.ts' ||
    lowerPath.startsWith('apps/mobile/lib/features/feed/data/') ||
    lowerPath.startsWith('apps/mobile/lib/features/feed/ui/')
  );
}

function isFeedAuthorityPath(lowerPath) {
  return (
    lowerPath.startsWith('apps/api/src/modules/nestreel/') ||
    lowerPath.startsWith('apps/mobile/lib/features/feed/data/') ||
    lowerPath === 'packages/contracts/src/nestreel.ts'
  );
}

function isFeedOrRankerAuthorityPath(lowerPath) {
  return (
    isFeedAuthorityPath(lowerPath) ||
    lowerPath.includes('/ranker') ||
    lowerPath.includes('/recommendation') ||
    lowerPath.includes('/recommendations/')
  );
}

function isNestReelPublicActionDefinitionPath(lowerPath) {
  return (
    lowerPath === 'packages/contracts/src/enums.ts' ||
    lowerPath === 'apps/api/src/modules/nestreel/nestreel.service.ts'
  );
}

function classifySurface(lowerPath) {
  if (lowerPath.startsWith('artifacts/')) {
    return 'artifact';
  }

  if (lowerPath.startsWith('docs/')) {
    return 'docs';
  }

  if (lowerPath.startsWith('architecture/') || lowerPath.startsWith('platform-docs/')) {
    return 'docs';
  }

  if (isTestOrAuditPath(lowerPath)) {
    return 'test_or_audit';
  }

  if (lowerPath === 'packages/contracts/src/nestreel.ts') {
    return 'public_nestreel_contract';
  }

  if (lowerPath.startsWith('packages/contracts/src/')) {
    return 'public_contract';
  }

  if (lowerPath.startsWith('apps/mobile/lib/features/feed/ui/')) {
    return 'mobile_nestreel_feed_ui';
  }

  if (lowerPath.startsWith('apps/mobile/lib/features/feed/data/')) {
    return 'mobile_nestreel_feed_data';
  }

  if (lowerPath.startsWith('apps/mobile/lib/features/feed/')) {
    return 'mobile_nestreel_feed';
  }

  if (lowerPath.startsWith('apps/mobile/lib/features/tipping/')) {
    return 'mobile_tipping_ui';
  }

  if (
    lowerPath.startsWith('apps/mobile/lib/features/live/') ||
    lowerPath.startsWith('apps/mobile/lib/features/rooms/')
  ) {
    return 'mobile_rooms_live_ui';
  }

  if (lowerPath.startsWith('apps/mobile/lib/')) {
    return 'mobile_runtime';
  }

  if (lowerPath.includes('/nestreel-healthcare-ranker')) {
    return 'backend_nestreel_ranker';
  }

  if (lowerPath.startsWith('apps/api/src/modules/nestreel/')) {
    return 'backend_nestreel_runtime';
  }

  if (lowerPath.startsWith('apps/api/src/modules/nestpulse/')) {
    return 'backend_nestpulse_runtime';
  }

  if (lowerPath.startsWith('apps/api/src/modules/rooms/')) {
    return 'backend_rooms_runtime';
  }

  if (lowerPath.startsWith('apps/api/src/modules/tipping/')) {
    return 'backend_tipping_runtime';
  }

  if (lowerPath.startsWith('apps/api/src/modules/')) {
    return 'backend_runtime';
  }

  return 'unknown';
}

function hasRankingContext(text) {
  return RANKING_CONTEXT_PATTERN.test(text);
}

function hasPrimaryRankingContext(text) {
  return PRIMARY_RANKING_CONTEXT_PATTERN.test(text);
}

function hasSafetyContext(text) {
  return SAFETY_CONTEXT_PATTERN.test(text);
}

function hasVisibleFlutterContext(line, window) {
  return FLUTTER_VISIBLE_CONTEXT_PATTERN.test(line) || FLUTTER_VISIBLE_CONTEXT_PATTERN.test(window);
}

function hasStringLiteralMatch(line, pattern) {
  for (const match of line.matchAll(/(['"`])([^'"`]*)\1/g)) {
    if (pattern.test(match[2])) {
      return true;
    }
  }

  return false;
}

function hasVisibleCopyMatch(line, window, pattern) {
  return hasStringLiteralMatch(line, pattern) && hasVisibleFlutterContext(line, window);
}

function severityForPath(isRuntime) {
  return isRuntime ? 'hard_failure' : 'warning';
}

function countBy(items, field) {
  return items.reduce((counts, item) => {
    const key = item[field] || 'unknown';
    counts[key] = (counts[key] || 0) + 1;
    return counts;
  }, {});
}

function ownerThreadForFinding(finding) {
  const file = (finding.file || '').toLowerCase();
  const rule = finding.rule || finding.id || '';
  const surface = finding.surface || '';

  if (surface === 'artifact' || surface === 'docs' || surface === 'test_or_audit') {
    return 'THREAD G - guard/audit review';
  }

  if (
    rule === 'ROOMS_LIVE_VIEWER_LANGUAGE' ||
    surface === 'mobile_rooms_live_ui' ||
    surface === 'backend_rooms_runtime' ||
    file.includes('/rooms/') ||
    file.includes('/live/')
  ) {
    return 'THREAD Rooms/Live - rooms and live UX';
  }

  if (
    rule === 'BOOST_RANKING_AUTHORITY' ||
    rule === 'TIP_BOOST_AMOUNT_FEED_AUTHORITY' ||
    surface === 'backend_nestpulse_runtime' ||
    file.includes('/nestpulse/')
  ) {
    return 'THREAD NestPulse/NestReel ranking - boost isolation';
  }

  if (
    rule === 'PUBLIC_NESTREEL_RANKER_FIELD_LEAK' ||
    surface === 'public_nestreel_contract' ||
    file.endsWith('packages/contracts/src/nestreel.ts')
  ) {
    return 'THREAD Contracts/NestReel API - public payloads';
  }

  if (
    surface.startsWith('mobile_nestreel') ||
    rule === 'NESTREEL_TIP_COPY_REQUIRES_APPRECIATE' ||
    file.includes('/features/feed/')
  ) {
    return 'THREAD NestReel Mobile - patient-facing feed UX';
  }

  if (surface === 'mobile_tipping_ui' || file.includes('/features/tipping/')) {
    return 'THREAD Tipping UX - appreciation flow';
  }

  if (
    rule === 'USER_FACING_RAW_RANKER_LANGUAGE' ||
    file.includes('/health_ai/') ||
    file.includes('/medical/')
  ) {
    return 'THREAD Healthcare UI - confidence/audit language';
  }

  if (
    rule === 'SOCIAL_GROWTH_RUNTIME_LEAK' ||
    file.includes('/analytics/') ||
    file.includes('/recommendations/') ||
    file.includes('routes.ts')
  ) {
    return 'THREAD Recommendations/Analytics - anti-viral routes';
  }

  if (rule === 'VIVELY_RUNTIME_COPY_LEAK') {
    return 'THREAD Runtime Copy - Vively rebrand cleanup';
  }

  if (surface === 'public_contract') {
    return 'THREAD Contracts - shared runtime contracts';
  }

  if (surface.startsWith('backend_')) {
    return 'THREAD Backend runtime owner';
  }

  if (surface.startsWith('mobile_')) {
    return 'THREAD Mobile runtime owner';
  }

  return 'THREAD Product owner';
}

function addFinding(findings, root, finding) {
  const file = relativeFile(root, finding.file);
  const rule = finding.rule || finding.id;
  const surface = finding.surface || classifySurface(file.toLowerCase());
  findings.push({
    ...finding,
    rule,
    surface,
    ownerThread: finding.ownerThread || ownerThreadForFinding({ ...finding, file, rule, surface }),
    file,
  });
}

function scanFile(root, filePath, findings) {
  const content = readFileSync(filePath, 'utf8');
  const lines = content.split(/\r?\n/);
  const relativePath = relativeFile(root, filePath);
  const lowerPath = relativePath.toLowerCase();
  const isAnyRuntime = isRuntimeSourcePath(lowerPath) && !isWarningOnlyPath(lowerPath);
  const isRuntime = isAnyRuntime && isRuntimePath(lowerPath);
  const isDart = extname(filePath) === '.dart';
  const isBackend = lowerPath.startsWith('apps/api/');
  const isNestReelFeedPath =
    lowerPath.includes('/nestreel/') || lowerPath.includes('/features/feed/');
  const isBackendSafety = isBackendSafetyPath(lowerPath);
  const isMobileRuntime = isAnyRuntime && isMobileRuntimePath(lowerPath);
  const isNestReelPatientFacing = isAnyRuntime && isNestReelPatientFacingPath(lowerPath);
  const isRoomsOrLiveRuntime = isAnyRuntime && isRoomsOrLiveRuntimePath(lowerPath);
  const isPublicNestReelContract = isAnyRuntime && isPublicNestReelContractPath(lowerPath);
  const isFeedAuthority = isAnyRuntime && isFeedAuthorityPath(lowerPath);
  const isFeedOrRankerAuthority = isAnyRuntime && isFeedOrRankerAuthorityPath(lowerPath);

  const publicActionExposure = publicNestReelBoostActionExposure(content);
  if (isNestReelPublicActionDefinitionPath(lowerPath) && publicActionExposure) {
    addFinding(findings, root, {
      id: 'PUBLIC_NESTREEL_BOOST_ACTION',
      severity: 'hard_failure',
      file: filePath,
      line: publicActionExposure.line,
      message:
        'Public NestReel visibility actions must not include boost; legacy boost belongs only to server-rejected or internal NestPulse paths.',
      snippet: publicActionExposure.snippet,
    });
  }

  lines.forEach((line, index) => {
    if (isCommentOnly(line)) {
      return;
    }

    const window = lineWindow(lines, index);
    const safetyWindow = lineWindow(lines, index, 4);

    if (isRuntime) {
      for (const rule of HARD_PROHIBITED_PATTERNS) {
        if (rule.pattern.test(line)) {
          addFinding(findings, root, {
            id: rule.id,
            severity: 'hard_failure',
            file: filePath,
            line: index + 1,
            message: rule.message,
            snippet: line.trim().slice(0, 180),
          });
        }
      }
    }

    if (isAnyRuntime && EXACT_RUNTIME_FORBIDDEN_PATTERN.test(line)) {
      addFinding(findings, root, {
        id: 'EXACT_FORBIDDEN_RUNTIME_LANGUAGE',
        severity: 'hard_failure',
        file: filePath,
        line: index + 1,
        message:
          'Exact forbidden NestReel/NestPulse conformance phrase found in runtime code.',
        snippet: line.trim().slice(0, 180),
      });
    }

    if (isMobileRuntime && userFacingRawLanguageLeak(line, window)) {
      addFinding(findings, root, {
        id: 'USER_FACING_RAW_RANKER_LANGUAGE',
        severity: 'hard_failure',
        file: filePath,
        line: index + 1,
        message:
          'User-facing raw score, confidence, ranker, audit, misinformation score, or reason-code language is prohibited.',
        snippet: line.trim().slice(0, 180),
      });
    }

    if (
      isPublicNestReelContract &&
      publicNestReelFieldLeak(line, lineWindow(lines, index, 40))
    ) {
      addFinding(findings, root, {
        id: 'PUBLIC_NESTREEL_RANKER_FIELD_LEAK',
        severity: 'hard_failure',
        file: filePath,
        line: index + 1,
        message:
          'Public NestReel client/runtime surfaces must not expose ranker, audit, misinformation, reason-code, tip, or boost authority fields.',
        snippet: line.trim().slice(0, 180),
      });
    }

    if (isAnyRuntime && socialGrowthRuntimeLeak(line, window, lowerPath)) {
      addFinding(findings, root, {
        id: 'SOCIAL_GROWTH_RUNTIME_LEAK',
        severity: 'hard_failure',
        file: filePath,
        line: index + 1,
        message:
          'Trending, viral, hot, popular, or growth-hack language must not appear in runtime UI or ranking authority paths.',
        snippet: line.trim().slice(0, 180),
      });
    }

    if (isAnyRuntime && viewerRuntimeLeak(line, window, isMobileRuntime, isRoomsOrLiveRuntime)) {
      addFinding(findings, root, {
        id: 'ROOMS_LIVE_VIEWER_LANGUAGE',
        severity: 'hard_failure',
        file: filePath,
        line: index + 1,
        message: 'Viewer/viewers style social-count language is prohibited in rooms/live UI.',
        snippet: line.trim().slice(0, 180),
      });
    }

    if (isAnyRuntime && vivelyRuntimeCopyLeak(line, window, isMobileRuntime)) {
      addFinding(findings, root, {
        id: 'VIVELY_RUNTIME_COPY_LEAK',
        severity: 'hard_failure',
        file: filePath,
        line: index + 1,
        message: 'Vively runtime copy or seeded user-facing runtime text is prohibited.',
        snippet: line.trim().slice(0, 180),
      });
    }

    if (isNestReelPatientFacing && nestReelTipCopyLeak(line, window)) {
      addFinding(findings, root, {
        id: 'NESTREEL_TIP_COPY_REQUIRES_APPRECIATE',
        severity: 'hard_failure',
        file: filePath,
        line: index + 1,
        message:
          'Patient-facing NestReel/tipping copy must use Appreciate/Appreciation language instead of Tip/Tips/Tipping.',
        snippet: line.trim().slice(0, 180),
      });
    }

    if (isNestReelPatientFacing && nestReelCommerceCopyLeak(line, window)) {
      addFinding(findings, root, {
        id: 'NESTREEL_TIPPING_COMMERCE_LEAK',
        severity: 'hard_failure',
        file: filePath,
        line: index + 1,
        message:
          'Cart, checkout, merchant, or commerce copy must not leak into NestReel/tipping patient-facing runtime surfaces.',
        snippet: line.trim().slice(0, 180),
      });
    }

    if (
      isFeedOrRankerAuthority &&
      tipBoostAmountNearFeedAuthority(
        line,
        lineWindow(lines, index, 40),
        isFeedAuthority,
      )
    ) {
      addFinding(findings, root, {
        id: 'TIP_BOOST_AMOUNT_FEED_AUTHORITY',
        severity: 'hard_failure',
        file: filePath,
        line: index + 1,
        message:
          'Tip or boost amounts must not appear near NestReel/NestPulse feed authority or ranking code.',
        snippet: line.trim().slice(0, 180),
      });
    }

    if (isRuntime && viralRankingPrimitive(line, window, lowerPath)) {
      addFinding(findings, root, {
        id: 'VIRAL_RANKING_PRIMITIVE',
        severity: 'hard_failure',
        file: filePath,
        line: index + 1,
        message: 'Viral ranking primitives must not influence NestReel healthcare ranking.',
        snippet: line.trim().slice(0, 180),
      });
    }

    if (isRuntime && engagementVelocityAsPrimaryRanking(line, window)) {
      addFinding(findings, root, {
        id: 'ENGAGEMENT_VELOCITY_PRIMARY_RANKING',
        severity: 'hard_failure',
        file: filePath,
        line: index + 1,
        message: 'Engagement velocity must not become a primary NestReel ranking authority.',
        snippet: line.trim().slice(0, 180),
      });
    }

    if (isRuntime && rawPopularityAsRankingAuthority(line, window)) {
      addFinding(findings, root, {
        id: 'RAW_POPULARITY_RANKING_AUTHORITY',
        severity: 'hard_failure',
        file: filePath,
        line: index + 1,
        message: 'Raw popularity, follow, or social count signals must not rank NestReel healthcare content.',
        snippet: line.trim().slice(0, 180),
      });
    }

    if (isRuntime && commerceLeakageIntoNestReel(line, window, isNestReelFeedPath)) {
      addFinding(findings, root, {
        id: 'COMMERCE_LEAKAGE_IN_NESTREEL_RANKING',
        severity: 'hard_failure',
        file: filePath,
        line: index + 1,
        message: 'Checkout, cart, merchant, or commerce boost logic must not leak into NestReel ranking.',
        snippet: line.trim().slice(0, 180),
      });
    }

    if (isRuntime && unsafePrimitiveNearSafetyCode(line, window, safetyWindow, isBackendSafety)) {
      addFinding(findings, root, {
        id: 'SOCIAL_GROWTH_PRIMITIVE_NEAR_SAFETY',
        severity: 'hard_failure',
        file: filePath,
        line: index + 1,
        message:
          'Trending, viral, hot, or growth-hack primitives are prohibited near NestReel ranking safety code.',
        snippet: line.trim().slice(0, 180),
      });
    }

    const thresholdFinding = relaxedMisinformationThreshold(line, window);
    if (thresholdFinding) {
      addFinding(findings, root, {
        id: isBackend
          ? 'MISINFORMATION_THRESHOLD_RELAXED'
          : 'MISINFORMATION_DISPLAY_THRESHOLD_REVIEW',
        severity: isBackend && isRuntime ? 'hard_failure' : 'warning',
        file: filePath,
        line: index + 1,
        message: isBackend && isRuntime
          ? 'Backend misinformation gate/threshold appears to allow values above 0.35.'
          : 'Mobile display logic uses a misinformation threshold above 0.35; verify this is not used as a safety gate.',
        snippet: thresholdFinding.slice(0, 180),
      });
    }

    if (isRuntime && isDart && rawRankReasonRendered(window)) {
      addFinding(findings, root, {
        id: 'RAW_RANK_REASONS_FLUTTER',
        severity: 'hard_failure',
        file: filePath,
        line: index + 1,
        message: 'Raw rank/audit reasons appear to be rendered in Flutter UI.',
        snippet: line.trim().slice(0, 180),
      });
    }

    if (isRuntime && fallbackNeedsReview(line, lineWindow(lines, index, 12))) {
      addFinding(findings, root, {
        id: 'FALLBACK_LABEL_REVIEW',
        severity: 'warning',
        file: filePath,
        line: index + 1,
        message: 'Fallback content reference found; verify user-visible fallback labeling.',
        snippet: line.trim().slice(0, 180),
      });
    }

    if (isRuntime && boostRankingAuthorityLeak(line, lineWindow(lines, index, 6))) {
      addFinding(findings, root, {
        id: 'BOOST_RANKING_AUTHORITY',
        severity: 'hard_failure',
        file: filePath,
        line: index + 1,
        message:
          'Boost must be disabled/rejected and must not appear as ranking, scoring, visibility, or feed authority.',
        snippet: line.trim().slice(0, 180),
      });
    }

    if (isRuntime && rankReasonsReturnedWithoutGuard(line, window)) {
      addFinding(findings, root, {
        id: 'RANK_REASONS_RETURN_REVIEW',
        severity: 'warning',
        file: filePath,
        line: index + 1,
        message: 'Rank/audit reasons appear near a return/response path; verify debug/admin gating.',
        snippet: line.trim().slice(0, 180),
      });
    }
  });
}

function scanArtifactFile(root, filePath, findings) {
  const relativePath = relativeFile(root, filePath);
  const lowerPath = relativePath.toLowerCase();

  if (!lowerPath.startsWith('artifacts/')) {
    return;
  }

  if (!candidateExtractionArtifact(lowerPath)) {
    return;
  }

  addFinding(findings, root, {
    id: 'ARTIFACT_CANDIDATE_EXTRACTION_REVIEW',
    severity: 'warning',
    file: filePath,
    line: 1,
    message:
      'Candidate extraction artifact found; review before using generated candidate lists as NestReel policy evidence.',
    snippet: relativePath.slice(0, 180),
  });
}

function userFacingRawLanguageLeak(line, window) {
  if (!USER_FACING_RAW_LANGUAGE_PATTERN.test(line)) {
    return false;
  }

  return hasVisibleCopyMatch(line, window, USER_FACING_RAW_LANGUAGE_PATTERN);
}

function publicNestReelFieldLeak(line, window) {
  if (!PUBLIC_NESTREEL_FIELD_LEAK_PATTERN.test(line)) {
    return false;
  }

  if (/FORBIDDEN_PUBLIC_FIELDS|forbiddenPublicFields|forbidden public fields/i.test(window)) {
    return false;
  }

  if (/kDebugMode|debugPrint|developer\.log|console\.|logger\./.test(window)) {
    return false;
  }

  return (
    /\b(return|response|dto|contract|interface|type|json|fromJson|toJson|payload|client|snapshot|candidate|visibility|rank|ranker|score|feed)\b/i.test(
      window,
    ) || PUBLIC_NESTREEL_FIELD_LEAK_PATTERN.test(line)
  );
}

function socialGrowthRuntimeLeak(line, window, lowerPath) {
  if (!SOCIAL_GROWTH_RUNTIME_PATTERN.test(line)) {
    return false;
  }

  if (/\bhotline\b/i.test(line)) {
    return false;
  }

  if (lowerPath.startsWith('apps/mobile/lib/')) {
    return hasVisibleCopyMatch(line, window, SOCIAL_GROWTH_RUNTIME_PATTERN) ||
      /\b(Icons\.trending_up|trendingRooms|trendingReplays|recommendationTrending|\/trending)\b/i.test(line);
  }

  return (
    isFeedOrRankerAuthorityPath(lowerPath) ||
    lowerPath.startsWith('apps/api/src/modules/analytics/') ||
    lowerPath.startsWith('packages/contracts/src/')
  ) && /\b(trending|viral|popular|growth\s*hack|growthHack|hot)\b/i.test(window);
}

function viewerRuntimeLeak(line, window, isMobileRuntime, isRoomsOrLiveRuntime) {
  if (!ROOMS_VIEWER_PATTERN.test(line)) {
    return false;
  }

  if (!isMobileRuntime) {
    return false;
  }

  return isRoomsOrLiveRuntime || hasVisibleCopyMatch(line, window, ROOMS_VIEWER_PATTERN);
}

function vivelyRuntimeCopyLeak(line, window, isMobileRuntime) {
  if (!VIVELY_RUNTIME_PATTERN.test(line)) {
    return false;
  }

  if (isMobileRuntime) {
    return hasStringLiteralMatch(line, VIVELY_RUNTIME_PATTERN) || hasVisibleFlutterContext(line, window);
  }

  return hasStringLiteralMatch(line, VIVELY_RUNTIME_PATTERN);
}

function nestReelTipCopyLeak(line, window) {
  if (!TIP_COPY_PATTERN.test(line)) {
    return false;
  }

  if (/\b(apiValue|enabledActions|canTip|class|enum|import)\b/i.test(line)) {
    return false;
  }

  return hasVisibleCopyMatch(line, window, TIP_COPY_PATTERN);
}

function nestReelCommerceCopyLeak(line, window) {
  if (!COMMERCE_LEAKAGE_PATTERN.test(line)) {
    return false;
  }

  if (/\b(cartesian|discard|shortcut)\b/i.test(line)) {
    return false;
  }

  return hasVisibleCopyMatch(line, window, COMMERCE_LEAKAGE_PATTERN);
}

function tipBoostAmountNearFeedAuthority(line, window, isFeedAuthority) {
  if (!TIP_BOOST_AUTHORITY_PATTERN.test(line)) {
    return false;
  }

  if (
    /\b(message|semanticLabel|tooltip|label|icon|apiValue|wallet|ledger|payout|settlement|receipt)\b/i.test(
      line,
    )
  ) {
    return false;
  }

  if (
    /\b(tipSplit|buildTipSplit|tipSplitFromJson|creatorCoins|platformCoins|platformPercentage|creatorPercentage|tipNote|TIP_NOTE|wallet|ledger|payout|settlement|receipt)\b/i.test(
      window,
    )
  ) {
    return false;
  }

  if (
    /\b(recordVisibilityAction|NestReelActionInput|NestPulseVisibilityActionCommand|actionReplaySignature|actionAmountCoins|persistReelAction|amountCoins must|idempotencyKey)\b/i.test(
      window,
    )
  ) {
    return false;
  }

  if (/FORBIDDEN_PUBLIC_FIELDS|forbiddenPublicFields|tipSupport:\s*0|boostCoins:\s*0/i.test(window)) {
    return false;
  }

  return (
    isFeedAuthority &&
    /\b(rank|ranking|ranker|score|scoring|weight|weighted|feed|fyp|visibility|authority|recommend|candidate|amplification|boostEffectiveScore|tipSupport(?:Delta)?)\b/i.test(
      window,
    )
  );
}

function viralRankingPrimitive(line, window, lowerPath) {
  if (!/\bviral\b|\bviral(?:Score|Rank|Ranking|Boost|Factor)\b/i.test(line)) {
    return false;
  }

  return lowerPath.includes('rank') || hasRankingContext(window);
}

function engagementVelocityAsPrimaryRanking(line, window) {
  if (!/\bengagementVelocity\b|\bengagement\s+velocity\b/i.test(line)) {
    return false;
  }

  return hasPrimaryRankingContext(window);
}

function rawPopularityAsRankingAuthority(line, window) {
  if (!POPULARITY_AUTHORITY_PATTERN.test(line)) {
    return false;
  }

  return hasPrimaryRankingContext(window);
}

function commerceLeakageIntoNestReel(line, window, isNestReelFeedPath) {
  if (!COMMERCE_LEAKAGE_PATTERN.test(line)) {
    return false;
  }

  if (/\b(cartesian|discard|shortcut)\b/i.test(line)) {
    return false;
  }

  return isNestReelFeedPath && (hasRankingContext(window) || /\b(checkout|cart|merchant)\b/i.test(line));
}

function unsafePrimitiveNearSafetyCode(line, window, safetyWindow, isBackendSafety) {
  if (!UNSAFE_SOCIAL_PRIMITIVE_PATTERN.test(line)) {
    return false;
  }

  if (!hasRankingContext(window)) {
    return false;
  }

  return isBackendSafety || hasSafetyContext(safetyWindow);
}

function candidateExtractionArtifact(lowerPath) {
  return (
    lowerPath.startsWith('artifacts/') &&
    /\bcandidates?\b/.test(lowerPath) &&
    /\b(extract|extraction|extracted)\b/.test(lowerPath)
  );
}

function relaxedMisinformationThreshold(line, window) {
  if (!/misinformation/i.test(window)) {
    return undefined;
  }

  if (!/(threshold|gate|eligible|eligibility|allowed|amplification|block|risk|score|>=|>|<=|<)/i.test(window)) {
    return undefined;
  }

  const comparisonPattern =
    /misinformation(?:Risk|_risk)?[^\n<>=]{0,80}(>=|>|<=|<)\s*(0?\.\d+|1(?:\.0+)?)/gi;
  const constantPattern =
    /(MISINFORMATION[0-9_A-Z]*THRESHOLD|misinformation[A-Za-z0-9_]*Threshold)[^\n=:{]{0,40}[:=]\s*(0?\.\d+|1(?:\.0+)?)/gi;

  for (const pattern of [comparisonPattern, constantPattern]) {
    for (const match of line.matchAll(pattern)) {
      const numberText = match[2];
      const value = Number(numberText);

      if (!Number.isFinite(value) || value <= 0.35) {
        continue;
      }

      return match[0].trim();
    }
  }

  return undefined;
}

function fallbackNeedsReview(line, window) {
  if (!/fallback/i.test(line)) {
    return false;
  }

  if (
    /final fallback =|fallback\.|_fallbackStringList|fallback[,)]|fallback\?|fallback:/i.test(
      line,
    )
  ) {
    return false;
  }

  if (
    /isFallback|isCached|reliability|fallbackReason|fallbackLabel|publicLabel|variantLabel|Reduced motion static fallback|Static fallback|Static preview|Offline fallback|Low-bandwidth fallback|Cached NestReel|low-bandwidth|offline|cached|no video playback/i.test(window)
  ) {
    return false;
  }

  return /\b(fallback|cached|offline)\b/i.test(line);
}

function rawRankReasonRendered(window) {
  if (!/(auditReasons|rankReasons|rank_reasons|visibility\.reasons|\.reasons)/.test(window)) {
    return false;
  }

  if (/kDebugMode|debugPrint|developer\.log|assert\(/.test(window)) {
    return false;
  }

  return /(Text\s*\(|RichText\s*\(|Semantics\s*\(|Tooltip\s*\(|SnackBar\s*\(|showDialog\s*\(|SelectableText\s*\()/m.test(
    window,
  );
}

function boostRankingAuthorityLeak(line, window) {
  if (!/\bboost/i.test(line)) {
    return false;
  }

  if (/\b(message|semanticLabel|tooltip|label|icon|apiValue)\s*:/i.test(line)) {
    return false;
  }

  if (
    /server_rejected_non_ranking|rejected_non_ranking|disabled_non_ranking|accepted:\s*false|monetaryActionsAffectRanking|AffectRanking:\s*false/i.test(
      window,
    )
  ) {
    return false;
  }

  if (/\b(toAction|Unsupported NestReel visibility action|const actions|NestReelVisibilityAction)\b/i.test(window)) {
    return false;
  }

  return /\b(score|rank|ranking|weight|visibility|feed|candidate|authority|amplification)\b/i.test(
    window,
  );
}

function publicNestReelBoostActionExposure(content) {
  const matches = [
    content.match(
    /export\s+const\s+NEST_REEL_VISIBILITY_ACTIONS\s*=\s*\[[\s\S]*?\]\s+as\s+const;/m,
    ),
    content.match(
      /export\s+type\s+NestReelVisibilityAction\s*=[\s\S]*?;/m,
    ),
  ].filter(Boolean);

  const match = matches.find((candidate) =>
    candidate ? /['"`]boost['"`]/.test(candidate[0]) : false,
  );

  if (!match) {
    return undefined;
  }

  const line = content.slice(0, match.index || 0).split(/\r?\n/).length;
  const boostLine = match[0]
    .split(/\r?\n/)
    .find((candidate) => /['"`]boost['"`]/.test(candidate));

  return {
    line,
    snippet: (boostLine || match[0]).trim().slice(0, 180),
  };
}

function rankReasonsReturnedWithoutGuard(line, window) {
  if (!/(auditReasons|rankReasons|rank_reasons)/.test(window)) {
    return false;
  }

  if (/debug|audit|metadata|logger|console|kDebugMode/i.test(window)) {
    return false;
  }

  return /\b(return|response|items|body|dto)\b/i.test(window);
}

function run() {
  const { root, jsonPath } = parseArgs(process.argv.slice(2));
  const findings = [];
  const targets = DEFAULT_TARGETS.map((target) => resolve(root, target));
  const artifactTargets = ARTIFACT_WARNING_TARGETS.map((target) => resolve(root, target));
  const files = targets.flatMap((target) => walkFiles(target));
  const artifactFiles = artifactTargets.flatMap((target) => walkAllFiles(target));

  for (const file of files) {
    scanFile(root, file, findings);
  }

  for (const file of artifactFiles) {
    scanArtifactFile(root, file, findings);
  }

  const hardFailures = findings.filter(
    (finding) => finding.severity === 'hard_failure',
  );
  const warnings = findings.filter((finding) => finding.severity === 'warning');
  const summaryBySeverity = countBy(findings, 'severity');
  const summaryByRule = countBy(findings, 'rule');
  const summaryBySurface = countBy(findings, 'surface');
  const summaryByOwnerThread = countBy(findings, 'ownerThread');
  const report = {
    generatedAt: new Date().toISOString(),
    root,
    targets: DEFAULT_TARGETS,
    artifactWarningTargets: ARTIFACT_WARNING_TARGETS,
    filesScanned: files.length,
    artifactFilesScanned: artifactFiles.length,
    hardFailures: hardFailures.length,
    warnings: warnings.length,
    summaryBySeverity,
    summaryByRule,
    summaryBySurface,
    summaryByOwnerThread,
    findings,
  };
  const outputPath = resolve(root, jsonPath);

  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

  if (findings.length > 0) {
    console.table(
      findings.map((finding) => ({
        severity: finding.severity,
        rule: finding.rule,
        surface: finding.surface,
        ownerThread: finding.ownerThread,
        file: `${finding.file}:${finding.line}`,
      })),
    );
  } else {
    console.log('NestReel static guard found no findings.');
  }

  console.log(
    `NestReel static guard scanned ${files.length} files: ${hardFailures.length} hard failure(s), ${warnings.length} warning(s).`,
  );
  console.log(`Report written to ${relative(root, outputPath).replaceAll('\\', '/')}`);

  process.exit(hardFailures.length > 0 ? 1 : 0);
}

run();
