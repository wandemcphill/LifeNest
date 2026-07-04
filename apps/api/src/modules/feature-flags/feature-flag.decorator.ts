import { SetMetadata } from '@nestjs/common';
import type { FeatureFlag } from './feature-flags.service';

export const FEATURE_FLAG_KEY = 'feature_flag';

// Gate a controller or handler behind a ship-dark feature flag. When the flag is
// off the FeatureFlagsGuard responds 404.
export const RequireFeature = (flag: FeatureFlag) =>
  SetMetadata(FEATURE_FLAG_KEY, flag);
