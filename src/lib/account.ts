export type Account = {
  uid: string; email: string; name: string; avatar: string; role: string | null;
  isAdmin: boolean; isSuperAdmin: boolean; space?: string;
};

export async function account(action: 'login' | 'register' | 'forgot-password' | 'logout' | 'me', body?: object): Promise<Account> {
  let response;
  try {
    response = await fetch('/api/auth/' + action, {
      method: action === 'me' ? body ? 'PUT' : 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body), cache: 'no-store', redirect: 'error'
    });
  } catch { throw new Error('Unable to reach MediaLoad. Check your connection and retry.'); }
  const data = await response.json().catch(() => null);
  if (response.status === 401 && location.pathname !== '/login') location.replace('/login?expired=1');
  if (!response.ok || !data) throw new Error(data?.error || 'Account service unavailable. Please retry.');
  return data;
}
export async function logout() {
  try {
    await account('logout');
    try { localStorage.removeItem('accessKey'); } catch { /* Storage may be disabled. */ }
    location.replace('/login');
  } catch { alert('Could not sign out. Please reconnect and try again.'); }
}
