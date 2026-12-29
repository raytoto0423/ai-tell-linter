import { readdirSync, readFileSync } from 'node:fs'; import { join } from 'node:path';
const load = (d) => readdirSync(d).filter((f) => f.endsWith('.html')).map((f) => readFileSync(join(d, f), 'utf8'));
const ai = load(process.argv[2]), hu = load(process.argv[3]);
const T = [/border-radius\s*:\s*(?:8|10|12|15|16|20)px/i, /max-width\s*:\s*(?:600|800|1000|1200)px/i, /box-shadow\s*:\s*0\s+\d+px\s+\d+px\s+rgba\(/i,
 /:hover\s*\{[^}]*transform\s*:\s*(?:translateY|scale)/i, /#4CAF50/i, /auto-(?:fit|fill)/i, /transition\s*:\s*all/i, /text-shadow\s*:[^;]*0\s+0\s+\d+px|box-shadow\s*:[^;]*0\s+0\s+\d+px/i,
 /font-family\s*:\s*[^;]*(?:Segoe UI|Arial|-apple-system|Roboto)/i, /text-align\s*:\s*center/i];
const cnt = (c) => T.filter((r) => r.test(c)).length;
for (const k of [2,3,4,5]) console.log('>=',k,'ai',(ai.filter((c)=>cnt(c)>=k).length/ai.length).toFixed(3),'human',(hu.filter((c)=>cnt(c)>=k).length/hu.length).toFixed(3), hu.filter((c)=>cnt(c)>=k).length);
