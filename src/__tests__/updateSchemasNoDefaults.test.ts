import { describe, expect, it } from "vitest";
import { updateAppointmentSchema } from "@/server/validation/appointment.schema";
import { updateClientSchema } from "@/server/validation/client.schema";
import { updateResourceSchema, updateStaffSchema } from "@/server/validation/scheduling.schema";
import { updateServiceSchema } from "@/server/validation/service.schema";
import {
  updateJobSchema,
  updateLeadSchema,
  updateProjectSchema,
  updateQuoteSchema,
} from "@/server/validation/work.schema";

/**
 * zod 4 applies `.default()` inside `.partial()`: an update schema derived from a create schema would
 * silently write the defaults over every field the caller did not send.
 */
describe("update schemas never add fields the caller did not send", () => {
  it.each([
    ["appointment", updateAppointmentSchema],
    ["client", updateClientSchema],
    ["service", updateServiceSchema],
    ["staff", updateStaffSchema],
    ["resource", updateResourceSchema],
    ["lead", updateLeadSchema],
    ["quote", updateQuoteSchema],
    ["job", updateJobSchema],
    ["project", updateProjectSchema],
  ])("%s", (_name, schema) => {
    expect(schema.parse({})).toEqual({});
  });

  it("keeps exactly the sent fields", () => {
    expect(updateAppointmentSchema.parse({ paid: true })).toEqual({ paid: true });
    expect(updateAppointmentSchema.parse({ date: "2030-01-07", time: "10:00" })).toEqual({ date: "2030-01-07", time: "10:00" });
    expect(updateServiceSchema.parse({ active: true })).toEqual({ active: true });
    expect(updateClientSchema.parse({ name: "Anna" })).toEqual({ name: "Anna" });
  });
});
