// Scratch comparison only: same endpoints, own code on Web Crypto. Not production code.
import { DurableObject } from "cloudflare:workers";
const S = crypto.subtle, te = new TextEncoder();
const b = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const u = (a) => btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const rnd = () => u(crypto.getRandomValues(new Uint8Array(32)));
const sha = async (x) => new Uint8Array(await S.digest("SHA-256", typeof x === "string" ? te.encode(x) : x));
const hash = async (t) => u(await sha(t));
const same = (x, y) => x.length === y.length && x.every((v, i) => v === y[i]);
function der2raw(d) {
  if (d[0] !== 0x30 || d[1] !== d.length - 2) throw Error("der");
  let o = 2; const out = new Uint8Array(64);
  for (let i = 0; i < 2; i++) {
    if (d[o] !== 2) throw Error("der"); const l = d[o + 1]; let v = d.subarray(o + 2, o + 2 + l); if (v.length !== l || !l) throw Error("der"); o += 2 + l;
    while (v.length > 32 && v[0] === 0) v = v.subarray(1); if (v.length > 32) throw Error("der"); out.set(v, 32 * i + 32 - v.length);
  }
  if (o !== d.length) throw Error("der"); return out;
}
async function common(cdj, ad, type, challengeHash, origin, rpId) {
  const c = JSON.parse(new TextDecoder().decode(cdj));
  if (c.type !== type || (await hash(c.challenge)) !== challengeHash || c.origin !== origin || c.crossOrigin) throw Error("client data");
  if (ad.length < 37 || !same(ad.subarray(0, 32), await sha(rpId)) || !(ad[32] & 1) || !(ad[32] & 4)) throw Error("auth data");
}
const DAY = 864e5, mail = [];
const cookie = (n, v, age) => `${n}=${v}; Max-Age=${age}; Path=/; HttpOnly; Secure; SameSite=Lax`;
export class Auth extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.r = this.w = 0; this.origin = "http://localhost:8811"; this.rp = "localhost";
    ctx.storage.sql.exec(`create table if not exists member(id text primary key, email text not null unique, created integer not null) without rowid;
      create table if not exists session(hash text primary key, member text not null, expires integer not null, created integer not null) without rowid;
      create index if not exists session_member on session(member);
      create table if not exists once(hash text primary key, kind text not null, value text not null, expires integer not null) without rowid;
      create table if not exists passkey(id text primary key, member text not null, spki text not null, counter integer not null, created integer not null) without rowid;
      create index if not exists passkey_member on passkey(member);`);
  }
  q(s, ...a) { const c = this.ctx.storage.sql.exec(s, ...a), rows = c.toArray(); this.r += c.rowsRead; this.w += c.rowsWritten; return rows; }
  async put(kind, value, ms) { const t = rnd(); this.q("insert into once values(?,?,?,?)", await hash(t), kind, value, Date.now() + ms); return t; }
  async take(kind, t) { const [x] = this.q("delete from once where hash=? and kind=? returning value,expires", await hash(t || ""), kind); return x && x.expires > Date.now() ? x.value : null; }
  jar(req) { return Object.fromEntries((req.headers.get("cookie") || "").split("; ").map((x) => { const i = x.indexOf("="); return [x.slice(0, i), x.slice(i + 1)]; })); }
  async who(req) {
    const t = this.jar(req).sid; if (!t) return null; const h = await hash(t), now = Date.now();
    const [s] = this.q("select s.member,s.expires,m.email from session s join member m on m.id=s.member where s.hash=?", h);
    if (!s || s.expires <= now) return null; if (s.expires < now + 29 * DAY) this.q("update session set expires=? where hash=?", now + 30 * DAY, h);
    return { ...s, h };
  }
  async open(member) { const t = rnd(), now = Date.now(); this.q("insert into session values(?,?,?,?)", await hash(t), member, now + 30 * DAY, now); return cookie("sid", t, 2592000); }
  async fetch(req) {
    const url = new URL(req.url), p = url.pathname, J = (x, s = 200, h = {}) => Response.json(x, { status: s, headers: h });
    if (p === "/t/abort") this.ctx.abort("trial"); if (p === "/noop") { await req.text(); return new Response("ok"); }
    if (p === "/t/mails") return J(mail.splice(0)); if (p === "/t/mail") return J(mail.at(-1) ?? null);
    if (p === "/t/reset") { this.r = this.w = 0; return new Response("ok"); }
    if (p === "/t/stats") return J({ read: this.r, written: this.w, log: [] });
    if (p === "/t/sql") return J(this.ctx.storage.sql.exec(await req.text()).toArray());
    if (req.method === "POST" && req.headers.get("origin") !== this.origin) return J({ error: "origin" }, 403);
    const at = p.replace("/api/auth", "");
    try {
      if (at === "/sign-in/magic-link") {
        const { email } = await req.json(); if (typeof email !== "string" || email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(email)) return J({ error: "email" }, 400);
        mail.push({ token: await this.put("link", email.toLowerCase(), 6e5) }); return J({ status: true });
      }
      if (at === "/magic-link/verify") {
        const email = await this.take("link", url.searchParams.get("token")); if (!email) return J({ error: "link" }, 400);
        let [m] = this.q("select id from member where email=?", email); if (!m) { m = { id: rnd() }; this.q("insert into member values(?,?,?)", m.id, email, Date.now()); }
        return new Response(null, { status: 302, headers: { location: "/", "set-cookie": await this.open(m.id) } });
      }
      if (at === "/passkey/generate-authenticate-options") { const ch = rnd(), t = await this.put("get", await hash(ch), 3e5); return J({ challenge: ch, rpId: this.rp, userVerification: "required" }, 200, { "set-cookie": cookie("ch", t, 300) }); }
      if (at === "/passkey/verify-authentication") {
        const { response: r } = await req.json(), want = await this.take("get", this.jar(req).ch); if (!want) return J({ error: "challenge" }, 400);
        const [k] = this.q("select * from passkey where id=?", r.id); if (!k) return J({ error: "passkey" }, 401);
        const ad = b(r.response.authenticatorData), cdj = b(r.response.clientDataJSON); await common(cdj, ad, "webauthn.get", want, this.origin, this.rp);
        const key = await S.importKey("spki", b(k.spki), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]), d = new Uint8Array(ad.length + 32); d.set(ad); d.set(await sha(cdj), ad.length);
        if (!(await S.verify({ name: "ECDSA", hash: "SHA-256" }, key, der2raw(b(r.response.signature)), d))) return J({ error: "signature" }, 401);
        const n = new DataView(ad.buffer).getUint32(33); if ((n || k.counter) && n <= k.counter) return J({ error: "counter" }, 401);
        if (n !== k.counter) this.q("update passkey set counter=? where id=?", n, k.id);
        return J({ ok: true }, 200, { "set-cookie": await this.open(k.member) });
      }
      const me = await this.who(req);
      if (at === "/get-session") return J(me && { member: me.member, email: me.email });
      if (!me) return J({ error: "sign in" }, 401);
      if (at === "/passkey/generate-register-options") { const ch = rnd(), t = await this.put("create", await hash(ch) + " " + me.member, 3e5); return J({ challenge: ch, rp: { id: this.rp, name: "Trial" }, user: { id: u(te.encode(me.member)), name: me.email, displayName: me.email }, pubKeyCredParams: [{ type: "public-key", alg: -7 }], attestation: "none", authenticatorSelection: { residentKey: "required", userVerification: "required" } }, 200, { "set-cookie": cookie("ch", t, 300) }); }
      if (at === "/passkey/verify-registration") {
        const { response: r } = await req.json(), [want, mem] = ((await this.take("create", this.jar(req).ch)) || "").split(" "); if (!want || mem !== me.member) return J({ error: "challenge" }, 400);
        const ad = b(r.response.authenticatorData); await common(b(r.response.clientDataJSON), ad, "webauthn.create", want, this.origin, this.rp);
        const L = (ad[53] << 8) | ad[54]; if (!(ad[32] & 0x40) || r.response.publicKeyAlgorithm !== -7 || !same(ad.subarray(55, 55 + L), b(r.id))) throw Error("credential");
        await S.importKey("spki", b(r.response.publicKey), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
        this.q("insert into passkey values(?,?,?,?,?)", r.id, me.member, r.response.publicKey, new DataView(ad.buffer).getUint32(33), Date.now()); return J({ ok: true });
      }
      if (req.method !== "POST") return J({}, 404);
      if (at === "/sign-out") { this.q("delete from session where hash=?", me.h); return J({ ok: true }, 200, { "set-cookie": cookie("sid", "", 0) }); }
      if (at === "/revoke-sessions") { this.q("delete from session where member=?", me.member); return J({ ok: true }); }
      if (at === "/delete-user") { for (const [t, c, v] of [["session", "member", me.member], ["passkey", "member", me.member], ["once", "value", me.email], ["member", "id", me.member]]) this.q(`delete from ${t} where ${c}=?`, v); return J({ ok: true }); }
    } catch (e) { return J({ error: "bad request" }, 400); }
    return J({}, 404);
  }
}
export default { fetch(req, env) { if (new URL(req.url).pathname === "/") return new Response("<!doctype html><title>t</title>", { headers: { "content-type": "text/html" } }); return env.AUTH.get(env.AUTH.idFromName("own")).fetch(req); } };
