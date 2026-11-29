export function canManageProceduresAndFAQs(
  roleId: number | string | null | undefined,
  officeId: number | string | null | undefined
): boolean {
  const role = Number(roleId);
  const office = officeId == null ? null : Number(officeId);

  return (
    role === 2 ||                 // Operational Admin
    role === 3 ||                 // Dean
    (role === 5 && office === 1)  // Dean's Office Staff
  );
}