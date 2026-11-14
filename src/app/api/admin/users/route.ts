import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { 
  verifySession, 
  generateTotpSecret, 
  generateBackupCodes, 
  SESSION_COOKIE_NAME 
} from '@/lib/auth';
import { 
  getUsers, 
  getUserByEmail, 
  saveUser, 
  deleteUserRecord, 
  readDB, 
  writeDB, 
  UserRole 
} from '@/lib/db';

export async function GET(request: Request) {
  const cookieStore = await cookies();
  const session = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const auth = await verifySession(session);

  if (!auth.authenticated || !auth.isStaff) {
    return NextResponse.json({ error: 'Unauthorized: Staff access required' }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const query = searchParams.get('q')?.toLowerCase()?.trim() || '';
  const filterRole = searchParams.get('role')?.toLowerCase()?.trim() || 'all';

  let allUsers = getUsers();

  // Compute stats
  const stats = {
    totalUsers: allUsers.length,
    superAdmins: allUsers.filter(u => u.role === 'super_admin').length,
    admins: allUsers.filter(u => u.role === 'admin').length,
    moderators: allUsers.filter(u => u.role === 'moderator').length,
    vipUsers: allUsers.filter(u => u.role === 'vip').length,
    regularUsers: allUsers.filter(u => u.role === 'user').length,
    totpActive: allUsers.filter(u => u.totpEnabled).length,
    totpRequired: allUsers.filter(u => u.totpRequired).length,
    suspended: allUsers.filter(u => u.status === 'suspended').length,
  };

  // Filter if query or role specified
  if (query) {
    allUsers = allUsers.filter(u => 
      u.email.toLowerCase().includes(query) || 
      (u.name && u.name.toLowerCase().includes(query))
    );
  }

  if (filterRole && filterRole !== 'all') {
    allUsers = allUsers.filter(u => u.role === filterRole);
  }

  return NextResponse.json({
    users: allUsers,
    stats,
    caller: {
      email: auth.email,
      role: auth.role,
      isSuperAdmin: auth.isSuperAdmin,
      isAdmin: auth.isAdmin,
    }
  });
}

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const session = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const auth = await verifySession(session);

  if (!auth.authenticated || !auth.isAdmin) {
    return NextResponse.json({ error: 'Unauthorized: Admin privileges required' }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { action, email: rawEmail, role, newEmail, storageQuotaGb } = body;
    const email = rawEmail?.trim()?.toLowerCase();

    if (!action) {
      return NextResponse.json({ error: 'Missing action parameter' }, { status: 400 });
    }

    // 1. Create a new user
    if (action === 'create_user') {
      if (!email || !email.includes('@')) {
        return NextResponse.json({ error: 'Valid email is required' }, { status: 400 });
      }

      const existing = getUserByEmail(email);
      if (existing) {
        return NextResponse.json({ error: 'User with this email already exists' }, { status: 400 });
      }

      const assignedRole: UserRole = role || 'user';
      if (assignedRole === 'super_admin' && !auth.isSuperAdmin) {
        return NextResponse.json({ error: 'Only Super Admins can assign the Super Admin role' }, { status: 403 });
      }

      const created = saveUser({
        email,
        name: body.name || undefined,
        role: assignedRole,
        totpRequired: body.totpRequired ?? false,
        storageQuotaGb: storageQuotaGb ?? 25,
        status: 'active',
        createdAt: Date.now(),
      });

      return NextResponse.json({ success: true, message: `User ${email} created successfully`, user: created });
    }

    if (!email) {
      return NextResponse.json({ error: 'Email parameter is required' }, { status: 400 });
    }

    const targetUser = getUserByEmail(email);
    if (!targetUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // Hierarchy protections:
    // A regular admin cannot modify a super admin
    if (targetUser.role === 'super_admin' && !auth.isSuperAdmin) {
      return NextResponse.json({ error: 'Cannot modify a Super Admin account' }, { status: 403 });
    }

    // 2. Update Role
    if (action === 'update_role') {
      const validRoles: UserRole[] = ['super_admin', 'admin', 'moderator', 'vip', 'user'];
      if (!validRoles.includes(role)) {
        return NextResponse.json({ error: 'Invalid role specified' }, { status: 400 });
      }

      if (role === 'super_admin' && !auth.isSuperAdmin) {
        return NextResponse.json({ error: 'Only Super Admins can promote someone to Super Admin' }, { status: 403 });
      }

      // Prevent demoting oneself from super admin
      if (email === auth.email && role !== 'super_admin') {
        return NextResponse.json({ error: 'You cannot demote yourself from Super Admin' }, { status: 400 });
      }

      saveUser({ email, role });
      return NextResponse.json({ success: true, message: `Role updated to ${role}` });
    }

    // 3. Disable 2FA
    if (action === 'disable_2fa') {
      saveUser({
        email,
        totpEnabled: false,
        totpRequired: false,
        totpSecret: undefined,
        backupCodes: [],
        emailOtpCode: undefined,
        emailOtpExpires: undefined,
      });
      return NextResponse.json({ success: true, message: `2FA disabled for ${email}.` });
    }

    // 4. Enable 2FA
    if (action === 'enable_2fa') {
      let secret = targetUser.totpSecret;
      if (!secret) {
        secret = generateTotpSecret(email).secret;
      }
      const backupCodes = (targetUser.backupCodes && targetUser.backupCodes.length > 0) 
        ? targetUser.backupCodes 
        : generateBackupCodes(8);

      saveUser({
        email,
        totpEnabled: true,
        totpRequired: true,
        totpSecret: secret,
        backupCodes,
      });
      return NextResponse.json({ success: true, message: `2FA enabled and activated for ${email}.` });
    }

    // 5. Reset 2FA (invalidates current keys & requires new enrollment on next sign-in)
    if (action === 'reset_2fa') {
      const { secret } = generateTotpSecret(email);
      const backupCodes = generateBackupCodes(8);
      saveUser({
        email,
        totpEnabled: false,
        totpRequired: true,
        totpSecret: secret,
        backupCodes,
        emailOtpCode: undefined,
        emailOtpExpires: undefined,
      });
      return NextResponse.json({ 
        success: true, 
        message: `2FA reset for ${email}. User will be prompted to scan a new QR code on next login.` 
      });
    }

    // 6. Toggle 2FA requirement
    if (action === 'toggle_2fa_required') {
      const nextRequired = !targetUser.totpRequired;
      saveUser({ email, totpRequired: nextRequired });
      return NextResponse.json({ 
        success: true, 
        message: nextRequired ? `2FA is now mandatory for ${email}` : `2FA is now optional for ${email}` 
      });
    }

    // 5. Change Email
    if (action === 'change_email') {
      const cleanNew = newEmail?.trim()?.toLowerCase();
      if (!cleanNew || !cleanNew.includes('@') || cleanNew === email) {
        return NextResponse.json({ error: 'Invalid new email address' }, { status: 400 });
      }

      const duplicate = getUserByEmail(cleanNew);
      if (duplicate) {
        return NextResponse.json({ error: 'An account with that email already exists' }, { status: 400 });
      }

      const db = readDB();

      // Update in users
      if (db.users) {
        const u = db.users.find(x => x.email.toLowerCase() === email);
        if (u) u.email = cleanNew;
      }

      // Update in admins
      if (db.admins) {
        db.admins.forEach((a: any) => {
          if (typeof a === 'string' && a.toLowerCase() === email) a = cleanNew;
          else if (a && a.email && a.email.toLowerCase() === email) a.email = cleanNew;
        });
      }

      // Update in accessKeys
      if (db.accessKeys) {
        db.accessKeys.forEach(k => {
          if (k.ownerEmail?.toLowerCase() === email) k.ownerEmail = cleanNew;
        });
      }

      writeDB(db);
      return NextResponse.json({ success: true, message: `Email updated from ${email} to ${cleanNew}` });
    }

    // 6. Toggle Status (Suspend / Activate)
    if (action === 'toggle_status') {
      if (email === auth.email) {
        return NextResponse.json({ error: 'You cannot suspend your own account' }, { status: 400 });
      }

      const nextStatus = targetUser.status === 'suspended' ? 'active' : 'suspended';
      saveUser({ email, status: nextStatus });
      return NextResponse.json({ 
        success: true, 
        message: nextStatus === 'suspended' ? `Account ${email} suspended` : `Account ${email} activated` 
      });
    }

    // 7. Update Storage Quota
    if (action === 'update_quota') {
      const quota = parseInt(storageQuotaGb);
      if (isNaN(quota)) {
        return NextResponse.json({ error: 'Invalid storage quota' }, { status: 400 });
      }
      saveUser({ email, storageQuotaGb: quota });
      return NextResponse.json({ success: true, message: `Quota updated to ${quota < 0 ? 'Unlimited' : quota + ' GB'}` });
    }

    // 8. Delete User
    if (action === 'delete_user') {
      if (email === auth.email) {
        return NextResponse.json({ error: 'You cannot delete your own account' }, { status: 400 });
      }

      const deleted = deleteUserRecord(email);
      if (!deleted) {
        return NextResponse.json({ error: 'Cannot delete protected Super Admin account' }, { status: 403 });
      }

      return NextResponse.json({ success: true, message: `User ${email} deleted successfully` });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });

  } catch (error: any) {
    console.error('Admin users API error:', error);
    return NextResponse.json({ error: error.message || 'Operation failed' }, { status: 500 });
  }
}
