import { readDB, writeDB } from '@/lib/db';
import { requireUser, failure, json } from '@/lib/lootops';

export async function POST(request: Request) {
  try {
    const { email } = await requireUser();
    const { accessKey } = await request.json();
    const db = readDB();
    const space = db.accessKeys?.find(k => k.key === accessKey);
    if (!space || space.isActive === false) return json({error: 'Space unavailable.'}, 404);
    if (space.ownerEmail && space.ownerEmail.toLowerCase() !== email) {
      return json({error: 'This space belongs to another account.'}, 403);
    }
    space.ownerEmail = email;
    writeDB(db);
    return json({success: true});
  } catch (error) { return failure(error); }
}
