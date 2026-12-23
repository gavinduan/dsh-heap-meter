import v8 from 'node:v8';
import vm from 'node:vm';
const mem = () => { const m = process.memoryUsage(); return { heapUsedMB: +(m.heapUsed/1048576).toFixed(1), heapTotalMB: +(m.heapTotal/1048576).toFixed(1), rssMB: +(m.rss/1048576).toFixed(1) }; };
console.log('has global.gc before:', typeof globalThis.gc);
console.log('start', mem());
// allocate ~300MB of garbage held only by a local variable inside a function
function churn(){ const a=[]; for(let i=0;i<300;i++) a.push(new Array(1024*1024/8).fill(i)); return a.length; }
console.log('churn', churn());
console.log('after churn (before gc)', mem());
v8.setFlagsFromString('--expose_gc');
const gc = vm.runInNewContext('gc');
console.log('gc type:', typeof gc);
const t0 = performance.now();
try { gc(); } catch(e){ console.log('gc() err', e.message); }
console.log('after gc()', mem(), 'took', (performance.now()-t0).toFixed(1),'ms');
try { gc({ type: 'major', execution: 'sync' }); console.log('gc(opts) ok'); } catch(e){ console.log('gc(opts) err', e.message); }
console.log('after gc(opts)', mem());
console.log('global.gc now:', typeof globalThis.gc);