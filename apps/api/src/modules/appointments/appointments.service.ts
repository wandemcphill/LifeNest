
export class AppointmentsService {
  createAppointment() {
    return {
      success: true,
      appointmentId: crypto.randomUUID(),
    };
  }

  rescheduleAppointment() {
    return {
      success: true,
    };
  }
}
