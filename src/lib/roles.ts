export function lootOpsRole(value: unknown) {
  const role = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (['super', 'superadmin', 'super_admin', 'super-admin', 'super admin'].includes(role)) return 'super';
  return role === 'admin' ? 'admin' : 'guest';
}

export function roleLabel(value: unknown) {
  return { super: 'Super Admin', admin: 'Admin', guest: 'Guest' }[lootOpsRole(value)];
}
