import { NextResponse } from 'next/server';
import { getLogs, clearLogs } from '@/lib/logs';
import { cookies } from 'next/headers';
import { verifySession, SESSION_COOKIE_NAME } from '@/lib/auth';

export async function GET() {
  const cookieStore = await cookies();
  const session = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const auth = await verifySession(session);
  if (!auth.authenticated || (!auth.isAdmin && !auth.isStaff)) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
  }

  return NextResponse.json({ logs: getLogs() });
}

export async function DELETE() {
  const cookieStore = await cookies();
  const session = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const auth = await verifySession(session);
  if (!auth.authenticated || !auth.isAdmin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
  }

  clearLogs();
  return NextResponse.json({ success: true });
}
