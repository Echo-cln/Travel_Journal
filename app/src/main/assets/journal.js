"use strict";
// The Android bridge stores visits in SQLite. The browser preview uses localStorage.
(() => {
  const stickers = ["🌸 花园","🏖️ 海边","⛰️ 山野","🏛️ 博物馆","🌉 夜景","🚄 高铁","🍰 甜品","📷 摄影","🎡 乐园","🌿 放松","✨ 开心"];
  let visits = [], storageReady = true;
  let editing = null, location = null, photos = [], tags = [], loadingPhotos = false;
  try {
    const raw = window.FieldBridge ? FieldBridge.journalLoad() : localStorage.getItem("travel.visits") || "[]";
    if(raw == null) throw Error();
    visits=JSON.parse(raw);
    if(!Array.isArray(visits))throw Error();
  } catch(_) {storageReady=false;toast("旅行记录读取失败，请重启后重试");}
  function commit(next) {
    if(!storageReady){toast("记录读取异常，暂不能修改");return false;}
    try {
      if(window.FieldBridge){if(!FieldBridge.journalSave(JSON.stringify(next)))throw Error();}
      else localStorage.setItem("travel.visits",JSON.stringify(next));
      visits=next;return true;
    } catch(_){toast("保存失败，原记录已保留。请减少照片或检查存储空间");return false;}
  }
  const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
  const button=(label,action)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.onclick=action;return b;};
  function openVisit(record=null){
    editing=record?.id||null;
    location=record?{lat:record.lat,lon:record.lon}:{lat:selected.lat,lon:selected.lon};
    photos=record?[...record.photos]:[];tags=record?[...record.tags]:[];
    $("visitTitle").textContent=record?"编辑足迹":"点亮新地点";
    $("visitName").value=record?.name||selected.name||"";
    $("visitCity").value=record?.city||"";
    $("visitDate").value=record?.date||today();
    $("visitNotes").value=record?.notes||"";
    $("visitPhotos").value="";$("photoStatus").textContent="";
    renderPhotos();renderTags();$("visitDialog").showModal();
  }
  function renderTags(){
    $("stickerChoices").replaceChildren();
    stickers.forEach(tag=>{
      const b=button(tag,()=>{tags=tags.includes(tag)?tags.filter(t=>t!==tag):[...tags,tag];renderTags()});
      b.setAttribute("aria-pressed",String(tags.includes(tag)));$("stickerChoices").append(b);
    });
  }
  function renderPhotos(){
    $("photoPreview").replaceChildren();
    photos.forEach((src,i)=>{
      const cell=document.createElement("div");cell.className="photo-cell";
      const img=document.createElement("img");img.src=src;img.alt="旅行照片 "+(i+1);cell.append(img,button("移除",()=>{photos.splice(i,1);renderPhotos()}));$("photoPreview").append(cell);
    });
  }
  async function compress(file){
    if(!file.type.startsWith("image/")||file.size>25*1024*1024)throw Error();
    const url=URL.createObjectURL(file);
    try {
      const img=new Image();img.src=url;await img.decode();
      const ratio=Math.min(1,960/Math.max(img.width,img.height)),canvas=document.createElement("canvas");
      canvas.width=Math.max(1,Math.round(img.width*ratio));canvas.height=Math.max(1,Math.round(img.height*ratio));
      const context=canvas.getContext("2d");context.fillStyle="#fff";context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(img,0,0,canvas.width,canvas.height);
      let data=canvas.toDataURL("image/jpeg",.72);
      for(let quality=.6;data.length>150000&&quality>=.2;quality-=.1)data=canvas.toDataURL("image/jpeg",quality);
      if(data.length>150000){canvas.width=Math.max(1,Math.round(canvas.width*.65));canvas.height=Math.max(1,Math.round(canvas.height*.65));canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);data=canvas.toDataURL("image/jpeg",.45);}
      if(data.length>150000)throw Error();
      return data;
    } finally {URL.revokeObjectURL(url);}
  }
  $("visitPhotos").onchange=async e=>{
    if(loadingPhotos)return;
    loadingPhotos=true;$("saveVisit").disabled=true;$("closeVisit").disabled=true;
    const files=[...e.target.files]; let failed=0;const skipped=Math.max(0,files.length-(4-photos.length));
    try {for(const file of files.slice(0,4-photos.length)){try{photos.push(await compress(file));}catch(_){failed++;}}}
    finally {loadingPhotos=false;$("saveVisit").disabled=false;$("closeVisit").disabled=false;e.target.value="";renderPhotos();$("photoStatus").textContent=failed||skipped?"部分照片未添加，请选择有效且不超过 4 张的图片":"";}
  };
  $("visitDialog").addEventListener("cancel",e=>{if(loadingPhotos)e.preventDefault()});
  $("takePhoto").onclick=()=>{
    if(photos.length>=4){toast("最多添加 4 张照片");return;}
    if(window.FieldBridge){FieldBridge.takePhoto();}else toast("请在 Android 应用中拍照");
  };
  window.onCameraPhoto=src=>{
    if(!$("visitDialog").open)return;
    if(!src || !src.startsWith("data:image/jpeg;base64,") || src.length>150000){toast("未获得有效照片，请重试或从相册选择");return;}
    if(photos.length<4){photos.push(src);renderPhotos();}
  };
  $("closeVisit").onclick=()=>{if(!loadingPhotos)$("visitDialog").close()};
  $("addVisit").onclick=()=>openVisit();$("newVisit").onclick=()=>openVisit();
  $("visitForm").onsubmit=e=>{
    e.preventDefault();if(loadingPhotos)return;
    const name=$("visitName").value.trim();if(!name){toast("请输入地点名称");return;}
    const date=$("visitDate").value;if(!date){toast("请选择日期");return;}
    const item={id:editing||Date.now()+"-"+Math.random().toString(36).slice(2,10),...location,name,city:$("visitCity").value.trim(),date,notes:$("visitNotes").value.trim(),photos:[...photos],tags:[...tags]};
    if(commit([...visits.filter(v=>v.id!==item.id),item])){
      $("visitDialog").close();renderJournal();drawMap();toast(editing?"足迹已更新":"已点亮这个地方");
    }
  };
  stickers.forEach(tag=>{const op=document.createElement("option");op.value=tag;op.textContent=tag;$("visitFilter").append(op)});
  $("visitFilter").onchange=()=>renderJournal();
  window.renderJournal=function(){
    const stats=$("visitStats");stats.replaceChildren();
    const cities=new Set(visits.map(v=>v.city).filter(Boolean)).size;
    const places=new Set(visits.map(v=>v.lat.toFixed(4)+","+v.lon.toFixed(4))).size;
    for(const [value,label] of [[cities,"城市"],[places,"点亮地点"],[visits.reduce((sum,v)=>sum+v.photos.length,0),"照片"]]){
      const div=document.createElement("div"),b=document.createElement("b"),small=document.createElement("small");b.textContent=value;small.textContent=label;div.append(b,small);stats.append(div);
    }
    const list=$("visitList");list.replaceChildren();
    const filtered=visits.filter(v=>!$("visitFilter").value||v.tags.includes($("visitFilter").value)).sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id));
    if(!filtered.length)list.append(row("暂无足迹","在地图选点后点击「＋足迹」，记录第一次旅行。"));
    filtered.forEach(v=>{
      const card=document.createElement("article");card.className="visit-card";
      const h=document.createElement("h2");h.textContent=v.name;const sub=document.createElement("p");sub.textContent=[v.date,v.city,coordinateText(v)].filter(Boolean).join(" · ");card.append(h,sub);
      if(v.photos.length){const gallery=document.createElement("div");gallery.className="photos";v.photos.forEach(src=>{const img=document.createElement("img");img.src=src;img.alt=v.name+" 的照片";gallery.append(img)});card.append(gallery)}
      if(v.notes){const p=document.createElement("p");p.textContent=v.notes;card.append(p)}
      if(v.tags.length){const p=document.createElement("div");p.className="tag-line";p.textContent=v.tags.join("  ");card.append(p)}
      const actions=document.createElement("div");actions.className="actions";
      actions.append(button("地图与天气",()=>{showPage("mapPage");selectPlace(v)}),button("编辑",()=>openVisit(v)),button("删除",()=>{if(confirm("确定删除本次到访及其照片？")&&commit(visits.filter(item=>item.id!==v.id))){renderJournal();drawMap();toast("足迹已删除")}}));card.append(actions);list.append(card);
    });
  };
  window.drawVisitPins=function(){
    const layer=$("visitPins");layer.replaceChildren();
    const w=$("map").clientWidth,h=$("map").clientHeight;if(!w||!h)return;
    const c=project(center.lat,center.lon,zoom),world=256*2**zoom;
    const groups=new Map();
    visits.forEach(v=>{
      const p=project(v.lat,v.lon,zoom);
      const dx=((p.x-c.x+world/2)%world+world)%world-world/2,x=w/2+dx,y=h/2+p.y-c.y;
      if(x<0||x>w||y<0||y>h)return;
      const key=Math.round(x/35)+","+Math.round(y/35), group=groups.get(key);
      if(group)group.count++;else groups.set(key,{x,y,v,count:1});
    });
    groups.forEach(({x,y,v,count})=>{
      const pin=button(count>1?"♡ "+count:v.tags[0]?.split(" ")[0]||"♡",()=>{selectPlace(v);showPage("journalPage")});
      pin.className="footpin";pin.style.left=x+"px";pin.style.top=y+"px";pin.setAttribute("aria-label",v.name+"，"+count+" 条附近足迹");layer.append(pin);
    });
  };
  renderJournal();drawMap();
})();
