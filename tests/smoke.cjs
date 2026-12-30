const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const storage=new Map();
function start(){
  const elements={};
  function element(id){return {id,style:{},dataset:{},hidden:false,children:[],textContent:'',value:'',clientWidth:0,clientHeight:0,classList:{toggle(){}},setAttribute(){},addEventListener(){},replaceChildren(){this.children=[]},append(...a){this.children.push(...a)},appendChild(a){this.children.push(a)},remove(){},showModal(){this.open=true},close(){this.open=false}}}
  const get=id=>elements[id]??=(element(id));
  const document={getElementById:get,createElement:()=>element(''),querySelectorAll:()=>[]};
  const c={document,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},fetch:()=>new Promise(()=>{}),AbortController,setTimeout:()=>0,clearTimeout(){},requestAnimationFrame(){},Map,Set,console,confirm:()=>true,addEventListener(){},scrollTo(){}};
  c.window=c;vm.createContext(c);
  for(const f of ['app.js','journal.js'])vm.runInContext(fs.readFileSync('app/src/main/assets/'+f,'utf8'),c);
  return {c,get};
}
const {c,get}=start();
const data={current:{temperature_2m:21,relative_humidity_2m:70,wind_speed_10m:8,weather_code:0,time:'2026-12-30T12:00'},daily:{time:['2026-12-30'],weather_code:[0],temperature_2m_min:[18],temperature_2m_max:[25]},hourly:{time:['2026-12-30T13:00'],temperature_2m:[22],weather_code:[0]}};
c.onWeather(JSON.stringify({id:1,data}));
assert.equal(get('humidity').textContent,'70%');assert.equal(get('forecastList').children.length,1);assert.equal(get('hourlyList').children.length,1);
vm.runInContext('loadWeather()',c);c.onWeather(JSON.stringify({id:2,error:'offline'}));assert.match(get('updated').textContent,/离线缓存/);
c.onWeather(JSON.stringify({id:1,data:{current:{temperature_2m:99}}}));assert.match(get('temp').innerHTML,/21/);
get('addVisit').onclick();get('visitName').value='广州塔';get('visitCity').value='广州';get('visitDate').value='2026-12-30';get('visitNotes').value='旅行记录';get('visitForm').onsubmit({preventDefault(){}});
assert.equal(JSON.parse(storage.get('travel.visits')).length,1);
const other=start();assert.equal(other.get('visitList').children.length,1);
const actions=other.get('visitList').children[0].children.at(-1).children;actions[1].onclick();other.get('visitNotes').value='修改';other.get('visitForm').onsubmit({preventDefault(){}});
assert.equal(JSON.parse(storage.get('travel.visits'))[0].notes,'修改');
other.get('visitList').children[0].children.at(-1).children[2].onclick();
assert.equal(JSON.parse(storage.get('travel.visits')).length,0);
console.log('PASS weather forecast, stale response isolation, offline cache, visit create/reload/edit/delete');
