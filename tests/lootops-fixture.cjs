// Loaded only in the isolated Next production process spawned by the integration test.
const original = global.fetch;
const profiles = new Map();
const reply = (value, status = 200) => Response.json(value, {status});
global.fetch = async (input, options = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url);
  if (url.hostname !== 'storage.lootops.me') return original(input, options);
  const headers = new Headers(options.headers);
  const bearer = headers.get('authorization');
  const body = options.body ? JSON.parse(options.body) : {};
  if (options.redirect !== 'error' || url.protocol !== 'https:') throw Error('Invalid transport');
  if (url.pathname !== '/auth/me' && bearer) throw Error('Unexpected credentials');
  if (url.pathname !== '/admin/users' && headers.has('x-api-key')) throw Error('Unexpected admin key');
  if (body.email === 'offline@example.invalid') throw Error('Offline');
  if (body.email === 'down@example.invalid') return reply({}, 500);
  if (url.pathname === '/auth/register') {
    if (body.email === 'duplicate@example.invalid') return reply({success:false},409);
    if (!body.name) return reply({},400);
    if (body.name === 'Fallback') return reply({success:true},201);
  }
  if (url.pathname === '/auth/login' || url.pathname === '/auth/register') {
    if (body.password === 'incorrect') return reply({success:false},401);
    const uid = body.email.split('@')[0];
    const token = crypto.randomUUID();
    profiles.set('Bearer '+token, {uid, email:body.email, name:body.name || 'Sample', role:'super'});
    return reply({success:true,token,uid});
  }
  if (url.pathname === '/auth/forgot-password') return reply({success:true});
  if (url.pathname === '/auth/me') {
    const profile = profiles.get(bearer);
    if (!profile) return reply({},401);
    if (options.method === 'PUT') {
      if (Object.keys(body).some(k => !['name','avatar','metadata'].includes(k)) ||
          Object.keys(body.metadata || {}).some(k => k !== 'theme')) return reply({},400);
      Object.assign(profile,body);
      return reply({success:true});
    }
    return reply({profile});
  }
  if (url.pathname === '/admin/users' && url.search === '?limit=50' &&
      headers.get('x-api-key') === process.env.LOOTOPS_ADMIN_API_KEY) {
    return reply({users:[{email:'entry@example.invalid',uid:'entry',password:'redacted'}]});
  }
  return reply({},404);
};
