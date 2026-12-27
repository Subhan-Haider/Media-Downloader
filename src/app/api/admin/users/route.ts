import { failure, guard, json, loot, record } from '@/lib/lootops';

export async function GET() {
  const denied = await guard(true);
  if (denied) return denied;
  try {
    const data = await loot('/admin/users?limit=50');
    const rows = Array.isArray(data) ? data : record(data)?.users;
    if (!Array.isArray(rows)) return json({error: 'Unrecognized LootOps directory response.'}, 502);
    const users = rows.slice(0,50).map(row => {
      const profile = record(row);
      const field = (key: string) => typeof profile?.[key] === 'string' ? profile[key] : '';
      return { uid: field('uid'), email: field('email'), name: field('name'), role: field('role') };
    });
    return json({users});
  } catch (error) { return failure(error); }
}
