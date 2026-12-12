const cacache = require('C:/Program Files/nodejs/node_modules/npm/node_modules/cacache');
const source = 'C:/Users/Oishi/AppData/Local/npm-cache/_cacache';
const target = 'C:/Users/Oishi/OneDrive/Desktop/SENTRA/.npm-cache/_cacache';
(async () => {
 const entries = Object.values(await cacache.ls(source)).filter(e => e.key.startsWith('make-fetch-happen:request-cache:https://registry.npmjs.org/') && (e.size < 30000000 || !e.key.endsWith('.tgz')));
 let copied = 0;
 for (let i=0; i<entries.length; i+=20) await Promise.all(entries.slice(i,i+20).map(async e => {
  try {const data = await cacache.get(source,e.key); await cacache.put(target,e.key,data.data,{metadata:data.metadata}); copied++;} catch {}
 }));
 console.log('Copied readable npm cache entries:',copied);
})();


