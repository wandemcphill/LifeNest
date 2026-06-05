
export class SmsService {
  sendOtp(phone: string) {
    return {
      delivered: true,
      phone,
    };
  }
}
