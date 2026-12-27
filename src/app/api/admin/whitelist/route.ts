import { getAdmins, setAdmins } from '@/lib/db';
import { guard, json } from '@/lib/lootops';

export async function GET() {
  return (await guard(true)) ?? json({ admins: getAdmins() });
}

export async function POST(request: Request) {
  const denied = await guard(true, true);
  if (denied) return denied;
  const data = await request.json().catch(() => null);
  if (typeof data?.email !== 'string') return json({error: 'Email required.'}, 400);
  const email = data.email.trim().toLowerCase();
  const { action, role, uid } = data;
  let admins = getAdmins();
  if (action === 'remove') {
    admins = admins.filter(a => a.email !== email);
  } else if (action === 'add' && ['limited','full'].includes(role) && typeof uid === 'string' && uid.trim() && email.includes('@')) {
    if (admins.some(a => a.email === email || a.uid === uid.trim())) return json({error: 'Administrator already added.'}, 409);
    admins.push({ uid: uid.trim(), email, role });
  } else return json({error: 'Provide a LootOps UID, email and valid permission level.'}, 400);
  setAdmins(admins);
  return json({success: true, admins});
}
