import crypto from 'node:crypto';

const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const sessionSecret=process.env.SESSION_SECRET;
if(typeof sessionSecret!=='string'||sessionSecret.length<32)throw new Error('SESSION_SECRET must contain at least 32 characters.');
const key=crypto.createHash('sha256').update(sessionSecret).digest();
function base32Encode(buffer){let bits=0,value=0,out='';for(const byte of buffer){value=(value<<8)|byte;bits+=8;while(bits>=5){out+=alphabet[(value>>>(bits-5))&31];bits-=5;}}if(bits)out+=alphabet[(value<<(5-bits))&31];return out;}
function base32Decode(value){let bits=0,buffer=0,out=[];for(const char of value.toUpperCase().replace(/=+$/,'')){const index=alphabet.indexOf(char);if(index<0)throw Error('Invalid TOTP secret');buffer=(buffer<<5)|index;bits+=5;if(bits>=8){out.push((buffer>>>(bits-8))&255);bits-=8;}}return Buffer.from(out);}
export function createTotpSecret(){return base32Encode(crypto.randomBytes(20));}
export function totpAt(secret,time=Date.now()){const counter=Math.floor(time/30000),message=Buffer.alloc(8);message.writeUInt32BE(Math.floor(counter/0x100000000),0);message.writeUInt32BE(counter>>>0,4);const digest=crypto.createHmac('sha1',base32Decode(secret)).update(message).digest(),offset=digest[digest.length-1]&15,number=(digest.readUInt32BE(offset)&0x7fffffff)%1_000_000;return String(number).padStart(6,'0');}
export function verifyTotp(secret,code,time=Date.now()){if(typeof code!=='string'||!/^\d{6}$/.test(code))return false;for(const drift of [-30000,0,30000]){const expected=Buffer.from(totpAt(secret,time+drift)),actual=Buffer.from(code);if(expected.length===actual.length&&crypto.timingSafeEqual(expected,actual))return true;}return false;}
export function encryptTotpSecret(secret){const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',key,iv),encrypted=Buffer.concat([cipher.update(secret,'utf8'),cipher.final()]);return [iv,cipher.getAuthTag(),encrypted].map(part=>part.toString('base64url')).join('.');}
export function decryptTotpSecret(value){const [iv,tag,data]=value.split('.').map(part=>Buffer.from(part,'base64url')),decipher=crypto.createDecipheriv('aes-256-gcm',key,iv);decipher.setAuthTag(tag);return Buffer.concat([decipher.update(data),decipher.final()]).toString('utf8');}
export function totpUri(secret,account){return `otpauth://totp/VIDEOGO:${encodeURIComponent(account)}?secret=${secret}&issuer=VIDEOGO&algorithm=SHA1&digits=6&period=30`;}
