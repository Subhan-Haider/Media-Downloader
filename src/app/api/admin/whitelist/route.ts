import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySession, SESSION_COOKIE_NAME } from '@/lib/auth';
import { getAdmins, setAdmins } from '@/lib/db';

export async function GET() {
  const cookieStore = await cookies();
  const session = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const auth = await verifySession(session);
  if (!auth.authenticated || !auth.isAdmin) {
    return NextResponse.json({ error: 'Forbidden: Admin privileges required' }, { status: 403 });
  }

  return NextResponse.json({ admins: getAdmins() });
}

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    const session = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const auth = await verifySession(session);
    
    if (!auth.authenticated || !auth.isAdmin) {
      return NextResponse.json({ error: 'Forbidden: Admin privileges required' }, { status: 403 });
    }

    const admins = getAdmins();
    const { action, email, role = 'limited' } = await request.json();
    const targetEmail = email?.trim().toLowerCase();

    if (action === 'add') {
      if (targetEmail && !admins.some(a => a.email.toLowerCase() === targetEmail)) {
        admins.push({ email: targetEmail, role });
        setAdmins(admins);
      }
    } else if (action === 'remove') {
      const defaultSuperAdmins = ['setupg98@gmail.com'];
      if (defaultSuperAdmins.includes(targetEmail)) {
        return NextResponse.json({ error: 'Cannot remove the primary Super Admin' }, { status: 400 });
      }
      
      const newAdmins = admins.filter(a => a.email.toLowerCase() !== targetEmail);
      setAdmins(newAdmins);
    }

    return NextResponse.json({ success: true, admins: getAdmins() });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to update whitelist' }, { status: 500 });
  }
}
