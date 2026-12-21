// Optional integration test: npm install --no-save jsdom@27.4.0
const {JSDOM}=require('jsdom');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const wait=()=>new Promise(r=>setTimeout(r,12));
async function run(app){
 const read=n=>fs.readFileSync(`${app}/${n}`,'utf8');
 const w=new JSDOM(read('popup.html'),{runScripts:'outside-only'}).window;
 const $=s=>w.document.querySelector(s);
 w.scrollTo=()=>{};
 const files={domains:'',geo:''};
 const hosts={'cdn.test':{err:'error'},'shared.test':{err:'error'}};
 let host='movie.example';
 w.browser={tabs:{query:async()=>[{id:1,url:`https://${host}`}]},permissions:{contains:async()=>true},storage:{local:{set:async()=>{}},session:{get:async()=>({tabs:{1:{hosts}}})}}};
 const js=['lib/router.js','lib/groups.js','popup.js'].map(read).join('\n');
 w.eval(js.replace(/init\(\);\s*$/, '')+`\nloadSettings=async()=>({routerUrl:'https://router.test',password:'fixture',listPath:'domains',geoPath:'geo'});Router.prototype.login=async()=>{};Router.prototype.geosite=async()=>({});Router.prototype.rpc=window.rpcStub;window.start=async()=>{candidates={site:[],cdn:[]};await init()}`.replace('window.rpcStub','(o,m,a)=>window.stub(m,a)'));
 w.stub=(m,a)=>{if(m==='write') files[a.path]=a.data;return {data:files[a.path]}};
 $('#review').showModal=function(){this.open=true};$('#review').close=function(){this.open=false};
 async function click(s){assert($(s),s);$(s).click();await wait()}
 await w.start();await click('#add');assert.match(files.domains,/# vrr1 \+\.movie.example shared.test/);
 host='music.example';delete hosts['cdn.test'];await w.start();await click('#cdn input');await click('#add');assert.match(files.domains,/# vrr1 \+\.music.example shared.test/);
 host='movie.example';await w.start();const orig=files.domains;await click('#covered button');assert($('#review').open);assert($('#choices input:disabled'));await click('#confirm');assert(!files.domains.includes('cdn.test'));assert(files.domains.includes('shared.test'));await click('#undo');assert.equal(files.domains,orig);
 files.domains='movie.example\nshared.test\n';await w.start();await click('#covered button');assert.equal($('#choices input').checked,false);await click('#confirm');assert.equal(files.domains,'shared.test\n');
 files.domains='movie.example\n';await w.start();await click('#covered button');assert.equal(files.domains,'');await click('#undo');assert.equal(files.domains,'movie.example\n');files.domains+='other.test\n';await click('#covered button');assert.equal(files.domains,'movie.example\nother.test\n');assert.match($('#status').textContent,/изменился/);w.close();console.log(app,'popup OK');
}
Promise.all(['chrome','firefox'].map(run)).catch(e=>{console.error(e);process.exitCode=1});