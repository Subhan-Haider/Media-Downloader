import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getAdmins, readDB } from './db';

export const cookieName = process.env.NODE_ENV === 'production' ? '__Host-mediaload' : 'mediaload';
const options = { path: '/', secure: process.env.NODE_ENV === 'production', httpOnly: true, sameSite: 'lax' as const };
export class AuthError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
}
export function clearSession(response: NextResponse) {
  for (const name of [cookieName, 'session', 'auth_token']) {
    response.cookies.set(name, '', { ...options, maxAge: 0 });
  }
  return response;
}
export function failure(error: unknown) {
  const issue = error instanceof AuthError ? error : new AuthError(503, 'LootOps is unavailable. Please try again.');
  const response = json({ error: issue.message }, issue.status);
  return issue.status === 401 ? clearSession(response) : response;
}

type Endpoint = '/auth/login' | '/auth/register' | '/auth/me' | '/auth/forgot-password' | '/admin/users?limit=50';
export async function loot(path: Endpoint, method = 'GET', body?: object, token?: string): Promise<unknown> {
  const headers = new Headers({Accept: 'application/json'});
  if (path === '/admin/users?limit=50') {
    const key = process.env.LOOTOPS_ADMIN_API_KEY;
    if (!key) throw new AuthError(503, 'The LootOps admin key is not configured.');
    headers.set('x-api-key', key);
  } else if (path === '/auth/me') {
    if (!token || !/^[a-zA-Z0-9._~-]+$/.test(token)) throw new AuthError(401, 'Please sign in again.');
    headers.set('Authorization', 'Bearer ' + token);
  }
  if (body) headers.set('Content-Type', 'application/json');
  const response = await fetch('https://storage.lootops.me' + path, {
    method, headers, body: body && JSON.stringify(body), cache: 'no-store',
    redirect: 'error', signal: AbortSignal.timeout(10000)
  });
  const text = await response.text();
  let data: unknown;
  try { data = text ? JSON.parse(text) : null; } catch { data = undefined; }
  if (!response.ok || record(data)?.success === false || record(data)?.error) {
    const code = response.status;
    if (code >= 500) throw new AuthError(503, 'LootOps is unavailable. Please try again.');
    if (code === 429) throw new AuthError(429, 'Too many requests. Please wait and try again.');
    if (path === '/auth/me' && (code === 401 || code === 403 || /expired|invalid token/i.test(text))) {
      throw new AuthError(401, 'Your session expired. Please sign in again.');
    }
    if (path === '/auth/register' && (code === 409 || /duplicate|already|email_exists/i.test(text))) {
      throw new AuthError(409, 'That email is already registered. Sign in or reset your password.');
    }
    if (path === '/auth/login') throw new AuthError(400, 'Check your email and password and try again.');
    if (path.startsWith('/admin')) throw new AuthError(502, 'LootOps rejected the directory request.');
    throw new AuthError(400, 'LootOps could not process this request. Check your details and try again.');
  }
  if (data === undefined || (!data && ![201, 204].includes(response.status))) throw new AuthError(502, 'Unexpected response from LootOps.');
  return data;
}

export function record(value: unknown) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}
export function avatarUrl(value: unknown) {
  if (typeof value !== 'string' || !value) return '';
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch {}
  return '';
}
export async function identity(token: string) {
  const data = record(await loot('/auth/me', 'GET', undefined, token));
  const profile = record(data?.profile) ?? data;
  const email = profile?.email;
  const uid = profile?.uid ?? data?.uid;
  if (typeof email !== 'string' || !email.trim()) throw new AuthError(502, 'LootOps did not return a profile email.');
  const normalized = email.trim().toLowerCase();
  const id = typeof uid === 'string' ? uid : '';
  const superUser = !!id && process.env.LOOTOPS_ADMIN_UIDS?.split(',').some(value => value.trim() === id);
  const role = superUser ? 'super' : (id && getAdmins().find(a => a.uid === id && a.email === normalized)?.role) || null;
  return {
    uid: id, email: normalized, name: typeof profile?.name === 'string' ? profile.name : '',
    avatar: avatarUrl(profile?.avatar), role, isAdmin: !!role, isSuperAdmin: role === 'super'
  };
}
export async function session() {
  const token = (await cookies()).get(cookieName)?.value;
  return token ? identity(token) : null;
}
export async function requireUser() {
  const user = await session();
  if (!user) throw new AuthError(401, 'Please sign in.');
  return user;
}
export async function guard(full = false, superOnly = false) {
  try {
    const user = await session();
    if (!user) return json({error: 'Please sign in.'}, 401);
    if (!user.isAdmin || (full && user.role === 'limited') || (superOnly && !user.isSuperAdmin)) {
      return json({ error: 'Administrator access required.' }, 403);
    }
  } catch (error) { return failure(error); }
}
export function publicSettings() {
  const db = readDB();
  return { accessKeysRequired: !!db.accessKeys?.length, settings: { sponsorHtml: db.settings?.sponsorHtml } };
}
export async function profileResponse(token: string, establish = false) {
  const user = await identity(token);
  const space = readDB().accessKeys?.find(k => k.isActive !== false && k.ownerEmail?.toLowerCase() === user.email);
  const response = json({ ...user, ...publicSettings(), space: space?.key ?? null });
  if (establish) {
    clearSession(response);
    response.cookies.set(cookieName, token, options);
  }
  return response;
}
