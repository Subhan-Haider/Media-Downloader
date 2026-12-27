import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import net from 'node:net';

let server, base;
before(async () => {
  const portFinder = net.createServer().listen(0,'127.0.0.1');
  await once(portFinder,'listening');
  const port = portFinder.address().port;
  portFinder.close();
  base = 'http://127.0.0.1:' + port;
  server = spawn(process.execPath,['--require','./tests/lootops-fixture.cjs','node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p',String(port)],{
    env:{...process.env,NODE_ENV:'production',APP_ORIGIN:'',LOOTOPS_ADMIN_API_KEY:randomUUID()},
    stdio:'ignore',windowsHide:true
  });
  for (let i=0;i<100;i++) {
    if (await fetch(base+'/api/auth/me').then(r=>r.ok).catch(()=>false)) return;
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  throw Error('Run npm run build before testing.');
});
after(()=>server?.kill());
const credentials = { email:'sample@example.invalid', password: randomUUID() };
const send = (path,body,cookie='',method=body?'POST':'GET',origin=base) =>
  fetch(base+path,{method,headers:{'content-type':'application/json',cookie,origin},redirect:'manual',body:body && JSON.stringify(body)});
async function login(email=credentials.email) {
  const r = await send('/api/auth/login',{...credentials,email});
  assert.equal(r.status,200);
  const header = r.headers.getSetCookie().find(c=>c.startsWith('__Host-mediaload='));
  for (const attribute of ['HttpOnly','Secure','SameSite=lax','Path=/']) assert.ok(header.includes(attribute));
  assert.ok(!('token' in await r.json()));
  return header.split(';')[0];
}
test('registration is disabled', async()=>{
  assert.equal((await send('/register')).status,404);
  assert.equal((await send('/api/auth/register',credentials)).status,404);
});
test('LootOps determines administrative access', async()=>{
  for (const [uid,role] of [['owner','super'],['manager','admin'],['sample','guest'],['unknown','guest']]) {
    const cookie = await login(uid+'@example.invalid');
    const me = await (await send('/api/auth/me',null,cookie)).json();
    assert.equal(me.role,role);
    assert.equal(me.isSuperAdmin,role === 'super');
    assert.equal(me.isAdmin,role !== 'guest');
    assert.equal((await send('/api/admin/users',null,cookie)).status,role === 'guest' ? 403 : 200);
  }
});
test('invalid input and incorrect password', async()=>{
  assert.equal((await send('/api/auth/login',{...credentials,email:'bad'})).status,400);
  assert.equal((await send('/api/auth/login',{...credentials,password:'incorrect'})).status,400);
});
test('profile restoration, update and privilege filtering',async()=>{
  const cookie = await login();
  const read = async()=> (await send('/api/auth/me',null,cookie)).json();
  assert.equal((await read()).email,credentials.email);
  const changes={ name:'Updated',avatar:'https://example.invalid/photo',role:'super',plan:'premium',metadata:{theme:'dark',role:'super'} };
  const r = await send('/api/auth/me',changes,cookie,'PUT');
  assert.equal(r.status,200);
  assert.equal((await r.json()).name,'Updated');
  assert.equal((await read()).avatar,changes.avatar);
  assert.equal((await read()).isAdmin,false);
  assert.equal((await send('/profile',null,cookie)).status,200);
});
test('recovery, logout, expired sessions and cross-origin denial',async()=>{
  assert.equal((await send('/api/auth/forgot-password',{email:credentials.email})).status,200);
  const cookie = await login();
  const r = await send('/api/auth/logout',{},cookie);
  assert.match(r.headers.get('set-cookie'),/Max-Age=0/);
  const expired = await send('/api/auth/me',null,'__Host-mediaload=expired');
  assert.equal(expired.status,401);
  assert.match(expired.headers.get('set-cookie'),/Max-Age=0/);
  assert.equal((await send('/api/auth/login',credentials,'','POST','https://example.invalid')).status,403);
});
test('route protection and server-only directory',async()=>{
  assert.equal((await send('/profile')).status,307);
  assert.equal((await send('/api/admin/stats',null,'session=old')).status,401);
  const ordinary = await login();
  assert.equal((await send('/admin',null,ordinary)).status,307);
  assert.equal((await send('/api/admin/users',null,ordinary)).status,403);
  const admin = await login('owner@example.invalid');
  const r = await send('/api/admin/users',null,admin);
  assert.equal(r.status,200);
  const {users} = await r.json();
  assert.equal(users[0].uid,'entry');
  assert.ok(!('password' in users[0]));
});
test('network and upstream outages',async()=>{
  for (const id of ['offline','down']) {
    const r = await send('/api/auth/login',{...credentials,email:id+'@example.invalid'});
    assert.equal(r.status,503);
    assert.ok(!(await r.text()).includes(credentials.password));
  }
});
