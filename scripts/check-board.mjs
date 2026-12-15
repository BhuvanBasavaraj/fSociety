import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { openStore } from "../lib/store.mjs";

const base = "http://127.0.0.1:3000";
const name = "check_"+randomBytes(6).toString("hex");
const password = randomBytes(24).toString("hex");
let cookie = "";
async function request(body, status=200, path="/api/board") {
  const res = await fetch(base+path,{
    headers:{"content-type":"application/json",origin:base,cookie},
    method:body?"POST":"GET",body:JSON.stringify(body)
  });
  assert.equal(res.status,status,path+" "+(body?.action??""));
  if(res.headers.has("set-cookie")) cookie=res.headers.get("set-cookie").split(";")[0];
  return res.json();
}

const db = openStore();
let registered = false;
try {
  assert.equal(await request({action:"register",name,password}),name);
  registered = true;
  assert.equal(await request(undefined,200,"/api/board?session"),name);
  await request({action:"register",name:name.toUpperCase(),password},401);
  const post = await request({action:"thread",username:name,channel:"bengaluru",title:name,excerpt:"Test",body_text:"Test body"});
  assert.equal(post.username,name);
  assert.ok((await request(undefined,200,"/api/board?channel=bengaluru")).some(t=>t.id===post.id));
  await request({action:"reply",username:name,thread:post.id,content:"Member reply"});
  const old = cookie;
  await request({action:"logout"});
  cookie = old;
  assert.equal(await request(undefined,200,"/api/board?session"),null);
  await request({action:"reply",username:name,thread:post.id,content:"Wrong account"},409);
  await request({action:"reply",username:null,thread:post.id,content:"Guest reply"});
  const data = await request(undefined,200,"/api/board?thread="+post.id);
  assert.deepEqual(data.replies.map(r=>r.username),[name,null]);
  for(const path of ["/board","/s/bengaluru","/thread/"+post.id,"/u/"+name]){
    const page = await fetch(base+path);
    assert.equal(page.status,200);
    const html = await page.text();
    assert.ok(!html.includes("NEXT_HTTP_ERROR_FALLBACK;404"));
    assert.ok(!html.includes("data-dgst=") && !html.includes("Only plain objects"), "Server rendering failed");
    if(path.startsWith("/u/")) for(const phrase of ['href="/u/'+name+'"',"Member reply","Guest reply","Replies from others"]) assert.ok(html.includes(phrase),phrase);
    console.log(path.split("/")[1],"OK");
  }
  await request({action:"login",name,password:"incorrect-password"},401);
  assert.equal(await request({action:"login",name,password}),name);
  console.log("Account, session, discussion and profile checks passed");
} finally {
  if (registered) {
    db.exec("BEGIN IMMEDIATE");
    db.prepare("DELETE FROM sessions WHERE name=?").run(name);
    db.prepare("DELETE FROM replies WHERE thread_id IN (SELECT id FROM threads WHERE username=?) AND content IN ('Guest reply','Member reply')").run(name);
    db.prepare("DELETE FROM threads WHERE username=? AND title=?").run(name,name);
    db.prepare("DELETE FROM users WHERE name=?").run(name);
    db.exec("COMMIT");
  }
  db.close();
}
