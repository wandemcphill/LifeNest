import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { deliverChannel } from '../notifications/channel-delivery';

@Injectable()
export class OtpEmailDelivery {
  async deliver(input: { email: string; purpose: string; code: string }): Promise<void> {
    const result = await deliverChannel('email', {
      to: input.email,
      subject: `LifeNest ${input.purpose} code`,
      text: `Your LifeNest code is ${input.code}. It expires in 10 minutes.`,
    });
    if (!result.sent) {
      throw new ServiceUnavailableException(result.reason);
    }
  }
}
