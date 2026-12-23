import type { AvailableSlot } from "@/features/appointments/availability";
import { createPublicBookingAction, getPublicAvailableDatesAction, getPublicSlotsAction } from "@/server/actions/publicBooking.actions";
import type { PublicBookingService } from "./bookingService";
import { BookingRateLimitedError, BookingUnavailableError } from "./bookingRules";

/**
 * Real-workspace adapter of `PublicBookingService`: Server Actions only. The
 * browser never talks to the database, never sees an id it was not given by
 * the server's catalog, and never decides price/status/visibility — the
 * server (and the database) do.
 */
export const remotePublicBookingService: PublicBookingService = {
  async getAvailableSlots(workspaceSlug, serviceId, staffId, date): Promise<AvailableSlot[]> {
    const result = await getPublicSlotsAction(workspaceSlug, serviceId, staffId, date);
    if (result.ok) return result.data;
    if (result.code === "rate_limited") throw new BookingRateLimitedError();
    throw new Error(`Loading times failed: ${result.code}`); // not the same as "no times"
  },

  async getAvailableDates(workspaceSlug, serviceId, staffId, fromDate, days): Promise<string[] | null> {
    const result = await getPublicAvailableDatesAction(workspaceSlug, serviceId, staffId, fromDate, days);
    if (result.ok) return result.data;
    if (result.code === "rate_limited") throw new BookingRateLimitedError();
    return null; // unknown: the UI keeps every day selectable and shows "no times" per day
  },

  async createBooking(workspaceSlug, request) {
    const result = await createPublicBookingAction(workspaceSlug, {
      serviceId: request.serviceId,
      staffId: request.staffId,
      date: request.date,
      time: request.time,
      client: request.client,
      locale: request.locale,
    });
    if (result.ok) return result.data;
    if (result.code === "rate_limited") throw new BookingRateLimitedError();
    if (result.code === "slot_unavailable") throw new BookingUnavailableError();
    throw new Error(`Booking failed: ${result.code}`); // the time may still be free: the visitor can try again
  },
};
