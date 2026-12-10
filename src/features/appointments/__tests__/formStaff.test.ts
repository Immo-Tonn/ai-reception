import { describe, expect, it } from "vitest";
import { resolveFormStaff } from "../formStaff";

const staffList = [
  { id: "you", name: "You" },
  { id: "anna", name: "Anna" },
  { id: "berta", name: "Berta" },
];

describe("resolveFormStaff (appointment form)", () => {
  it("never saves a person the select does not show: falls to the first allowed one", () => {
    // The form starts with the first person of the whole team, but the service allows only Anna.
    expect(resolveFormStaff({ staffList, allowedStaffIds: ["anna"], chosen: "You" })).toEqual({ staff: "Anna", options: ["Anna"] });
  });

  it("follows a change of service that no longer allows the chosen person", () => {
    expect(resolveFormStaff({ staffList, allowedStaffIds: ["berta"], chosen: "Anna" })).toEqual({ staff: "Berta", options: ["Berta"] });
  });

  it("keeps the chosen person when the service allows them, or is open to everyone", () => {
    expect(resolveFormStaff({ staffList, allowedStaffIds: ["anna", "berta"], chosen: "Berta" }).staff).toBe("Berta");
    expect(resolveFormStaff({ staffList, allowedStaffIds: [], chosen: "You" })).toEqual({ staff: "You", options: ["You", "Anna", "Berta"] });
  });

  it("selects nobody when no one may do the service", () => {
    expect(resolveFormStaff({ staffList, allowedStaffIds: ["gone"], chosen: "You" })).toEqual({ staff: "", options: [] });
  });

  it("does not silently move an existing appointment to someone else, and shows who it is with", () => {
    expect(resolveFormStaff({ staffList, allowedStaffIds: ["anna"], chosen: "You", keep: "You" })).toEqual({
      staff: "You",
      options: ["You", "Anna"],
    });
    // ...also when that person is no longer in the team list.
    expect(resolveFormStaff({ staffList, allowedStaffIds: ["anna"], chosen: "Old", keep: "Old" })).toEqual({
      staff: "Old",
      options: ["Old", "Anna"],
    });
    // The user can still move it to an allowed person.
    expect(resolveFormStaff({ staffList, allowedStaffIds: ["anna"], chosen: "Anna", keep: "You" }).staff).toBe("Anna");
  });
});
