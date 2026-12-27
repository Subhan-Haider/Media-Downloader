import { cookies } from 'next/headers';
import { AuthError, avatarUrl, clearSession, cookieName, failure, json, loot, profileResponse, publicSettings, record } from '@/lib/lootops';

type Context = { params: Promise<{ action: string }> };
const invalid = (message: string) => new AuthError(400, message);
async function input(request: Request) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw invalid('Expected JSON.');
  const data = record(await request.json().catch(() => null));
  if (!data) throw invalid('Invalid request.');
  return data;
}
function nameField(value: unknown) {
  if (typeof value !== 'string' || !value.trim() || value.length > 150) throw invalid('Enter your name.');
  return value.trim();
}
export async function POST(request: Request, ctx: Context) {
  try {
    const { action } = await ctx.params;
    if (action === 'logout') return clearSession(json({ success: true }));
    if (!['login','register','forgot-password'].includes(action)) return json({}, 404);
    const data = await input(request);
    const email = typeof data.email === 'string' ? data.email.trim() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw invalid('Enter a valid email address.');
    if (action === 'forgot-password') {
      await loot('/auth/forgot-password', 'POST', { email });
      return json({ success: true });
    }
    const password = data.password;
    if (typeof password !== 'string' || !password) throw invalid('Enter your password.');
    const credentials = { email, password };
    let token: unknown;
    if (action === 'register') {
      token = record(await loot('/auth/register', 'POST', { ...credentials, name: nameField(data.name) }))?.token;
    }
    if (!token) {
      try { token = record(await loot('/auth/login', 'POST', credentials))?.token; }
      catch (error) {
        if (action === 'register') throw invalid('Registration submitted. Please sign in to continue.');
        throw error;
      }
    }
    if (typeof token !== 'string' || !token || token.length > 3800) throw new AuthError(502, 'LootOps did not return a usable session.');
    return await profileResponse(token, true);
  } catch (error) { return failure(error); }
}
export async function GET(_: Request, ctx: Context) {
  if ((await ctx.params).action !== 'me') return json({}, 404);
  const token = (await cookies()).get(cookieName)?.value;
  if (!token) return json({ ...publicSettings(), email: null, isAdmin: false, isSuperAdmin: false, role: null });
  try { return await profileResponse(token); } catch (error) { return failure(error); }
}
export async function PUT(request: Request, ctx: Context) {
  if ((await ctx.params).action !== 'me') return json({}, 404);
  try {
    const token = (await cookies()).get(cookieName)?.value;
    if (!token) throw new AuthError(401, 'Please sign in.');
    const data = await input(request);
    const update: { name?: string; avatar?: string; metadata?: { theme: string } } = {};
    if ('name' in data) update.name = nameField(data.name);
    if ('avatar' in data) {
      update.avatar = avatarUrl(data.avatar);
      if (!update.avatar && data.avatar !== '') throw invalid('Use an HTTPS avatar URL.');
    }
    const theme = record(data.metadata)?.theme;
    if (typeof theme === 'string' && ['dark','light','system'].includes(theme)) update.metadata = { theme };
    if (!Object.keys(update).length) throw invalid('No editable profile fields supplied.');
    await loot('/auth/me', 'PUT', update, token);
    return await profileResponse(token);
  } catch (error) { return failure(error); }
}
