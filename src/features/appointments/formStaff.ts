/**
 * Who the appointment form shows AND saves in its "team member" field. Both come
 * from here: a <select> whose value is not among its options displays the first
 * option while the form still holds the old value.
 *
 * `keep` is the person an existing appointment is already with (while its service
 * is unchanged): they stay selectable even if the service no longer allows them,
 * so that editing never moves an appointment silently.
 */
export function resolveFormStaff({
  staffList,
  allowedStaffIds,
  chosen,
  keep,
}: {
  staffList: readonly { id: string; name: string }[];
  /** The service's restriction; empty means everyone. */
  allowedStaffIds: readonly string[];
  chosen: string;
  keep?: string;
}): { staff: string; options: string[] } {
  const allowed = staffList.filter((s) => allowedStaffIds.length === 0 || allowedStaffIds.includes(s.id)).map((s) => s.name);
  const options = keep && !allowed.includes(keep) ? [keep, ...allowed] : allowed;
  return { staff: options.includes(chosen) ? chosen : (options[0] ?? ""), options };
}
