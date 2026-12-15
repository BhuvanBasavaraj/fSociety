import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { randomBytes } from "node:crypto";
import test from "node:test";

// Next provides this import guard during bundling. These tests run directly in Node.
registerHooks({resolve(id, context, next) {
  if (id==="server-only") return {url:"data:text/javascript,export default {}",shortCircuit:true};
  return next(id,context);
}});
const {authenticate,viewer,revoke,database,pages} = await import("../lib/database.ts");

test("registration, login and logout through the Supabase client",async t=>{
  process.env.NEXT_PUBLIC_SUPABASE_URL="https://test.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY="test-only";
  const password = randomBytes(24).toString("hex");
  const users = new Map();
  const sessions = new Map();
  t.mock.method(globalThis,"fetch",async (url,options)=>{
    const {pathname,searchParams:q} = new URL(url);
    assert.equal(String(options.body).includes(password),false);
    if (pathname.endsWith("/fs_users")) {
      if (options.method==="GET") {
        const row = users.get(q.get("name").slice(3));
        return Response.json(row?[row]:[]);
      }
      const row = JSON.parse(options.body);
      if (users.has(row.name)) return Response.json({code:"23505"},{status:409});
      users.set(row.name,row);
    } else {
      assert.ok(pathname.endsWith("/fs_sessions"));
      if (options.method==="DELETE") {
        sessions.delete(q.get("or").match(/digest\.eq\.([a-f0-9]+)/)[1]);
      } else if (options.method==="GET") {
        const row = sessions.get(q.get("digest").slice(3));
        return Response.json(row && row.expires_at>q.get("expires_at").slice(3)?[row]:[]);
      } else {
        const row = JSON.parse(options.body);
        sessions.set(row.digest,row);
      }
    }
    return new Response(null,{status:201});
  });
  const db = database();
  const first = await authenticate(db,true,"alice",password,"");
  assert.ok(first);
  assert.equal(sessions.has(first),false);
  assert.equal(await viewer(db,first),"alice");
  assert.equal(await authenticate(db,true,"alice",password,""),null);
  assert.equal(await authenticate(db,false,"alice","wrong-password",""),null);
  await authenticate(db,true,"bravo",password,"");
  assert.match(users.get("alice").password_hash,/^[a-f0-9]{128}$/);
  assert.notEqual(users.get("alice").password_hash,users.get("bravo").password_hash);
  const next = await authenticate(db,false,"alice",password,first);
  assert.equal(await viewer(db,first),null);
  assert.equal(await viewer(db,next),"alice");
  await revoke(db,next);
  assert.equal(await viewer(db,next),null);
});

test("profile history respects a smaller database row cap",async ()=>{
  const history = [1,2,3,4,5];
  const rows = await pages(async start=>({data:history.slice(start,start+2),error:null}));
  assert.deepEqual(rows,history);
});
