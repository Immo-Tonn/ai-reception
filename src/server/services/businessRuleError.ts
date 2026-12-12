export class BusinessRuleError extends Error {
  constructor(
    message: string,
    public code: | "staff_conflict"
      | "resource_conflict"
      | "outside_working_hours"
      | "service_inactive"
      | "staff_not_allowed"
      | "resource_type_mismatch"
      | "invalid_work_transition"
      | "external_calendar_busy"
      | "external_calendar_unconfirmed"
      | "invalid_status_transition"
      | "delete_not_allowed",
  ) {
    super(message);
    this.name = "BusinessRuleError";
  }
}
