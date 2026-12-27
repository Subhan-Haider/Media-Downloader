import { guard } from '@/lib/lootops';
import { NextResponse } from 'next/server';
import { getLogs, clearLogs } from '@/lib/logs';

export async function GET() {
  const denied = await guard();
  if (denied) return denied;
  return NextResponse.json({ logs: getLogs() });
}

export async function DELETE() {
  const denied = await guard(true);
  if (denied) return denied;
  clearLogs();
  return NextResponse.json({ success: true });
}
