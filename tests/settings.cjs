const vm = require('node:vm');
const fs = require('node:fs');
const assert = require('node:assert/strict');
function store() {
  const data = {};
  return {data, get: async keys => typeof keys === 'string' ? {[keys]: data[keys]} : {...keys,...data},
    set: async values => Object.assign(data,values),
    remove: async keys => [].concat(keys).forEach(k => delete data[k])};
}
async function test(app) {
  const local = store(), session = store();
  const ctx = vm.createContext({URL, AbortSignal, browser:{storage:{local, session}}});
  vm.runInContext(fs.readFileSync(`${app}/lib/router.js`, 'utf8'), ctx);
  const s = await ctx.loadSettings();
  assert.equal(s.remember,false);
  assert.throws(()=>ctx.checkEndpoint('http://router.test',false));
  assert.throws(()=>ctx.checkEndpoint('file:///test',true));
  assert.throws(()=>ctx.checkEndpoint('https://user@router.test',true));
  ctx.checkEndpoint('http://router.test',true);
  ctx.checkEndpoint('https://router.test',false);
  Object.assign(s,{password:'fixture',mihomoSecret:'fixture2',mihomoUrl:'https://api.test'});
  await ctx.saveSettings({...s,remember:true});
  assert.equal(local.data.password,'fixture');
  await ctx.saveSettings(s);
  assert(!('password' in local.data || 'mihomoSecret' in local.data));
  assert.equal((await ctx.loadSettings()).password,'fixture');
  await session.remove('credentials');
  assert.equal((await ctx.loadSettings()).password,'');
  assert.equal((await ctx.loadSettings()).mihomoSecret,'');
  console.log(app, 'settings OK');
}
Promise.all(['chrome','firefox'].map(test)).catch(e=>{console.error(e);process.exitCode=1});