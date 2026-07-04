import { Controller, Get } from '@nestjs/common';
import { FeatureFlagsService } from './feature-flags.service';

// Public flag map so clients can hide UI for ship-dark surfaces rather than
// letting the user tap into a 404.
@Controller('feature-flags')
export class FeatureFlagsController {
  constructor(private readonly flags: FeatureFlagsService) {}

  @Get()
  getFlags() {
    return this.flags.getAll();
  }
}
