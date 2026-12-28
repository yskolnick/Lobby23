// Library-free passkey check. fmt "none"; key arrives as SPKI from getPublicKey().
const S=crypto.subtle, b=s=>Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
const u=a=>btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const same=(x,y)=>x.length===y.length&&x.every((v,i)=>v===y[i]);
const sha=async x=>new Uint8Array(await S.digest("SHA-256",x));
function der2raw(d){ // strict SEQUENCE{INTEGER,INTEGER} -> r||s
 if(d[0]!==0x30||d[1]!==d.length-2)throw Error("der");
 let o=2;const out=new Uint8Array(64);
 for(let i=0;i<2;i++){if(d[o]!==2)throw Error("der");const l=d[o+1];let v=d.subarray(o+2,o+2+l);if(v.length!==l||!l)throw Error("der");o+=2+l;
  while(v.length>32&&v[0]===0)v=v.subarray(1);if(v.length>32)throw Error("der");out.set(v,32*i+32-v.length)}
 if(o!==d.length)throw Error("der");return out}
async function common(cdj,ad,type,challenge,origin,rpId){
 const c=JSON.parse(new TextDecoder().decode(cdj));
 if(c.type!==type)throw Error("type");if(c.challenge!==challenge)throw Error("challenge");if(c.origin!==origin)throw Error("origin");if(c.crossOrigin)throw Error("crossOrigin");
 if(ad.length<37||!same(ad.subarray(0,32),await sha(new TextEncoder().encode(rpId))))throw Error("rpId");
 if(!(ad[32]&1))throw Error("UP");if(!(ad[32]&4))throw Error("UV")}
export default{async fetch(req){const p=new URL(req.url).pathname;
 if(p==="/noop"){await req.text();return new Response("ok")}
 if(p==="/")return new Response("<!doctype html><title>x</title>",{headers:{"content-type":"text/html"}});
 try{const m=await req.json();
  if(p==="/register"){const ad=b(m.authData);await common(b(m.cdj),ad,"webauthn.create",m.challenge,m.origin,m.rpId);
   if(!(ad[32]&0x40)||m.alg!==-7)throw Error("attested data");const L=ad[53]<<8|ad[54];
   if(!same(ad.subarray(55,55+L),b(m.id)))throw Error("credential id");
   await S.importKey("spki",b(m.spki),{name:"ECDSA",namedCurve:"P-256"},false,["verify"]);return Response.json({ok:true,flags:ad[32],idLen:L,spkiLen:b(m.spki).length})}
  if(p==="/login"){const ad=b(m.authData),cdj=b(m.cdj);await common(cdj,ad,"webauthn.get",m.challenge,m.origin,m.rpId);
   const k=await S.importKey("spki",b(m.spki),{name:"ECDSA",namedCurve:"P-256"},false,["verify"]);
   const h=await sha(cdj),d=new Uint8Array(ad.length+32);d.set(ad);d.set(h,ad.length);
   const ok=await S.verify({name:"ECDSA",hash:"SHA-256"},k,der2raw(b(m.sig)),d);return Response.json({ok})}
 }catch(e){return Response.json({ok:false,error:e.message},{status:400})}
 return new Response("",{status:404})}};
