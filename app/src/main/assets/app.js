"use strict";
const $ = id => document.getElementById(id);
const presets = [
  {name:"华南理工大学 · 五山",lat:23.154,lon:113.347},
  {name:"广州塔",lat:23.1065,lon:113.3246},
  {name:"珠江新城",lat:23.1195,lon:113.3246},
  {name:"广州东站",lat:23.1503,lon:113.3231}
];
let selected = {...presets[0]}, center = {...presets[0]}, zoom = 15;
let requestId = 0, forecast = null, hours = null, currentTime = "", page = "mapPage", toastTimer;
let saved = [];
try { saved = JSON.parse(localStorage.getItem("fieldatlas.saved") || "[]"); if (!Array.isArray(saved)) saved = []; } catch (_) {}
function toast(message) {
  $("toast").textContent = message; $("toast").style.display = "block";
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $("toast").style.display = "none", 3300);
}
function project(lat, lon, z) {
  const size = 256 * 2 ** z, s = Math.sin(Math.max(-85,Math.min(85,lat))*Math.PI/180);
  return {x:(lon+180)/360*size,y:(0.5-Math.log((1+s)/(1-s))/(4*Math.PI))*size};
}
function unproject(x,y,z) {
  const size=256*2**z;
  return {lon:((x/size*360+180)%360+360)%360-180,
    lat:Math.max(-85,Math.min(85,Math.atan(Math.sinh(Math.PI*(1-2*Math.max(0,Math.min(size,y))/size)))*180/Math.PI))};
}
const tiles = new Map();
function drawMap() {
  const w=$("map").clientWidth,h=$("map").clientHeight;
  if (!w || !h) return;
  const c=project(center.lat,center.lon,zoom), left=c.x-w/2, top=c.y-h/2, n=2**zoom, needed=new Set();
  for (let x=Math.floor(left/256);x<=Math.floor((left+w)/256);x++) {
    for (let y=Math.floor(top/256);y<=Math.floor((top+h)/256);y++) {
      if(y<0||y>=n) continue;
      const key=zoom+"/"+x+"/"+y; needed.add(key);
      let img=tiles.get(key);
      if(!img) {
        img=document.createElement("img"); img.alt=""; img.draggable=false;
        img.dataset.state="loading"; tiles.set(key,img);
        img.onload=()=>{img.dataset.state="ok"; updateMapStatus();};
        img.onerror=()=>{img.dataset.state="error"; img.style.visibility="hidden"; updateMapStatus();};
        img.src="https://tile.openstreetmap.org/"+zoom+"/"+((x%n+n)%n)+"/"+y+".png";
        $("tiles").appendChild(img);
      }
      img.style.left=(x*256-left)+"px"; img.style.top=(y*256-top)+"px";
    }
  }
  for (const [key,img] of tiles) if(!needed.has(key)) {img.remove(); tiles.delete(key);}
  const p=project(selected.lat,selected.lon,zoom);
  let dx=p.x-c.x;
  if(dx>256*n/2) dx-=256*n;
  if(dx< -256*n/2) dx+=256*n;
  $("pin").style.left=(w/2+dx)+"px"; $("pin").style.top=(h/2+p.y-c.y)+"px";
  updateMapStatus();
  if(window.drawVisitPins) window.drawVisitPins();
}
function updateMapStatus() {
  const states=[...tiles.values()].map(i=>i.dataset.state);
  $("mapStatus").hidden=states.some(s=>s==="ok");
  $("mapStatus").textContent=states.length && states.every(s=>s==="error") ? "底图加载失败，请检查网络" : "正在加载地图底图";
  $("retryMap").hidden=!states.some(s=>s==="error");
}
$("retryMap").onclick=()=>{
  for (const [key,img] of tiles) {
    if (img.dataset.state === "error") { img.remove(); tiles.delete(key); }
  }
  drawMap();
};
function coordinateText(p) {
  return Math.abs(p.lat).toFixed(5)+"° "+(p.lat>=0?"N":"S")+", "+Math.abs(p.lon).toFixed(5)+"° "+(p.lon>=0?"E":"W");
}
function same(a,b) {return Math.abs(a.lat-b.lat)<0.00001 && Math.abs(a.lon-b.lon)<0.00001;}
function selectPlace(p, recenter=true) {
  selected={...p}; if(recenter) center={...p};
  $("placeName").textContent=p.name || "地图选点";
  $("coords").textContent=coordinateText(p);
  updateSave(); drawMap(); loadWeather();
}
function changeZoom(delta) {zoom=Math.max(3,Math.min(19,zoom+delta)); drawMap();}
$("plus").onclick=()=>changeZoom(1); $("minus").onclick=()=>changeZoom(-1);
let gesture=null;
$("map").addEventListener("pointerdown",e=>{
  if(gesture || e.target.closest(".footpin")) return;
  const c=project(center.lat,center.lon,zoom);
  gesture={id:e.pointerId,x:e.clientX,y:e.clientY,c,moved:false};
  $("map").setPointerCapture(e.pointerId);
});
$("map").addEventListener("pointermove",e=>{
  if(!gesture||gesture.id!==e.pointerId) return;
  const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
  if(Math.hypot(dx,dy)>6) gesture.moved=true;
  if(gesture.moved) {center=unproject(gesture.c.x-dx,gesture.c.y-dy,zoom);drawMap();}
});
$("map").addEventListener("pointerup",e=>{
  if(!gesture||gesture.id!==e.pointerId) return;
  const moved=gesture.moved; gesture=null;
  if(!moved) {
    const r=$("map").getBoundingClientRect(),c=project(center.lat,center.lon,zoom);
    const p=unproject(c.x+e.clientX-r.left-r.width/2,c.y+e.clientY-r.top-r.height/2,zoom);
    selectPlace({...p,name:"地图选点"},false);
  }
});
$("map").addEventListener("pointercancel",()=>gesture=null);
window.addEventListener("resize",drawMap);
function condition(code) {
  if(!Number.isFinite(code)) return "未知天气";
  if(code===0) return "晴";
  if(code<=3) return ["","","多云","阴"][code] || "晴间多云";
  if(code===45||code===48) return "有雾";
  if(code>=51&&code<=57) return "毛毛雨";
  if(code>=61&&code<=67) return "雨";
  if(code>=71&&code<=77) return "雪";
  if(code>=80&&code<=82) return "阵雨";
  if(code===85||code===86) return "阵雪";
  if(code>=95) return "雷雨";
  return "未知天气";
}
function weatherSymbol(code){if(code===0)return "☀️";if(code<=3)return "⛅";if(code===45||code===48)return "🌫️";if(code>=71&&code<=77||code===85||code===86)return "❄️";if(code>=95)return "⛈️";return Number.isFinite(code)?"🌧️":"—";}
function fetchWithTimeout(url) {
  const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),15000);
  return fetch(url,{signal:controller.signal}).finally(()=>clearTimeout(timer));
}
const weatherKey=p=>"travel.weather."+p.lat.toFixed(3)+","+p.lon.toFixed(3);
function loadWeather() {
  const id=++requestId, p={...selected};
  forecast=null; hours=null; currentTime=""; $("weatherIcon").textContent=""; $("forecastSource").textContent="正在获取天气"; $("feels").textContent="体感 —"; $("temp").innerHTML='—<em>°C</em>';
  $("condition").textContent="正在获取天气"; $("humidity").textContent="—"; $("wind").textContent="—";
  $("updated").textContent="数据源 Open-Meteo"; renderForecast();
  if(window.FieldBridge) {FieldBridge.weather(p.lat,p.lon,id);return;}
  const url="https://api.open-meteo.com/v1/forecast?latitude="+p.lat+"&longitude="+p.lon+
    "&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,apparent_temperature&hourly=temperature_2m,weather_code,precipitation_probability&daily=temperature_2m_max,temperature_2m_min,weather_code,sunrise,sunset&timezone=auto&forecast_days=7";
  fetchWithTimeout(url).then(r=>{if(!r.ok) throw Error();return r.json();})
    .then(data=>onWeather(JSON.stringify({id,data}))).catch(()=>onWeather(JSON.stringify({id,error:"天气服务暂时不可用，请检查网络后重试"})));
}
window.onWeather = function(raw) {
  let result; try {result=JSON.parse(raw);} catch (_) {return;}
  if(result.id!==requestId) return;
  let data=result.data, cached=false;
  if(!data || !data.current) {
    try {const item=JSON.parse(localStorage.getItem(weatherKey(selected)) || "null"); if(item){data=item.data;cached=true;}} catch(_){}
  }
  const c=data && data.current;
  if(!c || c.temperature_2m==null) {
    $("condition").textContent=result.error || "天气数据暂不可用";
    $("updated").textContent="点击 ↻ 重试"; $("forecastSource").textContent="天气暂不可用，请返回地图重试"; renderForecast(); return;
  }
  if(!cached) try {
    // Keep only the most recent 12 weather locations.
    const keys=JSON.parse(localStorage.getItem("travel.weather.keys")||"[]").filter(k=>k!==weatherKey(selected));
    keys.push(weatherKey(selected));
    while(keys.length>12) localStorage.removeItem(keys.shift());
    localStorage.setItem("travel.weather.keys",JSON.stringify(keys));
    localStorage.setItem(weatherKey(selected),JSON.stringify({data}));
  } catch(_){}
  $("feels").textContent=c.apparent_temperature==null?"体感 —":"体感 "+Math.round(c.apparent_temperature)+"°C";
  $("temp").innerHTML=Math.round(c.temperature_2m)+'<em>°C</em>';
  $("condition").textContent=condition(c.weather_code);
  $("humidity").textContent=c.relative_humidity_2m == null ? "—" : c.relative_humidity_2m+"%";
  $("wind").textContent=c.wind_speed_10m == null ? "—" : c.wind_speed_10m+" km/h";
  $("updated").textContent=(cached?"离线缓存 ":"预报时刻 ")+String(c.time).replace("T"," ");
  $("forecastSource").textContent=(cached?"离线缓存 · ":"更新于 ")+String(c.time||"").replace("T"," ");
  $("weatherIcon").textContent=weatherSymbol(c.weather_code);
  forecast=data.daily; hours=data.hourly; currentTime=String(c.time||""); renderForecast();
};
$("refresh").onclick=loadWeather;
function row(title,sub,action,tail) {
  const el=document.createElement(action?"button":"div"); el.className="row";
  const text=document.createElement("div"), name=document.createElement("strong"), small=document.createElement("small");
  name.textContent=title;small.textContent=sub;text.append(name,small);el.append(text);
  if(tail) {const t=document.createElement("b");t.textContent=tail;el.append(t);}
  if(action) el.onclick=action;
  return el;
}
function renderForecast() {
  $("forecastPlace").textContent=selected.name || "地图选点";
  const list=$("forecastList");list.replaceChildren();
  const hourly=$("hourlyList"); hourly.replaceChildren();
  $("sunTimes").textContent="";
  if(hours && Array.isArray(hours.time)) hours.time.map((t,i)=>({t,i})).filter(x=>x.t>=currentTime).slice(0,24).forEach(({t,i})=>{
    hourly.append(row(t.slice(11),condition(hours.weather_code?.[i]),null, hours.temperature_2m?.[i]==null?"—":Math.round(hours.temperature_2m[i])+"°"));
  });
  if(forecast?.sunrise?.[0] && forecast?.sunset?.[0]) $("sunTimes").textContent="日出 "+forecast.sunrise[0].slice(11)+"   ·   日落 "+forecast.sunset[0].slice(11);
  if(!forecast || !Array.isArray(forecast.time) || !Array.isArray(forecast.weather_code) ||
     !Array.isArray(forecast.temperature_2m_min) || !Array.isArray(forecast.temperature_2m_max)) {
    list.append(row("暂无预报","请返回地图刷新天气。"));return;
  }
  forecast.time.forEach((date,i)=>list.append(row(i===0?"今天":date,date+" · "+condition(forecast.weather_code[i]),null,
    (forecast.temperature_2m_min[i]==null?"—":Math.round(forecast.temperature_2m_min[i])+"°")+" / "+(forecast.temperature_2m_max[i]==null?"—":Math.round(forecast.temperature_2m_max[i])+"°"))));
}
function updateSave() {
  const exists=saved.some(p=>same(p,selected)); $("save").textContent=exists?"★":"☆";
  $("save").setAttribute("aria-label",exists?"取消收藏":"收藏地点");
}
function persist() {try {localStorage.setItem("fieldatlas.saved",JSON.stringify(saved));} catch (_) {toast("本地存储不可用");} }
$("save").onclick=()=>{
  const i=saved.findIndex(p=>same(p,selected));
  if(i>=0) {saved.splice(i,1);toast("已取消收藏");} else {saved.push({...selected});toast("已收藏地点");}
  persist();updateSave();renderSaved();
};
function renderSaved() {
  const list=$("savedList");list.replaceChildren();
  if(!saved.length) {list.append(row("还没有收藏","在地图页点击星标即可保存地点。"));return;}
  saved.forEach(p=>{
    const container=document.createElement("div");container.className="row";
    const go=row(p.name,coordinateText(p),()=>{showPage("mapPage");selectPlace(p);},"查看");
    go.style.flex="1"; const del=document.createElement("button");del.textContent="删除";
    del.onclick=()=>{saved=saved.filter(q=>!same(p,q));persist();updateSave();renderSaved();};
    container.append(go,del);list.append(container);
  });
}
function showPage(id) {
  page=id;
  ["mapPage","forecastPage","savedPage","journalPage"].forEach(k=>$(k).hidden=k!==id);
  document.querySelectorAll(".nav button").forEach(b=>b.classList.toggle("active",b.dataset.page===id));
  if(id==="mapPage") requestAnimationFrame(drawMap);
  if(id==="forecastPage") renderForecast();
  if(id==="savedPage") renderSaved();
  if(id==="journalPage" && window.renderJournal) window.renderJournal();
  window.scrollTo(0,0);
}
document.querySelectorAll(".nav button").forEach(b=>b.onclick=()=>showPage(b.dataset.page));
$("places").onclick=()=>{
  const list=$("placeList");list.replaceChildren();
  $("searchText").value=""; $("searchStatus").textContent="常用景点 · 也可直接点击地图选点"; searchId++;
  presets.forEach(p=>list.append(row(p.name,coordinateText(p),()=>{$("placeDialog").close();selectPlace(p);},"›")));
  $("placeDialog").showModal();
};
$("closeDialog").onclick=()=>$("placeDialog").close();
$("locate").onclick=()=>{
  if(window.FieldBridge) {toast("正在定位");FieldBridge.locate();return;}
  toast("浏览器预览请使用地点列表");
};
window.onLocation=raw=>{
  const [lat,lon,accuracy]=raw.split(",").map(Number);
  if(!Number.isFinite(lat)||!Number.isFinite(lon)) return;
  showPage("mapPage");selectPlace({lat:Math.max(-85,Math.min(85,lat)),lon,name:"当前位置"});if(Number.isFinite(accuracy)) $("coords").textContent+=" · 精度约 "+Math.round(accuracy)+" m";toast("定位成功");
};
window.onLocationError=message=>toast(message);
window.handleBack=()=>{
  if($("visitDialog").open) { if(!$("closeVisit").disabled) $("visitDialog").close(); return true; }
  if($("placeDialog").open) {$("placeDialog").close();return true;}
  if(page!=="mapPage") {showPage("mapPage");return true;}
  return false;
};
let searchId=0;
$("searchForm").onsubmit=e=>{
  e.preventDefault(); const q=$("searchText").value.trim();
  if(q.length<2) { $("searchStatus").textContent="请输入至少两个字符"; return; }
  const id=++searchId; $("placeList").replaceChildren(); $("searchStatus").textContent="搜索中…";
  const local=presets.filter(p=>p.name.includes(q));
  if(local.length){renderSearchPlaces(local); $("searchStatus").textContent="常用景点";return;}
  if(window.FieldBridge){FieldBridge.search(q,id);return;}
  fetchWithTimeout("https://geocoding-api.open-meteo.com/v1/search?name="+encodeURIComponent(q)+"&count=10&language=zh&format=json").then(r=>{if(!r.ok)throw Error();return r.json()}).then(data=>window.onSearch(JSON.stringify({id,data}))).catch(()=>window.onSearch(JSON.stringify({id,error:"搜索失败，可手动选点"})));
};
function renderSearchPlaces(places){
  const list=$("placeList"); list.replaceChildren(); places.forEach(p=>list.append(row(p.name,p.address||coordinateText(p),()=>{$("placeDialog").close();selectPlace(p);},"›")));
}
window.onSearch=raw=>{
  let result; try{result=JSON.parse(raw)}catch(_){return}
  if(result.id!==searchId)return;
  const places=(result.data?.results||[]).filter(p=>Number.isFinite(p.latitude)&&Number.isFinite(p.longitude)).map(p=>({name:p.name,lat:Math.max(-85,Math.min(85,p.latitude)),lon:p.longitude,address:[p.admin1,p.country].filter(Boolean).join(" · ")}));
  $("searchStatus").textContent=result.error|| (places.length?"搜索结果":"未找到城市，请尝试其他名称或手动选点");
  renderSearchPlaces(places);
};
updateSave();drawMap();loadWeather();
