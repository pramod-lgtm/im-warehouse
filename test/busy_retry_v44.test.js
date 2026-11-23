const fs=require('fs'),vm=require('vm'),assert=require('assert');
const s=fs.readFileSync(__dirname+'/../app.js','utf8');
const a=s.indexOf('/** v44: if the server says busy'), b=s.indexOf('function signOut(');
const toasts=[]; let n=0, timers=[];
const ctx={S:{token:'x'},apiUrl:()=>'u',go(){},busy(){},toast:(m)=>toasts.push(m),signOut(){},cacheClear(){},READ_ACTIONS:{},
 setTimeout:(f,ms)=>{timers.push(ms);f();},Promise,
 fetch:()=>{n++;const body=n<3?{ok:false,busy:1,error:'busy msg'}:{ok:true,data:[1,2]};return Promise.resolve({ok:true,text:()=>Promise.resolve(JSON.stringify(body))});}};
vm.createContext(ctx); vm.runInContext(s.slice(a,b),ctx);
ctx.call('delivery',{ids:[1]}).then(d=>{assert.deepEqual(d,[1,2]);assert.equal(n,3);assert.deepEqual(timers,[8000,16000]);
 n=-10; return ctx.call('delivery',{}).then(()=>{throw new Error('should fail')},e=>{assert.equal(e.message,'busy msg');assert.equal(n,-7);console.log('retry test ok; gives up after 3 tries');});}).catch(e=>{console.error(e);process.exit(1)});
