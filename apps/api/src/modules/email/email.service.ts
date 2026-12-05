
export class EmailService {
  sendWelcomeEmail(email: string) {
    return {
      sent: true,
      email,
    };
  }
}
