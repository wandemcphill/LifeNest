
import { Injectable } from '@nestjs/common';

@Injectable()
export class CommunityService {
  createSupportThread(input: { district?: string; anonymous?: boolean; threadOnly?: boolean } = {}) {
    return {
      success: true,
      type: 'support_thread',
      district: input.district || 'vively',
      anonymous: input.anonymous !== false,
      participantNamesHidden: true,
      threadOnly: input.threadOnly !== false,
    };
  }
}
