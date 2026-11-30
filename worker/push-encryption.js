const unb64=s=>{if(typeof s!=='string'||!/^[A-Za-z0-9_-]+={0,2}$/.test(s)||s.length>200)throw Error('Invalid key');return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));};
const joinBytes=(...parts)=>{const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let i=0;for(const p of parts){out.set(p,i);i+=p.length;}return out;};
async function pushHmac(key,data){const k=await crypto.subtle.importKey('raw',key,{name:'HMAC',hash:'SHA-256'},false,['sign']);return new Uint8Array(await crypto.subtle.sign('HMAC',k,data));}
// RFC 8291 / RFC 8188: one authenticated aes128gcm record per notification.
async function encryptPush(message,keys) {
 const ua=unb64(keys.p256dh),auth=unb64(keys.auth),pair=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
 const pub=new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey)),other=await crypto.subtle.importKey('raw',ua,{name:'ECDH',namedCurve:'P-256'},false,[]);
 const secret=new Uint8Array(await crypto.subtle.deriveBits({name:'ECDH',public:other},pair.privateKey,256));
 const prkKey=await pushHmac(auth,secret),ikm=await pushHmac(prkKey,joinBytes(utf8('WebPush: info\0'),ua,pub,new Uint8Array([1])));
 const salt=crypto.getRandomValues(new Uint8Array(16)),prk=await pushHmac(salt,ikm);
 const cek=(await pushHmac(prk,joinBytes(utf8('Content-Encoding: aes128gcm\0'),new Uint8Array([1])))).slice(0,16);
 const nonce=(await pushHmac(prk,joinBytes(utf8('Content-Encoding: nonce\0'),new Uint8Array([1])))).slice(0,12);
 const plaintext=joinBytes(utf8(JSON.stringify(message)),new Uint8Array([2]));if(plaintext.length>2000)throw Error('Push message too large');
 const key=await crypto.subtle.importKey('raw',cek,'AES-GCM',false,['encrypt']);
 const encrypted=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce,tagLength:128},key,plaintext));
 return joinBytes(salt,new Uint8Array([0,0,16,0,65]),pub,encrypted);
}
