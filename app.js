/* Vastu Draw: the ten steps on the user's own drawing. It draws and measures only; the astrologer analyses.
   Project VDRW. Version 1.2.0. Change CHG-VDRW-20261217-001, 17 Dec 2026: the Astro layer (layer 2) switch on step 5, its tap line,
   and its caption in the report. Layer 1 is unchanged; the ring is drawn only when D.astro is on (see astro.js).
   Project VDRW. Version 1.1.0. Change CHG-VDRW-20261214-001, 14 Dec 2026.
   Purpose of this change (Phase 1, design DEC-PORT-021): "Edit plan" on every step (see edit.js), no accidental walls with a
   finger, doors/windows/walls protected when Before is protected, the "centre moved" notice, and the About this plan form
   (see about.js). Lines added for this change are marked VDRW 1.1.0. */
/* VDRW CHG-VDRW-20261231-002 (31 Dec 2026): while a floor is being traced step by step (D.flow, see flow.js) the finger, Back, Next and the panel
   are handed to flow.js; a gate is a window marked gate (letter G). Calculations are unchanged. */
/* VDRW 1.4.0 (CHG-VDRW-20261226-001, 26 Dec 2026): new words, icons and the sample button on the screen; no change to drawing or calculation. */
const E=Engine,KEY="vastudraw.app",$=s=>document.querySelector(s),svg=$("#board");
const STEPS=["Upload","Walls","Rooms","Items","Centre","North","Entrances","Areas","Photos","Report"];
const ROOMS=["Living room","Bedroom","Kitchen","Bathroom","Toilet","Puja room","Dining room","Store room","Study","Drawing room","Terrace","Balcony","Courtyard","Stairs","Lift","Shaft","Garage","Open area","Entrance","Passage","Verandah","Utility","Office","Work area"];
const COUNTABLE=["Balcony","Verandah","Terrace","Courtyard","Stairs","Shaft","Lift","Garage","Open area"];
const TINT={"Drawing room":"#fdf3dc",Terrace:"#e2f2da","Living room":"#fdf3dc",Bedroom:"#ece6f8",Kitchen:"#ffe4d1",Bathroom:"#dcedfa",Toilet:"#dcedfa","Puja room":"#fff6b8","Dining room":"#fbe1ea","Store room":"#eaded0",Study:"#e6efe0",Balcony:"#e2f2da",Courtyard:"#e2f2da",Stairs:"#e4e4e4",Lift:"#c9ccd1",Shaft:"#d8d8d8",Garage:"#dbe3ea","Open area":"#eef7e6",Entrance:"#fbeecf",Passage:"#eeeeee",Verandah:"#e2f2da",Utility:"#dcedfa",Office:"#e6efe0","Work area":"#e9e4da"};
/* name: [length ft, width ft, colour] */
const ITEMS={
 Kitchen:{"Cooking gas":[2.5,1.5,"#555555"],"Gas cylinder":[1,1,"#b3362c"],"Kitchen sink":[2,1.5,"#6fb7c9"],Refrigerator:[2.5,2.5,"#9fb4c4"],Microwave:[1.8,1.2,"#666666"],"Water purifier":[1,.6,"#4a90c2"],Chimney:[2.5,1,"#777777"],"Mixer grinder":[1,1,"#888888"],Dustbin:[1,1,"#5f6b5f"],"Counter slab":[6,2,"#b8b2a8"]},
 Utility:{"Washing machine":[2,2,"#b8c4cc"],AC:[3,.8,"#cfe3ea"],Cooler:[2,1.5,"#8fb8a8"],Fan:[2,2,"#c9c2b4"],Geyser:[1.5,1,"#dddddd"],Inverter:[2,1,"#444444"],Machine:[4,3,"#7a7f87"],"Broom stand":[1,1,"#a8854f"]},
 Structure:{Pillar:[1.5,1.5,"#333333"],Beam:[8,.8,"#555555"],"Duct":[2,2,"#999999"]},
 Storage:{Almirah:[3,2,"#7d8791"],Wardrobe:[5,2,"#8a6d52"],Cupboard:[3,1.5,"#8a6d52"],Shelf:[3,1,"#a8854f"],"Cash locker":[1.5,1.5,"#4a4a4a"],"Shoe rack":[3,1.2,"#8a6d52"],Bookshelf:[3,1,"#8a6d52"]},
 Living:{Sofa:[6,3,"#8a6d52"],Chair:[1.8,1.8,"#a8854f"],Table:[3,2,"#a8854f"],"Dining table":[5,3,"#a8854f"],TV:[4,.6,"#333333"],"Plant pot":[1.2,1.2,"#4f8a4c"],Aquarium:[3,1.2,"#3f9fb5"],Mirror:[2,.4,"#9ad0e0"],Clock:[1,.4,"#333333"],Painting:[3,.4,"#b5651d"]},
 "Bed & study":{Bed:[6.5,5,"#b9826a"],"Dressing table":[3,1.5,"#a8854f"],"Study table":[3.5,2,"#a8854f"],"Temple (pooja)":[2.5,1.5,"#d4a24c"]},
 Bath:{WC:[2,2.5,"#c9c9c9"],Washbasin:[2,1.5,"#6fb7c9"],Shower:[3,3,"#bbccdd"],Bathtub:[5.5,2.5,"#cfe3ea"]},
 "Water & tanks":{"Water tap":[1,1,"#9aa7b0"],"Underground tank":[5,5,"#2f6f9f"],Borewell:[1.5,1.5,"#1f5f8b"],"Septic tank":[6,4,"#6b5a45"],"Overhead tank":[4,4,"#5a93c4"],"Water tank":[3,3,"#3f7fb5"]},
 Outside:{"Main gate":[8,1,"#444444"],Road:[20,6,"#8b8b8b"],"Water body":[8,6,"#5fa8d3"],"Big tree":[5,5,"#3d7a3a"],"Electric pole":[1.2,1.2,"#555555"],"Taller building":[12,10,"#9a8f86"],"Temple nearby":[6,6,"#d4a24c"],"Compound wall":[10,.6,"#777777"]}};
const SPEC=Object.assign({},...Object.values(ITEMS));
/* an item's shape inside a small 44 by 34 button picture */
const thumb=([l,w])=>{const k=Math.min(44/l,34/w);return[l*k,Math.max(8,w*k)]};
const FACE={"Cooking gas":"Cook faces",Bed:"Head points to","Study table":"Person faces","Cash locker":"Door opens to","Temple (pooja)":"Worshipper faces",WC:"Person faces",Chair:"Person faces",Sofa:"Person faces"};
const fresh=()=>({v:2,plan:E.empty(),openings:[],items:[],nextNo:{d:1,w:1,o:1},perFt:20,measured:false,photo:null,leaveOut:{Balcony:true,Terrace:true,"Open area":true,Garage:true,Verandah:true},confirmed:false,mapped:false,north:0,fid:"f1",floors:[],scope:"floor",picks:[],anchor:null,marks:{},stage:"before",other:{},buildingBy:"all",roomPages:false,
 info:{client:"",house:"",type:"House",floor:"Ground",expert:"",notes:"",ceiling:10,readings:["","",""],readingsOut:["","",""],declination:""}});
let D=fresh(),stepNo=0,tool="wall",group="Kitchen",placing=null,sel=null,start=null,hover=null,drag=null,ask=null,view={x:-60,y:-60,w:760},past=[],future=[],photos=[],showPhoto=true,
 /* VDRW 1.1.0: editing = the "Edit plan" switch is on; etool = what a tap does while it is on; centreNotice = show "Centre moved, re-confirm?" */
 editing=false,etool="move",centreNotice=false;
/* VDRW 1.2.0: the sign last tapped on the Astro ring (index into Astro.SIGNS, or null). Only shown; never saved. */
let astroPick=null;
/* VDRW 1.3.0 (CHG-VDRW-20261224-001): "Show photo" under the two chakras. Off unless ticked; only shown, never saved. */
let chakraPhoto=false;

const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const imgSrc=u=>typeof u==="string"&&u.startsWith("data:image/")?esc(u):"";
function toast(m){const t=$("#toast");t.textContent=m;t.hidden=false;clearTimeout(t._h);t._h=setTimeout(()=>t.hidden=true,2500)}
/* VDRW 1.1.0: save() is never refused for a conflict. If ANOTHER window changes the saved drawing, this window does not adopt that change and does not
   write over it: it goes READ-ONLY (see goReadOnly) and stops writing until the page is reloaded. */
let readOnly=false,pendingForeign=false;
const RO_MSG="This drawing was changed in another window. Reload to continue.";
const roBlock=()=>{if(readOnly){toast(RO_MSG);return true}return false};
/* Who wrote the saved drawing: every page load has its own nonce, kept in memory only (so a duplicated browser tab, which copies sessionStorage, still gets a different one).
   A change made by THIS page is never "another window". One exception: right after a RELOAD of this tab, the page before the reload may still write (on its way out); the
   new page remembers the old page's nonce from sessionStorage and, only for a reload and only for 3 seconds, does not count that as another window. */
const NONCE=Math.random().toString(36).slice(2)+Date.now().toString(36);
const BOOT_AT=Date.now();
let prevNonce=null;try{prevNonce=sessionStorage.getItem("vastudraw.page");sessionStorage.setItem("vastudraw.page",NONCE)}catch{}
let navType="";try{navType=(performance.getEntriesByType("navigation")[0]||{}).type||""}catch{}
function isOwnWrite(){let by=null;try{by=localStorage.getItem(KEY+".by")}catch{return false}
 return by===NONCE||(navType==="reload"&&by!==null&&by===prevNonce&&Date.now()-BOOT_AT<3000)}
/* A saved drawing that cannot be used is kept as it is: nothing is written over it until the user really changes something, and then a copy of it is kept first. */
let damagedBlob=null,pristineText=null,knownBy=null,bootRaw=null;
try{knownBy=localStorage.getItem(KEY+".by")}catch{}
/* has ANOTHER window written the saved drawing since this page last wrote or loaded it? (the mark on disk differs from what we know, and it is not ours) */
function foreignOnDisk(){let by=null;try{by=localStorage.getItem(KEY+".by")}catch{return false}return by!==null&&by!==knownBy&&!isOwnWrite()}
/* a damaged saved drawing that was kept is stored under KEY.damaged-backup, KEY.damaged-backup.2, ... (an earlier copy is never overwritten) */
const backupKeys=()=>{const k=[];try{for(let i=0;i<localStorage.length;i++){const n=localStorage.key(i);if(n&&n.startsWith(KEY+".damaged-backup"))k.push(n)}}catch{}return k};
function showBackupWarn(){const w=document.querySelector("#backupWarn");if(w)w.hidden=readOnly||pendingForeign||!(damagedBlob!==null||backupKeys().length)}
/* Deletes the kept copies of an unreadable saved drawing. It never touches a drawing another window saved: the live saved drawing (KEY) is removed ONLY when it is still exactly
   the unreadable text this page found at start-up. Refused while this window is read-only or a foreign change is pending. */
function deleteBackups(){if(readOnly||pendingForeign){toast(RO_MSG);return false}
 /* round 29: a copy counts as deleted only when it is really gone; if any is still there, the user is told */
 let left=0;for(const k of backupKeys()){try{localStorage.removeItem(k)}catch{}try{if(localStorage.getItem(k)!==null)left++}catch{left++}}
 if(damagedBlob!==null){let keyLeft=true;try{if(localStorage.getItem(KEY)===damagedBlob)localStorage.removeItem(KEY);keyLeft=localStorage.getItem(KEY)===damagedBlob}catch{keyLeft=true}if(keyLeft)left++;else damagedBlob=null}   /* 1.1.1: the copy this page keeps is forgotten only when it is really gone */
 showBackupWarn();if(left){toast("Some kept copies could not be deleted from this device. Free some space or try again.");return false}return true}
function downloadBackups(){const parts=backupKeys().map(k=>localStorage.getItem(k));if(damagedBlob!==null)parts.push(damagedBlob);
 const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([parts.join("\n\n")],{type:"text/plain"}));a.download="vastu-draw-unreadable-saved-drawing.txt";a.click()}
function save(){if(readOnly||pendingForeign)return false;
 /* 1.4.0: once the user has drawn a wall or added a floor it is their own drawing, not the sample */
 if(D.sample&&!sampleOnly())delete D.sample;
 if(foreignOnDisk()){if(photoBusy)pendingForeign=true;else goReadOnly();return false}/* another window wrote since this page last did: never write over it */
 /* VDRW 1.1.0 round 24: if the saved drawing already holds exactly this text, there is nothing to save. Writing anyway would put this window's mark on disk
    and make another open window think it had changed (a hidden or closed window's last save did exactly that). */
 let onDisk=null;try{onDisk=localStorage.getItem(KEY)}catch{}
 if(damagedBlob===null&&onDisk!==null&&onDisk===JSON.stringify(D))return true;
 try{
  if(damagedBlob!==null){if(JSON.stringify(D)===pristineText)return true;/* nothing really changed: leave the saved copy alone */
   const free=KEY+".damaged-backup"+(localStorage.getItem(KEY+".damaged-backup")===null?"":"."+Date.now());
   try{localStorage.setItem(free,damagedBlob)}catch{toast("A copy of the damaged saved drawing could not be kept, so nothing was saved. Free some space in the browser or download your drawing.");return false}
   damagedBlob=null;showBackupWarn()}
  /* the mark is written BEFORE the drawing (another window's event for the drawing can arrive before a later write is seen), and put back if the drawing write fails, so a failed save leaves no false mark */
  const priorBy=localStorage.getItem(KEY+".by");localStorage.setItem(KEY+".by",NONCE);
  try{localStorage.setItem(KEY,JSON.stringify(D))}catch(e){try{if(priorBy===null)localStorage.removeItem(KEY+".by");else localStorage.setItem(KEY+".by",priorBy)}catch{}throw e}
  knownBy=NONCE;keepWork();return true}
 catch{toast("This browser could not save. Please download your drawing.");return false}}
/* VDRW 1.5.0 (CHG-VDRW-20261228-001): once there is real work, ask the browser not to clear it. A request only; asked once per page load. */
let keepAsked=false;
function keepWork(){if(keepAsked||!(D.plan.walls.length||D.photo||D.floors.length))return;keepAsked=true;
 try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{})}catch{}}
const snapshot=()=>JSON.stringify(D);
/* VDRW 1.1.0 (design 5.4, decision DEC-PORT-021 answer 5): any change to the walls or corners still clears "centre confirmed",
   as before. Only a rename (names changed, walls and corners the same) clears it only when the centre of gravity really moves
   (more than about 0.6 inch). When a confirmed centre is cleared, the notice "Centre moved, re-confirm?" is shown,
   with the distance when it can be worked out. */
/* VDRW 1.1.0: nearest corner within reach. The reach is the touch reach on the screen but never more than 3 ft of plan, so a
   pan made when zoomed far out does not grab a corner. Corners are joined only within the same reach, and a join that would
   remove any wall (a neighbour, or a copy of a wall) is not done: the corners stay apart and a message says so. */
const reachPlan=m=>Math.min(tol()*m,3*D.perFt);
const nearestNode=(p,reach)=>P().nodes.filter(m=>E.dist(m,p)<=reach).sort((a,b)=>E.dist(a,p)-E.dist(b,p))[0];
function safeMerge(id,apart=[]){const t=reachPlan(1),c=JSON.parse(JSON.stringify(P()));E.mergeNode(c,id,t,apart);
 if(c.walls.length<P().walls.length){toast("These corners are too close to join, so they were left apart. Zoom in to join them, or Undo.");return}
 E.mergeNode(P(),id,t,apart)}
const shape=p=>JSON.stringify([p.nodes,p.walls]);
function planChanged(old){
 if(JSON.stringify(old.plan)===JSON.stringify(D.plan))return;
 centreNotice=false;/* an older note never survives a new edit */
 const was=!!old.confirmed,geometry=shape(old.plan)!==shape(D.plan);
 let a=null,b=null,moved=true;
 if(was||!geometry){a=old.centreAt||E.gravity(E.rooms(old.plan),f=>!!(old.leaveOut||{})[f.name]);b=D.centreAt||E.gravity(E.rooms(P()),f=>!!D.leaveOut[f.name]);moved=geometry||E.centreMoved(a,b,D.perFt*.05)}
 if(geometry&&typeof Flow!=="undefined")Flow.wallsChanged();/* VDRW CHG-VDRW-20261231-002: walls changed outside the step by step tracing end it */
 /* a centre placed by hand stays where it was put; with no walls left there is nothing for it to belong to */
 if(!P().walls.length){delete D.centreAt;delete D.wallsSuggested}
 if(moved){D.confirmed=false;if(was&&E.centreMoved(a,b,D.perFt*.05))centreNotice={plan:JSON.stringify(D.plan),d:a&&b?E.dist(a,b):null}}}/* the note only when the centre really moved */
/* round 28: whether the last change was saved. A toast that says something about a change is shown only when it was (see edit.js) */
let lastChangeOk=true;
function commit(before){const s=takeState(before);/* round 26: a failed save puts the drawing, its Undo list and photo sets back as they were before this edit */
 if(before!==snapshot()){planChanged(JSON.parse(before));if(typeof dropStaleNorth==="function")dropStaleNorth();past.push(before);if(past.length>40)past.shift();future=[]}
 if(save()){lastChangeOk=true;return true}
 lastChangeOk=false;putBackDrawing(s);toast(refusedMessage("This change"));return false}
/* VDRW 1.1.0 round 26: ONE rule for every change to the drawing and its photos (transact).
   Before a change, a copy is kept of the drawing, the Undo and Redo lists, the photo sets kept for Undo and the photos in memory.
   The change runs, then the drawing is saved. If the change fails, or the save is refused (full device, another window, read-only),
   EVERYTHING goes back exactly as it was, the stored photos included, and one plain message says so. */
/* round 27: a photo is the same photo only if its id AND its picture are the same (a picture changed under the same id is a different photo) */
function photoKey(p){const src=String(p.src||"");let h=2166136261;for(let i=0;i<src.length;i++){h^=src.charCodeAt(i);h=Math.imul(h,16777619)}return p.id+"#"+src.length+":"+(h>>>0).toString(16)}
function takeState(text){return {text:text??snapshot(),past:past.slice(),future:future.slice(),photoAt:new Map(photoAt),photos:photos.slice()}}
function putBackDrawing(s){D=JSON.parse(s.text);past=s.past.slice();future=s.future.slice();photoAt=new Map(s.photoAt);forgetDrag();start=ask=sel=placing=null;centreNotice=false}
/* returns "" when the photos are as they were, "left" when another window changed them (they are left alone), and "lost" when they could not be put back */
async function putBackPhotos(s){const now=photos.map(photoKey).sort().join();if(now===s.photos.map(photoKey).sort().join())return "";
 let ok=null;try{ok=await photoStore.rawReplace(s.photos.slice(),now)}catch{ok=null}
 if(ok===true)return "";
 if(ok===false)return "left";
 markOutOfStep();/* the photos could not be put back: photo changes are switched off and the user is told */return "lost"}
function refusedMessage(label){return readOnly?RO_MSG:label+" could not be saved, so nothing was changed."}
/* the same rule for a change that has no photo step: it runs and is saved at once, so the caller sees the result straight away */
function transactNow(label,change){
 const s=takeState();let failed=null;
 try{change()}catch(e){failed=e.userMessage||label+" could not be made. Nothing was changed."}
 if(!failed&&save())return true;
 putBackDrawing(s);toast(failed||refusedMessage(label));draw();return false}
async function transact(label,change){
 const s=takeState();let failed=null;
 try{await change()}catch(e){failed=e.userMessage||label+" could not be made. Nothing was changed."}
 if(!failed&&save())return true;
 putBackDrawing(s);const photosNow=await putBackPhotos(s);
 toast(photosNow==="left"?"The change could not be saved, and the photos were changed in another window meanwhile, so they were left as they are.":photosNow==="lost"?label+" could not be saved. The drawing was put back, but the photos could not be: "+OUT_OF_STEP:failed||refusedMessage(label));draw();return false}
const change=f=>{if(roBlock())return false;if(photoBusy){toast("One moment: the photos are being changed.");return false}const b=snapshot();try{f()}catch{D=JSON.parse(b);lastChangeOk=false;toast("That change could not be made. Nothing was changed.");draw();return false}const ok=commit(b);draw();return ok};
/* VDRW 1.1.0: after "open a drawing", Undo (and Redo) bring back the photos that went with each drawing. photoAt holds, in memory,
   the photo set that belongs to a saved state (keyed by that state's text); it is cleared each time a drawing is opened. */
let photoAt=new Map(),travelling=false,photoBusy=false,busyTok=0,busyNote=0,epoch=0;
/* ONE operation lock for everything that can change the drawing or the stored photos (adding a photo, removing a floor, opening a file, New, Undo/Redo).
   It is taken BEFORE the first wait. While it is held, floor and stage switching, Undo/Redo, drags and edits are refused with "One moment", and the
   text boxes of the side panel and the About sheet are switched off (so nothing typed can end up in a drawing that is replaced a moment later).
   Each operation gets a token, so an old operation can never release a newer one's lock; taking it twice is a mistake and throws.
   There is no timer that gives up: after 20 seconds (window.__busyMs is a TEST hook that shortens this) a notice with a "Reload" button appears and the
   lock stays; the out-of-step warning is set only by a real error. */
/* round 25: the short wait used by the browser tests (window.__busyMs) is honoured on localhost only, the test server; the live site always waits 20 seconds */
const busyMs=()=>(location.hostname==="localhost"&&window.__busyMs)||20000;
function busyOn(){if(photoBusy)throw new Error("the photo lock is already held");photoBusy=true;const tok=++busyTok;lockFields(true);clearTimeout(busyNote);
 busyNote=setTimeout(()=>{if(photoBusy&&busyTok===tok){const w=document.querySelector("#busyWarn");if(w)w.hidden=false}},busyMs());return tok}
function busyOff(tok){if(tok!==undefined&&tok!==busyTok)return;photoBusy=false;clearTimeout(busyNote);const w=document.querySelector("#busyWarn");if(w)w.hidden=true;if(!readOnly)lockFields(false);if(pendingForeign)goReadOnly()}
/* another window changed the drawing: this window keeps what it shows, makes no change and writes nothing, and says so with a Reload button. A move in progress is undone (it was never saved). Downloading stays possible. */
function goReadOnly(){readOnly=true;pendingForeign=false;damagedBlob=null;showBackupWarn();if(drag&&!dragStale())D=JSON.parse(drag.before);drag=press=hover=null;pinch=null;fingers.clear();const w=document.querySelector("#foreignWarn");if(w)w.hidden=false;lockFields(true);draw()}
const BUSY_MSG="One moment: the photos are being changed.";
function lockFields(on){document.querySelectorAll("#side input,#side select,#side textarea,#aboutBox input,#aboutBox select").forEach(x=>{if(on){if(!x.disabled){x.disabled=true;x.dataset.lockedByBusy="1"}}else if(x.dataset.lockedByBusy){x.disabled=false;delete x.dataset.lockedByBusy}})}
/* a drag or tap that began on an earlier drawing must never touch the one that is open now: every replacement of the drawing counts up epoch */
const dragStale=()=>!!(drag&&(drag.epoch!==epoch||drag.D!==D));
const dragging=()=>!!(drag&&press&&!dragStale());
function forgetDrag(){drag=press=hover=null;pinch=null;fingers.clear();epoch++}
function travel(from,to){if(!from.length||travelling)return;if(roBlock())return;if(photoBusy){toast(BUSY_MSG);return}if(dragging()){toast("Finish the move you are making first.");return}
 const target=from[from.length-1];
 if(photoAt.has(target))return travelWithPhotos(from,to,target);
 const s=takeState();/* round 26: a failed save puts everything back, as transact does */
 const cur=snapshot();to.push(cur);from.pop();D=JSON.parse(target);forgetDrag();start=ask=sel=placing=null;centreNotice=false;
 if(!save()){putBackDrawing(s);toast(refusedMessage("This undo or redo"))}draw()}
/* Undo or Redo across an "open a drawing": the photos are swapped in ONE database step, and the drawing changes only after that step finished.
   So if it fails, nothing has changed anywhere and there is nothing to put back. Edits are paused for the moment it takes. */
async function travelWithPhotos(from,to,target){
 travelling=true;const tok=busyOn();const cur=snapshot(),set=photoAt.get(target);
 try{
  /* the photos and the drawing change together: if the save fails, both go back (transact) */
  const ok=await transact("This undo or redo",async()=>{
   let mine;try{mine=await photoStore.refresh()}catch(e){throw storageError(e)}/* the set really stored now */
   try{await photoStore.apply(replaceOps(set))}catch(e){throw e.userMessage?e:storageError(e)}
   if(from[from.length-1]!==target)throw Object.assign(new Error("moved"),{userMessage:"Nothing was undone: the drawing changed meanwhile."});
   from.pop();to.push(cur);photoAt.set(cur,mine);D=JSON.parse(target);forgetDrag();start=ask=sel=placing=null;centreNotice=false;
  });
  if(ok){try{draw()}catch{}}
 }catch(e){draw();toast(e.userMessage||"Undo did not work. Nothing was changed.")}
 finally{travelling=false;busyOff(tok)}}

/* photos are large, so they live in the browser's database */
const db=new Promise((ok,no)=>{const r=indexedDB.open("vastudraw",1);r.onupgradeneeded=()=>r.result.createObjectStore("photos",{keyPath:"id"});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const store=async(mode,f)=>{const d=await db;return new Promise((ok,no)=>{const t=d.transaction("photos",mode),r=f(t.objectStore("photos"));t.oncomplete=()=>ok(r.result);t.onerror=()=>no(t.error)})};
/* VDRW 1.1.0: EVERY change to the stored photos goes through photoStore.apply(ops). ops are {op:"put",row}, {op:"delete",id} or {op:"clear"}.
   It (a) refuses when photo writes are blocked or when the photos could not be read (it re-reads first and refuses if that fails again),
   (b) runs all ops in ONE database transaction (so it is committed completely or not at all), (c) changes the list in memory only after the
   transaction finished, and (d) throws an error with a plain message in .userMessage. Nothing else may write to the "photos" store.
   photosTrusted: memory matches the database (false after a failed read). photosBlocked: photos may be out of step with the drawing;
   it is remembered on the device (localStorage) until a whole drawing is opened or a new one is started. */
let photosTrusted=false/* until the first read of the stored photos has finished */,photosBlocked=false,photoReads=0/* how many reads have finished (a signal for tests) */;
/* the "out of step" marker is kept in THREE places (localStorage, sessionStorage, and a small separate database), because the very thing that
   caused it (a full device) may stop one of them from being written. It is also kept in memory for the whole session. */
const WARN_KEY="vastudraw.photowarn";
const markerRead=()=>{for(const st of [()=>localStorage,()=>sessionStorage])try{if(st().getItem(WARN_KEY))return true}catch{}return false};
const metaDb=()=>new Promise((ok,no)=>{const r=indexedDB.open("vastudraw-meta",1);r.onupgradeneeded=()=>r.result.createObjectStore("meta");r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
let metaQueue=Promise.resolve();/* marker writes happen one after the other, in the order asked, and each closes its connection */
const metaSet=on=>metaQueue=metaQueue.then(async()=>{for(let attempt=0;attempt<2;attempt++){let d;try{d=await metaDb();await new Promise((ok,no)=>{const t=d.transaction("meta","readwrite");on?t.objectStore("meta").put(1,WARN_KEY):t.objectStore("meta").delete(WARN_KEY);t.oncomplete=ok;t.onerror=()=>no(t.error);t.onabort=()=>no(t.error)});return}catch{}finally{try{d&&d.close()}catch{}}}
 if(!on)toast("The out-of-step warning could not be cleared on this device. It may show again after a reload.")});
const metaGet=()=>metaQueue=metaQueue.then(async()=>{let d;try{d=await metaDb();return await new Promise((ok,no)=>{const r=d.transaction("meta","readonly").objectStore("meta").get(WARN_KEY);r.onsuccess=()=>ok(!!r.result);r.onerror=()=>no(r.error)})}catch{return false}finally{try{d&&d.close()}catch{}}});
photosBlocked=markerRead();
const OUT_OF_STEP="Your photos may be out of step with the drawing. Photo changes are switched off. Use \"Open my drawing file\" at the top of the page, with a drawing file you downloaded, to put things right. If it says that Before is protected, choose Suggested or press Allow changes first.";
const DOWNLOAD_REFUSED="The download was refused because your photos may be out of step with the drawing. Use \"Open my drawing file\" at the top of the page first (if Before is protected, choose Suggested or press Allow changes before opening a file).";
const guardErr=m=>Object.assign(new Error("photo guard"),{userMessage:m});
function showPhotoWarn(){const w=document.querySelector("#photoWarn");if(w)w.hidden=!photosBlocked}
function markOutOfStep(){photosBlocked=true;photosTrusted=false;for(const st of [()=>localStorage,()=>sessionStorage])try{st().setItem(WARN_KEY,"1")}catch{}metaSet(true);toast(OUT_OF_STEP);showPhotoWarn()}
function clearOutOfStep(){photosBlocked=false;for(const st of [()=>localStorage,()=>sessionStorage])try{st().removeItem(WARN_KEY)}catch{}metaSet(false);showPhotoWarn()}
const photoStore={
 queue:Promise.resolve(),
 /* puts a photo list back in ONE step, with no guards: only used to undo a photo change when the drawing could not be saved because another window saved first */
 async rawReplace(list,expectIds){const d=await db;let kept=true;await new Promise((ok,no)=>{const t=d.transaction("photos","readwrite");t.oncomplete=ok;t.onerror=()=>no(t.error);t.onabort=()=>no(t.error||new Error("aborted"));try{const s=t.objectStore("photos"),r=s.getAll();r.onsuccess=()=>{if(expectIds!==undefined&&r.result.map(photoKey).sort().join()!==expectIds){kept=false;return}/* the photos are not the ones this window committed: leave them alone */s.clear();list.forEach(p=>s.put(p))}}catch(e){try{t.abort()}catch{}no(e)}});if(kept){photos=list.slice();try{localStorage.setItem("vastudraw.photosRev",NONCE+":"+Date.now())}catch{}}return kept},
 /* refreshNow reads at once (used inside the queue); refresh() waits its turn behind photo writes that were asked for earlier */
 async refreshNow(){try{const list=await store("readonly",s=>s.getAll());photos=list;photosTrusted=true;return list}catch(e){photosTrusted=false;throw e}finally{photoReads++}},
 refresh(){const p=photoStore.queue.then(()=>photoStore.refreshNow(),()=>photoStore.refreshNow());photoStore.queue=p.catch(()=>{});return p},
 /* recover: allowed to run while blocked (opening a whole drawing or starting a new one puts things right) */
 apply(opsOrFn,{recover=false}={}){
  const run=async()=>{
   if(readOnly)throw guardErr(RO_MSG);
   if(photosBlocked&&!recover)throw guardErr(OUT_OF_STEP);
   try{await photoStore.refreshNow()}catch{throw guardErr("The stored photos could not be read, so they are not changed. Reload the page.")}/* always the list as it is NOW (another window may have changed it) */
   const ops=typeof opsOrFn==="function"?opsOrFn():opsOrFn;/* worked out here, after the re-read and inside the queue, from the list as it is now */
   const d=await db,before=photos.slice(),next=photos.slice();
   if(pendingForeign||foreignOnDisk()){/* another window changed the drawing: do not touch the photos (they belong to ITS drawing) */
    if(!pendingForeign&&!photoBusy)goReadOnly();else pendingForeign=true;throw guardErr("This drawing was changed in another window, so the photos were not changed. Reload to continue.")}
   for(const o of ops){
    if(o.op==="clear")next.length=0;
    else if(o.op==="put"){const i=next.findIndex(p=>p.id===o.row.id);if(i<0)next.push(o.row);else next[i]=o.row}
    else if(o.op==="delete"){const i=next.findIndex(p=>p.id===o.id);if(i>=0)next.splice(i,1)}
    else throw new Error("bad photo operation")}
   await new Promise((ok,no)=>{const t=d.transaction("photos","readwrite");
    t.oncomplete=()=>ok();t.onerror=()=>no(t.error);t.onabort=()=>no(t.error||new Error("aborted"));
    try{const s=t.objectStore("photos");for(const o of ops){if(o.op==="clear")s.clear();else if(o.op==="put")s.put(o.row);else s.delete(o.id)}}catch(e){try{t.abort()}catch{}no(e)}});
   photos=next;try{localStorage.setItem("vastudraw.photosRev",NONCE+":"+Date.now())}catch{}/* tell the other windows (IndexedDB sends no event of its own) */
   return before};/* memory changes only now, after the transaction completed */
  const p=photoStore.queue.then(run,run);photoStore.queue=p.catch(()=>{});return p}};
let loadPhotos=async()=>{try{await photoStore.refresh()}catch{toast("The stored photos could not be read. They are not changed; reload the page.")}};
/* the drawing could not be saved after the photos changed. If that is because another window saved first, the photos are put back as they were (they belong to that window's drawing);
   otherwise the "out of step" warning is raised. */
const replaceOps=list=>[{op:"clear"},...list.map(row=>({op:"put",row}))];
/* a failure to use the browser's database is said as it is: it is not a bad file */
function storageError(e){const q=e&&(e.name==="QuotaExceededError"||/quota/i.test(e.message||""));
 const x=new Error("storage");x.userMessage=q?"This device has no room left to store the photos. Free some space and try again. Nothing was changed.":"The browser could not use its photo storage. Nothing was changed.";return x}
function shrink(file,max){return new Promise((ok,no)=>{const img=new Image(),url=URL.createObjectURL(file);img.onload=()=>{const k=Math.min(1,max/Math.max(img.width,img.height)),c=document.createElement("canvas");c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext("2d").drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(url);ok({src:c.toDataURL("image/jpeg",.7),w:c.width,h:c.height})};img.onerror=no;img.src=url})}

/* ---- facts about the drawing ---- */
const P=()=>D.plan,skip=f=>!!D.leaveOut[f.name];
/* VDRW 1.3.0: the centre is worked out automatically. If the user dragged it (D.centreAt), that point is used; the counted area does not change. */
const centre=r=>{const g=E.gravity(r,skip);return g&&D.centreAt?{x:D.centreAt.x,y:D.centreAt.y,area:g.area}:g};
function dragCentre(p){D.centreAt={x:p.x,y:p.y};D.confirmed=false}
/* rooms are numbered from the top of the drawing, left to right */
/* VDRW 1.3.0: walls found by the software are only suggestions, so they make no room, area, zone or report until the user confirms them */
const rooms=()=>{if(D.wallsSuggested)return[];const row=f=>Math.round(f.centre.y/(5*D.perFt));return E.rooms(P()).sort((a,b)=>row(a)-row(b)||a.centre.x-b.centre.x)};
/* something standing on the centre has no direction */
const dirAt=(c,q)=>E.dist(c,q)<D.perFt?"Centre":E.zone(E.bearing(c,q,D.north));
const ft=u=>{let i=Math.round(u/D.perFt*12);const f=Math.floor(i/12);i%=12;return`${f}'${i?i+'"':""}`};
const sqft=(a,pf=D.perFt)=>Math.round(a/pf/pf);
/* directions are named only after the centre is confirmed (step 5) and the plan is set on the chakra (step 6) */
const ready=()=>!!(D.confirmed&&D.mapped);
const roomName=(f,i)=>"R"+(i+1)+(f.name?" "+f.name:"");
/* 0 up, 1 right, 2 down, 3 left of the drawing */
const sideName=i=>ready()?E.zone((i*90+D.north+360)%360):["Top","Right side","Bottom","Left side"][i]+" of drawing";
const wallNo=id=>"W"+(P().walls.findIndex(w=>w.id===id)+1);
const doors=()=>D.openings.filter(o=>o.type==="door"&&E.openingPoint(P(),o));
const label=o=>(o.type==="door"?"D":o.gate?"G":"WN")+o.no;
/* is the step by step tracing of this floor on the screen? (flow.js loads after this file) */
const tracing=()=>typeof Flow!=="undefined"&&Flow.on();
/* the number a step is shown with. A floor traced step by step counts on from 10 after its rooms (more when there are many rooms) */
const stepNum=i=>D.flow&&i>=3?Math.max(10,7+(D.flow.rooms||0))+i-3:i+1;
/* where a photo is: "w12" wall, "c5" corner, "i3" item */
function spotName(key){const id=+key.slice(1);if(key[0]==="w")return P().walls.some(w=>w.id===id)?wallNo(id):"Removed wall";if(key[0]==="c"){const i=P().nodes.findIndex(n=>n.id===id);return i<0?"Removed corner":"C"+(i+1)}if(key[0]==="o"){const o=D.openings.find(x=>x.id===id);return o?label(o)+(o.type==="door"?" door":o.gate?" gate":" window"):"Removed door or window"}const it=D.items.find(x=>x.id===id);return it?`O${it.no} ${it.name}`:"Removed item"}

/* ---- drawing ---- */
const scale=()=>svg.clientWidth/view.w,tol=()=>16/scale();
function at(e){const r=svg.getBoundingClientRect();return{x:view.x+(e.clientX-r.left)/scale(),y:view.y+(e.clientY-r.top)/scale()}}
/* k is plan units per screen pixel */
function text(x,y,t,size,fill,weight,k){return`<text x="${x}" y="${y}" font-size="${size*k}" fill="${fill}" font-weight="${weight}" text-anchor="middle" dominant-baseline="central" stroke="#fff" stroke-width="${3*k}" paint-order="stroke">${t}</text>`}
const line=(a,b,col,w,extra="")=>`<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${col}" stroke-width="${w}" ${extra}/>`;
function planSvg(r,k,o={}){
 let s="";const traced=o.photo&&D.photo&&showPhoto;
 if(traced)s+=`<image href="${imgSrc(D.photo.src)}" width="${D.photo.w}" height="${D.photo.h}" opacity=".55"/>`;
 const suggested=!!D.wallsSuggested;
 const only=o.only,wallOn=w=>!only||onOutline({x:(E.node(P(),w.a).x+E.node(P(),w.b).x)/2,y:(E.node(P(),w.a).y+E.node(P(),w.b).y)/2},only);
 /* a space inside another is painted after it, so it is not painted over; with nothing nested the order is unchanged */
 const depth=f=>f.within?1+depth(f.within):0;
 [...(only||r)].sort((a,b)=>depth(a)-depth(b)).forEach(f=>s+=`<polygon points="${f.pts.map(p=>p.x+","+p.y).join(" ")}" fill="${TINT[f.name]||"#eef3f2"}" fill-opacity="${traced?.35:o.faint?.18:.95}"/>`);
 /* VDRW 1.3.0: walls the software found are orange and dashed until the user confirms them; on the chakras only confirmed walls are drawn */
 if(!(suggested&&o.faint))P().walls.filter(wallOn).forEach(w=>{const on=sel?.t==="wall"&&sel.id===w.id;s+=line(E.node(P(),w.a),E.node(P(),w.b),on||suggested?"#c8650a":"#1c2b3a",(on?8:5)*k,suggested&&!on?`data-suggested="1" stroke-linecap="round" stroke-dasharray="${9*k} ${7*k}"`:'stroke-linecap="round"')});
 D.openings.forEach(op=>{const q=E.openingPoint(P(),op);if(!q||only&&!onOutline(q,only))return;const w=P().walls.find(x=>x.id===op.wall),a=E.node(P(),w.a),b=E.node(P(),w.b),L=E.dist(a,b)||1,half=Math.min(op.width*D.perFt,L)/2,u={x:(b.x-a.x)/L,y:(b.y-a.y)/L},on=sel?.t==="op"&&sel.id===op.id;
  s+=line({x:q.x-u.x*half,y:q.y-u.y*half},{x:q.x+u.x*half,y:q.y+u.y*half},on?"#c8650a":op.type==="door"?"#8a5a2b":op.gate?"#7c3aed":"#3b8fd0",9*k)+text(q.x,q.y-12*k,label(op)+(op.main?" main":""),10,"#1c2b3a",700,k)});
 if(o.paint)s+=paintSvg(k);
 /* the name of a space all round another (a garden round the house) is not written inside that other one */
 if(o.names!==false)(only||r).forEach(f=>{const q=r.some(g=>g.within===f&&E.inside(f.centre,g.pts))?E.pointIn(f,r):f.centre;s+=text(q.x,q.y,esc(roomName(f,r.indexOf(f))),13,"#1c2b3a",600,k)});
 if(o.items!==false)D.items.filter(it=>!only||only.some(f=>E.inside(it,f.pts))).forEach(it=>{const w=it.l*D.perFt,h=it.w*D.perFt,on=sel?.t==="item"&&sel.id===it.id;
  s+=`<g transform="translate(${it.x} ${it.y}) rotate(${+it.rot})">${Pictures.picture(it.name,w,h,esc(D.marks["i"+it.id]?.hex||it.colour))}${on?`<rect x="${-w/2-4*k}" y="${-h/2-4*k}" width="${w+8*k}" height="${h+8*k}" fill="none" stroke="#c8650a" stroke-width="${2*k}"/>`:""}</g>`+text(it.x-w/2,it.y-h/2,"O"+(+it.no),10,"#1c2b3a",700,k);
  if(it.face!=null){const v=[[0,-1],[1,0],[0,1],[-1,0]][it.face],e={x:it.x+v[0]*26*k,y:it.y+v[1]*26*k};s+=line(it,e,"#d11f1f",2*k)+`<circle cx="${e.x}" cy="${e.y}" r="${4*k}" fill="#d11f1f"/>`}});
 if(o.wallNo)P().walls.forEach((w,i)=>{const a=E.node(P(),w.a),b=E.node(P(),w.b),L=E.dist(a,b);if(L/k>46)s+=text(a.x+(b.x-a.x)*.3,a.y+(b.y-a.y)*.3,"W"+(i+1)+(o.lengths?" "+ft(L):""),11,"#8a4a0c",600,k)});
 if(o.corners)P().nodes.forEach((n,i)=>s+=`<circle cx="${n.x}" cy="${n.y}" r="${6*k}" fill="#0e7c6e"/>`+text(n.x,n.y-14*k,"C"+(i+1),10,"#0e7c6e",700,k));
 return s}
const dot=(c,k)=>`<circle cx="${c.x}" cy="${c.y}" r="${6*k}" fill="#c8650a" stroke="#fff" stroke-width="${2*k}"/>`;
/* the chakra stands still with north at the top; the drawing turns under it.
   VDRW 1.3.0 layers, bottom first: the photo (only if "Show photo" is ticked), the 16-zone watermark, the 12 unequal AstroVastu slices, the confirmed walls on top.
   Each chakra has its own tick box; both are on unless the user unticks one (D.zones16, D.astro). */
const astroOn=()=>D.astro!==false,zonesOn=()=>D.zones16!==false;
function chakraSvg(v,size,astroLabels=true){
 const c=v.c,R=Math.max(...v.pts.map(n=>E.dist(c,n)))*1.35,k=R*2.2/size,astro=astroOn();
 const on=(rad,deg)=>({x:c.x+rad*Math.sin(deg*Math.PI/180),y:c.y-rad*Math.cos(deg*Math.PI/180)});
 let s=`<circle cx="${c.x}" cy="${c.y}" r="${R}" fill="#fffaf2"/>`;
 if(chakraPhoto&&D.photo&&v.mode!=="building")s+=`<g data-layer="photo" transform="rotate(${D.north} ${c.x} ${c.y})"><image href="${imgSrc(D.photo.src)}" width="${D.photo.w}" height="${D.photo.h}" opacity=".3"/></g>`;
 if(zonesOn()){s+=`<g data-layer="z16">`;
  s+=[R,R*.9,R*.8].map(q=>`<circle cx="${c.x}" cy="${c.y}" r="${q}" fill="none" stroke="#c8650a" stroke-opacity=".6" stroke-width="${k}"/>`).join("");
  for(let i=0;i<16;i++){const d=i*22.5,q=on(R*.85,d);s+=line(c,on(R*.9,d-11.25),"#c8650a",k,`stroke-opacity=".55" stroke-dasharray="${7*k} ${4*k}"`)+text(q.x,q.y,E.DIRS[i],i%4?9:13,"#a24f05",700,k)}
  for(let i=0;i<32;i++){const d=315+i*11.25,q=on(R*.95,d+5.625);s+=line(on(R*.9,d),on(R,d),"#e5b887",k)+text(q.x,q.y,"NESW"[Math.floor(i/8)]+(i%8+1),size>500?9:7,"#8a4a0c",400,k).replace("<text","<text data-gate")}
  s+=`</g>`}
 /* the 12 AstroVastu slices are unequal: each starts where the owner's table starts (astro.js); no value is added here */
 if(astro)s+=Astro.SIGNS.map(g=>{const q=on(R*Astro.RING_IN,g.start);return`<line data-astro-spoke="${g.index}" x1="${c.x}" y1="${c.y}" x2="${q.x}" y2="${q.y}" stroke="#6b4f9e" stroke-width="${1.6*k}"/>`}).join("");
 s+=`<g data-layer="plan" transform="rotate(${D.north} ${c.x} ${c.y})">${v.layer(k,true)}</g>`;
 /* the sign ring lies outside the 16-zone circle, so the box is wider when it is on */
 const half=astro?Astro.HALF*R:R*1.05,wide=astro?Astro.HALF*2*R:R*2.1;
 return{box:`${c.x-half} ${c.y-half} ${wide} ${wide}`,body:s+(astro?Astro.ring(c,R,size/wide,astroLabels):"")+dot(c,k)}}
/* VDRW 1.2.0: the Astro layer switch and its one-line result, shown on step 6 (North) with the chakra. The caption is the owner's wording. */
/* VDRW 1.2.0: the sign legend under the ring in the report. The ring has no text in the report (the scaled sheet would make it smaller
   than 12 px), so each sign is listed here at 13 px, with its symbol, zone, padas and degrees. */
function astroLegend(){return`<table class="astro-legend" style="font-size:13px"><tr><th>Sign</th><th>Zone</th><th>Padas</th><th>Degrees (compass)</th></tr>${Astro.SIGNS.map(s=>`<tr><td>${s.symbol} ${esc(s.name)}</td><td>${esc(s.zone)}</td><td>${s.padas.join(", ")}</td><td>${s.start} to ${s.end}</td></tr>`).join("")}</table>`}/* the one line about the chosen sign (set by a tap on the ring, or by the list below for keyboard users) */
function astroText(){return astroPick===null?"Tap a sign on the outer ring, or choose one in the list, to see its zone, padas and degrees.":Astro.describe(Astro.SIGNS[astroPick])}
function astroPanel(){
 const on=astroOn(),box=(attr,ticked,label)=>`<label class="check"><input type="checkbox" ${attr}${ticked?" checked":""}> ${label}</label>`;
 /* the list is a keyboard route to each sign's line (the ring arcs are pointer targets only) */
 const list=`<label for="astroSign">Sign</label><select id="astroSign" data-astro-pick><option value="">Choose a sign</option>${Astro.SIGNS.map(s=>`<option value="${s.index}"${astroPick===s.index?" selected":""}>${esc(s.name)}</option>`).join("")}</select>`;
 return(D.wallsSuggested?`<p class="warn">The walls are only suggestions. <button data-go="1">Check walls</button></p>`:"")+box("data-zones16",zonesOn(),"16 zones")+box("data-astro-on",on,"12 signs (AstroVastu)")+(D.photo?box("data-chakraphoto",chakraPhoto,"Show photo"):"")+`<p class="note">${esc(Astro.SOURCE)}</p>`+(on?`${list}<p id="astroLine" aria-live="polite">${esc(astroText())}</p>`:"")}
/* each zone against the average of the 16. Upper line: half way from the average to the largest zone.
   Lower line: half way from the average to the smallest zone. */
const LEVEL={higher:"#c8650a",balanced:"#4f8a4c",lower:"#2f6f9f"};
function zoneShares(r,c,sk=skip){const a=E.shares(r,c,D.north,sk),total=a.reduce((x,y)=>x+y,0)||1,avg=total/16,max=Math.max(...a),min=Math.min(...a),upper=(avg+max)/2,lower=(avg+min)/2,
 level=a.map(v=>v>upper+1e-6?"higher":v<lower-1e-6?"lower":"balanced");
 return{a,total,avg,max,min,upper,lower,level,pc:v=>(v/total*100).toFixed(1)+"%"}}
function chartSvg(r,c,sk=skip){
 const z=zoneShares(r,c,sk),top=z.max*1.2||1,y=v=>330-v/top*270;
 let g=text(375,16,"Floor area in each of the 16 zones (% of total)",15,"#1c2b3a",700,1);
 g+=text(375,36,`Orange: higher · Green: balanced · Blue: lower · Average ${z.pc(z.avg)}`,11,"#555",400,1);
 z.a.forEach((v,i)=>{const x=30+i*44;g+=`<rect x="${x}" y="${y(v)}" width="30" height="${330-y(v)}" fill="${LEVEL[z.level[i]]}"/>`+text(x+15,y(v)-9,(v/z.total*100).toFixed(1),10,"#1c2b3a",600,1)+text(x+15,344,E.DIRS[i],11,"#1c2b3a",700,1)});
 [["Upper",z.upper,"#c8650a"],["Average",z.avg,"#1c2b3a"],["Lower",z.lower,"#2f6f9f"]].forEach(([n,v,col])=>g+=line({x:24,y:y(v)},{x:734,y:y(v)},col,1.5,'stroke-dasharray="6 4"')+text(724,y(v)-7,n,10,col,700,1));
 return{...z,body:g}}
function zoneTable(z,pf){const names=l=>E.DIRS.filter((_,i)=>z.level[i]===l).join(", ")||"none",off=v=>{const d=((v-z.avg)/z.total*100).toFixed(1);return(+d>0?"+":"")+(+d===0?"0.0":d)};
 return`<p>Average of a zone: <b>${sqft(z.avg,pf)} sq ft (${z.pc(z.avg)})</b><br>Largest: <b>${E.DIRS[z.a.indexOf(z.max)]} ${z.pc(z.max)}</b> · Smallest: <b>${E.DIRS[z.a.indexOf(z.min)]} ${z.pc(z.min)}</b></p><p><b style="color:${LEVEL.higher}">Higher:</b> ${names("higher")}<br><b style="color:${LEVEL.balanced}">Balanced:</b> ${names("balanced")}<br><b style="color:${LEVEL.lower}">Lower:</b> ${names("lower")}</p><table><tr><th>Zone</th><th>Sq ft</th><th>Share</th><th>+/- avg</th><th>Level</th></tr>${z.a.map((v,n)=>`<tr><td>${E.DIRS[n]}</td><td>${sqft(v,pf)}</td><td>${z.pc(v)}</td><td>${off(v)}</td><td style="color:${LEVEL[z.level[n]]}">${z.level[n]}</td></tr>`).join("")}</table><p>Upper line ${z.pc(z.upper)}, lower line ${z.pc(z.lower)}. Higher is above the upper line, lower is below the lower line.</p>`}
function draw(){
 if(!svg.clientWidth)return;
 const r=rooms(),c=centre(r),k=1/scale(),h=view.w*svg.clientHeight/svg.clientWidth;
 let box=`${view.x} ${view.y} ${view.w} ${h}`,body="",par="xMinYMin meet";
 /* VDRW 1.1.0: with Edit plan on, steps 6 and 8 show the flat plan, so there is something to move */
 const v=(stepNo===5||stepNo===7)&&!editing?scopeView():null;
 if(v&&stepNo===5&&v.c){const ch=chakraSvg(v,Math.min(svg.clientWidth,svg.clientHeight));box=ch.box;body=ch.body;par="xMidYMid meet"}
 else if(v&&stepNo===7&&v.c&&v.ready){box="0 0 750 360";body=chartSvg(v.faces,v.c,v.sk).body;par="xMidYMid meet"}
 else if(tracing())body=Flow.svg(k,h);
 else{
  let grid=D.perFt*(view.w/D.perFt>150?10:view.w/D.perFt>45?5:1);while((view.w+h)/grid>200)grid*=10;
  for(let x=Math.ceil(view.x/grid)*grid;x<view.x+view.w;x+=grid)body+=`<path d="M${x} ${view.y}v${h}" stroke="#f0ece3" stroke-width="${k}"/>`+text(x,view.y+9*k,Math.round(x/D.perFt),9,"#9aa3ad",400,k);
  for(let y=Math.ceil(view.y/grid)*grid;y<view.y+h;y+=grid)body+=`<path d="M${view.x} ${y}h${view.w}" stroke="#f0ece3" stroke-width="${k}"/>`+text(view.x+11*k,y,Math.round(y/D.perFt),9,"#9aa3ad",400,k);
  body+=planSvg(r,k,{photo:stepNo<=2,wallNo:[1,2,8].includes(stepNo),lengths:stepNo<=2,corners:stepNo===4&&D.floors.length>0,items:stepNo>=3||editing,paint:stepNo===8});
  if(stepNo===1||stepNo===2||editing)P().nodes.forEach(n=>body+=`<circle cx="${n.x}" cy="${n.y}" r="${((tool==="move"&&stepNo===1)||editing?8:4)*k}" fill="#0e7c6e"/>`);
  if(stepNo>=4&&c)body+=dot(c,k)+text(c.x,c.y+17*k,"Centre",11,"#c8650a",700,k);
  if(stepNo===8){const f=rooms()[openRoom];if(f)body+=`<polygon points="${f.pts.map(p=>p.x+","+p.y).join(" ")}" fill="#c8650a" fill-opacity=".12" stroke="#c8650a" stroke-width="${4*k}"/>`}
  if(editing&&typeof editHandles==="function")body+=editHandles(k);
  if(start&&(stepNo===1||editing)){body+=`<circle cx="${start.x}" cy="${start.y}" r="${8*k}" fill="none" stroke="#c8650a" stroke-width="${3*k}"/>`;
   if(hover){const e=E.snap(P(),E.straighten(start,hover),tol());body+=line(start,e,"#c8650a",3*k,`stroke-dasharray="${8*k} ${5*k}"`)+text((start.x+e.x)/2,(start.y+e.y)/2-14*k,ft(E.dist(start,e)),12,"#c8650a",700,k)}}
 }
 svg.setAttribute("viewBox",box);svg.setAttribute("preserveAspectRatio",par);svg.innerHTML=body;
 chrome_(r,c)}

/* ---- tool bar and side panel ---- */
const opt=(list,cur)=>list.map(v=>`<option value="${esc(v)}"${String(v)===String(cur)?" selected":""}>${esc(v)||"-"}</option>`).join("");
/* a label is tied to its box (for/id); pre keeps the ids different when the Details panel and the About sheet are both on the page */
/* VDRW 1.3.0: the first screen. Three large buttons; the other choices are small links below. Client details are asked at the Report step. */
const pick=(cls,label,attrs)=>`<button class="${cls}" data-pickfile>${label}</button><input data-upload type="file" ${attrs} hidden>`;
/* 1.4.0: one big choice: a drawn icon, what it does, and one short line of help */
const choice=(icon,title,hint)=>`${ICON(icon)}<span><b>${title}</b><small>${hint}</small></span>`;
/* the sample drawing is offered only while there is nothing of the user's own that it could replace */
const nothingYet=()=>!D.plan.walls.length&&!D.items.length&&!D.floors.length&&!D.photo&&!photos.length;
/* the sample's own walls are numbered below 200; a wall with a higher number, or another floor, is the user's own work */
const sampleOnly=()=>!!D.sample&&!D.floors.length&&!D.plan.walls.some(w=>w.id>=200);
/* leaving the sample: name everything that goes with it, so nothing the user put in disappears unannounced */
const leaveSampleQuestion=()=>{const n=(c,w)=>c?`${c} ${w}${c>1?"s":""}`:"";
 const gone=["the sample walls and doors",n(D.items.length,"item"),n(photos.length,"photo"),Object.keys(D.marks||{}).length?"room colours and comments":""].filter(Boolean);
 return `Use your own drawing? This removes ${gone.join(", ")}. Your typed details (client, house number, notes) are kept.`};
function startPanel(){
 return`<div class="startbox">${typeof Flow!=="undefined"?Flow.floorPick():""}${pick("bigpick photo",choice("camera","Option 1 - Take a photo of the drawing","Lay the paper flat in good light."),'accept="image/*" capture="environment"')}${pick("bigpick pdf",choice("pdf","Option 2 - Upload a PDF of the drawing","A PDF file saved on this phone."),'accept=".pdf,application/pdf"')}${pick("bigpick image",choice("image","Option 3 - Upload an image of the drawing","A picture already in your gallery."),'accept="image/*"')}
 ${nothingYet()?`<button class="samplepick" data-sample>${choice("sample","Try with a sample drawing","Practice only. It is not your drawing.")}</button>`:""}
 <div class="startlinks"><button class="link" data-manual>Draw it myself</button>${pick("link","Open saved drawing","")}${pick("link","DXF file",'accept=".dxf"')}</div></div>`+
 (D.plan.walls.length||D.floors.length?`<label for="p-floor">Name of the open floor</label><select id="p-floor" data-info="floor">${opt(LEVELS.includes(D.info.floor)?LEVELS:[...LEVELS,D.info.floor],D.info.floor)}</select>`+floorTools():"")}
/* sizes are picked from a list; a size that is not in the list is kept and shown */
const sizeList=(cur,from,to,step)=>{const l=[];for(let v=from;v<=to+1e-9;v+=step)l.push(Math.round(v*100)/100);if(cur!==""&&cur!=null&&!l.includes(+cur))l.push(+cur);return opt(l.sort((a,b)=>a-b),cur===""||cur==null?"":+cur)};
const field=(k,l,pre="p-")=>`<label for="${pre}${k}">${l}</label><input id="${pre}${k}" data-info="${k}" value="${esc(D.info[k])}">`;
const notYet=()=>`<p><b>Directions come after the centre and North are confirmed.</b></p><div class="row"><button data-go="4">Step ${stepNum(4)}: centre</button><button data-go="5">Step ${stepNum(5)}: North</button></div>`;
// Area chart (step 8) waits for the same two steps, but its message must name the chart (PHONE-8: it used the Directions text).
const chartNotYet=()=>`<p><b>The area chart comes after the centre and North are confirmed.</b></p><div class="row"><button data-go="4">Step ${stepNum(4)}: centre</button><button data-go="5">Step ${stepNum(5)}: North</button></div>`;
const need=`<p><b>First close the outer walls in step 2.</b></p><div class="row"><button data-go="1">Go to Trace walls</button></div>`;
const HINTS=["Upload your plan, or draw it yourself. Details are optional.","Tap corner to corner to draw walls. Tap the first corner to close.","Name rooms, set one real length, add doors and windows.","Choose an item, tap the plan to place it. Tap an item to change it.","The orange dot is the centre of gravity. Choose what counts.","Take the compass readings at the main door. North is set for you.","Each door with its gate and zone.","Floor share in each direction.","Choose a room, then add a photo, colour and comment for each thing in it.","Open the report, print it, or keep your drawing."];
const TOOLS={1:[["wall",ICON("pencil")+"Draw wall"],["move",ICON("move")+"Move"],["erase",ICON("bin")+"Delete"],["pan",ICON("hand")+"Slide view"]],2:[["name",ICON("tag")+"Name room"],["door",ICON("door")+"Add door"],["window",ICON("window")+"Add window"],["length",ICON("ruler")+"Real length"],["pick",ICON("hand")+"Select"]]};
let shownStep=-1,held=false,onField=false;
/* a button must not be rebuilt while it is being pressed, or the first tap after typing is lost */
/* lists, fields and file buttons are left alone: redrawing the panel would close the list or lose the chosen file */
document.addEventListener("pointerdown",e=>{if(!e.target.closest("#side,#steps,#tools,footer"))return;held=true;onField=!!e.target.closest("select,input,textarea,label");
 if(!onField&&document.activeElement?.tagName==="SELECT")document.activeElement.blur()},true);
/* on a phone the field loses focus after the finger lifts, so wait for the click itself */
let holdTimer;const letGo=()=>{clearTimeout(holdTimer);if(held){held=false;if(!onField)setTimeout(draw)}};
document.addEventListener("click",letGo,true);document.addEventListener("pointercancel",letGo,true);
document.addEventListener("pointerup",()=>{clearTimeout(holdTimer);holdTimer=setTimeout(letGo,500)},true);
function chrome_(r,c){
 if(held||(drag&&press&&press.moved))return;/* VDRW 1.1.0: the bars and panel are not rebuilt on every move of a drag */
 const nav=$("#steps"),bar=$("#tools"),navX=nav.scrollLeft,barX=bar.scrollLeft;
 nav.innerHTML=STEPS.map((s,i)=>`<button data-go="${i}" class="${i===stepNo?"sel":""}">${i+1} ${s}</button>`).join("");
 let t=(TOOLS[stepNo]||[]).map(([k,l])=>`<button data-tool="${k}" class="${tool===k?"sel":""}">${l}</button>`).join("");
 if(stepNo===1)t=t+`<button class="primary" data-pickfile>Upload</button><input data-upload type="file" hidden>`+(D.photo?`<button data-hidephoto>${showPhoto?"Hide":"Show"} photo</button>`:"");
 if(stepNo===3)t=Object.keys(ITEMS).map(g=>`<button data-group="${esc(g)}" class="${g===group?"sel":""}">${esc(g)}</button>`).join("");
 /* VDRW 1.1.0: the Edit plan switch sits first on every step; while it is on, its own tools replace the step tools */
 if(typeof editBar==="function")t=editBar(t);
 if(tracing())t="";
 const af=document.activeElement,keep=af&&bar.contains(af)?(af.dataset.edit!==undefined?"[data-edit]":af.dataset.etool?`[data-etool="${af.dataset.etool}"]`:af.dataset.pickfile!==undefined?"[data-pickfile]":null):null;/* keep keyboard focus on the same control */
 bar.innerHTML=t;bar.style.display=t?"flex":"none";if(keep)bar.querySelector(keep)?.focus();
 nav.scrollLeft=navX;bar.scrollLeft=barX;
 if(shownStep!==stepNo){shownStep=stepNo;nav.querySelector(".sel").scrollIntoView({block:"nearest",inline:"center"});$("#side").scrollTop=0}
 document.body.classList.toggle("start",stepNo===0&&!editing);/* VDRW 1.3.0: the first screen covers the empty board */
 if(stepNo===0&&!editing&&!P().walls.length)bar.style.display="none";
 $("#hint").textContent=editing&&typeof EDIT_HINT!=="undefined"?EDIT_HINT:HINTS[stepNo];
 if(typeof showCentreNote==="function")showCentreNote();
 $("#back").disabled=stepNo===0;$("#next").disabled=stepNo===9;$("#undo").disabled=!past.length;$("#redo").disabled=!future.length;
 /* do not rebuild a panel while the user is typing in it */
 if(document.activeElement?.matches("#side input:not([type=checkbox]):not([type=file]),#side textarea,#side select"))return;
 $("#side").innerHTML=panel(r,c);if(readOnly||photoBusy)lockFields(true)}
/* step 3: one name list for every room */
function nameTable(r){return r.length?`<table><tr><th>Room</th><th>Name</th><th>Sq ft</th></tr>${r.map((f,i)=>`<tr><td><b>R${i+1}</b></td><td><select data-room="${i}"><option value="">Not named</option>${f.name&&!ROOMS.includes(f.name)?`<option selected>${esc(f.name)}</option>`:""}${opt(ROOMS,f.name)}<option value="*">Type my own name…</option></select></td><td>${sqft(f.net)}</td></tr>`).join("")}</table>`:""}
function roomTable(r,c){return r.length?`<table><tr><th>Room</th><th>Sq ft</th>${c?"<th>Zone</th>":""}</tr>${r.map((f,i)=>`<tr><td>${esc(roomName(f,i))}</td><td>${sqft(f.net)}</td>${c?`<td>${dirAt(c,f.centre)}</td>`:""}</tr>`).join("")}</table>`:""}
/* each printed size against the closed room it stands in */
function checks(r){return(D.printed||[]).map(p=>{const f=r.filter(f=>E.inside(p,f.pts)).sort((a,b)=>a.area-b.area)[0];if(!f)return null;
 const xs=f.pts.map(q=>q.x),ys=f.pts.map(q=>q.y),got=[(Math.max(...xs)-Math.min(...xs))/D.perFt,(Math.max(...ys)-Math.min(...ys))/D.perFt].sort((a,b)=>a-b),want=[p.a,p.b].sort((a,b)=>a-b);
 return{f,p,got,off:Math.max(...got.map((g,i)=>Math.abs(g-want[i])/want[i]))}}).filter(Boolean)}
function checkTable(r){const c=checks(r),f=v=>ft(v*D.perFt);return c.length?`<h4>Printed against measured</h4><table><tr><th>Room</th><th>Printed</th><th>Drawn</th></tr>${c.map(x=>`<tr${x.off>.08?' class="warn"':""}><td>${esc(x.f.name||"Room")}</td><td>${f(x.p.a)} x ${f(x.p.b)}</td><td>${f(x.got[0])} x ${f(x.got[1])}${x.off>.08?" ⚠":""}</td></tr>`).join("")}</table><div class="row"><button data-fit-size>Set size from printed sizes</button></div>`:""}
const floorCol=v=>v.mode==="building";
function itemTable(v){return v.items.length?`<table><tr>${floorCol(v)?"<th>Floor</th>":""}<th>No.</th><th>Item</th><th>Zone</th><th>Facing</th></tr>${v.items.map(it=>`<tr>${floorCol(v)?`<td>${esc(it.floor)}</td>`:""}<td>O${+it.no}</td><td>${esc(it.name)}</td><td>${v.c&&v.ready?dirAt(v.c,it.q):"-"}</td><td>${it.face!=null?sideName(it.face):""}</td></tr>`).join("")}</table>`:"<p>No items here.</p>"}
function doorTable(v){return v.doors.length?`<table><tr>${floorCol(v)?"<th>Floor</th>":""}<th>Door</th><th>Wall</th><th>Gate</th><th>Zone</th></tr>${v.doors.map(d=>{const b=E.bearing(v.c,d.q,D.north);return`<tr>${floorCol(v)?`<td>${esc(d.floor)}</td>`:""}<td>${d.label}${d.main?" (main)":""}</td><td>${d.wall}</td><td><b>${E.gate(b)}</b></td><td>${E.zone(b)}</td></tr>`}).join("")}</table>`:"<p>No doors here. Add them in step 3.</p>"}
function panel(r,c){if(tracing())return floorBar()+Flow.panel();
 return floorBar()+(typeof stageBar==="function"?stageBar():"")+(typeof editPanel==="function"?editPanel():"")+stepPanel(r,c)}
/* VDRW 1.3.0: the clear confirm step, shown from step 3 on while the walls are not confirmed */
const wallsGate=`<p class="warn"><b>First confirm your walls.</b> The orange dashed walls are only suggestions, so there are no rooms, areas, directions or report yet.</p><div class="row"><button class="primary" data-go="1">Check walls</button></div>`;
function stepPanel(r,c){const i=D.info;
 if(D.wallsSuggested&&stepNo>=2&&stepNo<9)return wallsGate;
 if(stepNo===0)return startPanel();
 if(stepNo===1)return(D.wallsSuggested?`<p class="warn"><b>Orange dashed walls are suggestions.</b> Move or delete wrong ones with your finger, add missing ones.</p><div class="row"><button class="primary" data-wallsok>✓ These walls are right</button></div>`:"")+(D.wallsSuggested?"<b>Rooms are counted after you confirm.</b> ":`<b>${r.length} room(s)</b> · `)+`${P().walls.length} walls · ${P().nodes.length} corners${r.length?roomTable(r):"<p>Close the outer walls to make a room.</p>"}<div class="row">${start&&tool==="wall"?`<button data-finish class="primary">Finish wall</button>`:""}<button data-new>New drawing</button></div>`;
 if(stepNo===2){
  if(ask?.room)return`<b>Name this room</b><div class="row">${ROOMS.map(n=>`<button data-name="${n}">${n}</button>`).join("")}<button data-name="">No name</button></div><label>Or type your own name</label><input id="own" maxlength="40" value="${esc(ask.room.name)}"><div class="row"><button class="primary" data-own>Use this name</button></div>`;
  if(ask?.len)return`<b>Real length of ${wallNo(ask.wall)}</b><label for="real">Length in feet, like 15.5</label><input id="real" inputmode="decimal" value="${Math.round(ask.len/D.perFt*100)/100}"><div class="row"><button class="primary" data-real>Set length</button></div>`;
  const op=sel?.t==="op"&&D.openings.find(o=>o.id===sel.id);
  if(op)return`<b>${label(op)} on ${wallNo(op.wall)}</b><div class="row">${op.type==="door"?`<button data-main class="${op.main?"sel":""}">Main door</button>`:""}<button data-delop>${ICON("bin")}Delete</button><button class="primary" data-done>✓ Done</button></div><label>Width (ft)</label><select data-op="width">${sizeList(+op.width,1,12,.25)}</select><label>Height (ft)</label><select data-op="height">${sizeList(+op.height,1,10,.25)}</select><label>Position along the wall (%)</label><input data-op="t" type="number" min="2" max="98" value="${Math.round(op.t*100)}">`;
  return`<p>Sizes are <b>${D.measured?"set from your real length":"approximate: press “Real length”"}</b>. ${doors().length} door(s), ${D.openings.filter(o=>o.type==="window"&&!o.gate).length} window(s).</p>${nameTable(r)}${checkTable(r)}<label>Ceiling height (ft)</label><select data-info="ceiling">${sizeList(i.ceiling,7,20,.5)}</select>`}
 if(stepNo===3){const it=sel?.t==="item"&&D.items.find(x=>x.id===sel.id);
  if(it){const n=(k,l)=>`<div><label>${l}</label><input data-item="${k}" type="number" step="0.25" min="0.25" value="${+it[k]}"></div>`;
   return`<b>O${+it.no} ${esc(it.name)}</b>${c&&ready()?` · zone ${dirAt(c,it)}`:""}<div class="row"><button data-turn>⟳ Rotate</button><button data-copy>⧉ Copy</button><button data-del>${ICON("bin")}Delete</button><button data-done class="primary">✓ Done</button></div><div class="two">${n("l","Length ft")}${n("w","Width ft")}${n("h","Height ft")}</div>${FACE[it.name]?`<label>${FACE[it.name]}</label><select data-item="face"><option value="">Not set</option>${[0,1,2,3].map(s=>`<option value="${s}"${it.face===s?" selected":""}>${sideName(s)}</option>`).join("")}</select>`:""}<label>Colour</label><input data-item="colour" type="color" value="${esc(it.colour)}"><label>Material / description</label><textarea data-item="note" rows="2">${esc(it.note)}</textarea>`}
  return`<div class="row">${Object.keys(ITEMS[group]).map(n=>`<button data-place="${esc(n)}" class="pic${placing===n?" sel":""}"><svg viewBox="-23 -18 46 36" aria-hidden="true">${Pictures.picture(n,...thumb(ITEMS[group][n]),ITEMS[group][n][2])}</svg>+ ${esc(n)}</button>`).join("")}</div>${objectList()}`}
 if(stepNo===8)return photoPanel();
 if(stepNo===9)return(D.wallsSuggested?wallsGate:"")+(typeof aboutBanner==="function"?aboutBanner():"")+field("client","Client name")+field("house","House / flat number")+`<label for="p-type">Property</label><select id="p-type" data-info="type">${opt(["House","Flat","Plot","Factory","Office","Shop"],i.type)}</select>`+(typeof aboutDate==="function"?aboutDate():"")+field("expert","Astrologer / Vastu expert")+`<label>Astrologer's notes</label><textarea data-info="notes" rows="4">${esc(i.notes)}</textarea><label class="check"><input type="checkbox" data-roompages ${D.roomPages?"checked":""}> Add a page for each room (only the ticked rooms, if any are ticked)</label>${D.roomPages?roomTicks(r):""}${D.floors.length?"<p>The whole building is added at the end.</p>":""}<div class="row"><button class="primary" data-report>Open report</button><button data-download>Download drawing</button><label class="btn">Open a drawing<input data-open type="file" accept=".draw,application/json" hidden></label><button data-new>New drawing</button></div>`;
 if(!c)return need;
 if(stepNo===4)return`<p>Count for the centre?</p>${COUNTABLE.map(n=>`<label class="check"><input type="checkbox" data-count="${n}" ${D.leaveOut[n]?"":"checked"}> Include ${n}</label>`).join("")}<p>Counted floor: <b>${sqft(c.area)} sq ft</b></p><p>${D.centreAt?"<b>You placed the centre by hand.</b> It stays where you put it, also when walls change.":"The orange dot is found for you. Drag it with your finger to change it."}</p>${D.centreAt?`<div class="row"><button data-autocentre>Use automatic centre</button></div>`:""}<div class="row"><button class="${D.confirmed?"sel":"primary"}" data-confirm>${D.confirmed?"✓ Centre confirmed":"Confirm centre"}</button></div>${anchorPanel()}`;
 const v=scopeView();
 if(stepNo===5)return scopeBar(v)+northQuestion()+compassPanel()+astroPanel()+`<label>Or set by hand: direction of the top of your drawing (degrees)</label><input data-north type="number" step="0.1" value="${D.north}"><input data-north type="range" min="0" max="359.5" step="0.5" value="${D.north}"><div class="row"><button class="${D.mapped?"sel":"primary"}" data-mapped aria-describedby="northGap"${northGap()?" disabled":""}>${D.mapped?"✓ North confirmed":"Confirm North"}</button></div><p id="northGap">${northGap()}</p>${D.confirmed?"":`<p class="warn">The centre is not confirmed yet (step ${stepNum(4)}).</p>`}`;
 if(!v.c)return scopeBar(v);
 if(!v.ready)return scopeBar(v)+(stepNo===7?chartNotYet():notYet());
 if(stepNo===6)return scopeBar(v)+doorTable(v)+`<p>Gate is the 32-part entrance position; zone is the 16-part direction.</p>`;
 return scopeBar(v)+zoneTable(zoneShares(v.faces,v.c,v.sk),v.pf)}

function report(){
 if(D.wallsSuggested){toast("First confirm your walls (step 2)");return}
 const r=rooms(),c=centre(r),i=D.info;if(!c){toast("Close the outer walls first");return}
 const keep=sel;sel=null;
 const whole=floorView(),ch=chakraSvg(whole,800,false),bar=chartSvg(r,c),xs=P().nodes.map(n=>n.x).concat(D.items.map(n=>n.x)),ys=P().nodes.map(n=>n.y).concat(D.items.map(n=>n.y)),m=3*D.perFt,
  box=[Math.min(...xs)-m,Math.min(...ys)-m,Math.max(...xs)-Math.min(...xs)+2*m,Math.max(...ys)-Math.min(...ys)+2*m],k=box[2]/800,
  plain=planSvg(r,k,{wallNo:true,lengths:true,corners:true});
 sel=keep;
 const notes=D.items.filter(x=>x.note),sizes=D.items.map(x=>`O${+x.no} ${+x.l} x ${+x.w} x ${+x.h} ft`).join(" · ");
 $("#sheet").innerHTML=`<div class="row noprint"><button data-close>Close</button><button class="primary" data-print>Print or save as PDF</button></div><h2>Vastu drawing report</h2>${D.sample?'<p class="warn"><b>SAMPLE drawing, for practice only.</b></p>':""}
 <p>Client: <b>${esc(i.client)||"-"}</b> · House no: ${esc(i.house)||"-"} · ${esc(i.type)}, ${esc(i.floor)} floor<br>Astrologer / Vastu expert: ${esc(i.expert)||"-"}<br>${i.ceilingSet||+i.ceiling!==10?`Ceiling: ${esc(i.ceiling)} ft<br>`:""}Date: ${typeof aboutDateText==="function"?aboutDateText():new Date().toLocaleDateString("en-IN")} · Sizes ${D.measured?"from a real length":"approximate"}</p>
 <h3>Plan</h3><svg viewBox="${box.join(" ")}">${plain}</svg>${ready()?`<h3>Plan on the chakra</h3><svg viewBox="${ch.box}">${ch.body}</svg>${astroOn()?`<p>${esc(Astro.SOURCE)}</p>${astroLegend()}`:""}`:`<p><b>Directions are not in this report: confirm the centre (step ${stepNum(4)}) and North (step ${stepNum(5)}).</b></p>`}
 <p>Top of drawing points to ${D.north}°${D.mapped?"":" (North not confirmed)"}. ${D.mapped&&NORTH_FROM[D.northFrom]?"North taken from: "+NORTH_FROM[D.northFrom]+". ":""}${compassText()}<br>Centre of gravity ${D.confirmed?"(confirmed)":"(not confirmed)"}. Not counted: ${COUNTABLE.filter(n=>D.leaveOut[n]&&r.some(f=>f.name===n)).join(", ")||"nothing"}.</p>
 ${ready()&&whole.doors.length?`<h3>Entrances</h3>${doorTable(whole)}`:""}${r.length?`<h3>Rooms</h3>${roomTable(r,ready()?c:null)}`:""}${whole.items.length?`<h3>Items</h3>${itemTable(whole)}`:""}<p>${sizes}</p>
 ${notes.length?`<p>${notes.map(x=>`O${+x.no}: ${esc(x.note)}`).join("<br>")}</p>`:""}
 ${ready()?`<h3>Floor share by direction</h3><svg viewBox="0 0 750 360">${bar.body}</svg>${zoneTable(bar)}`:""}
 ${extraPages()}
 ${photoReport()}
 <h3>Astrologer's notes</h3><p style="white-space:pre-wrap">${esc(i.notes)||"<br><br><br>"}</p><p style="margin-top:30px">${esc(i.expert)||"______________"}<br><br>Signature: ______________</p>`;
 $("#sheet").hidden=false;$("#sheet").scrollTop=0}

/* ---- taps on the drawing ---- */
const wallAt=p=>{const n=E.nearestWall(P(),p);return n&&n.d<=tol()?n:null};
const itemAt=p=>[...D.items].reverse().filter(it=>{const a=-it.rot*Math.PI/180,dx=p.x-it.x,dy=p.y-it.y,x=dx*Math.cos(a)-dy*Math.sin(a),y=dx*Math.sin(a)+dy*Math.cos(a),pad=tol()*.5;return Math.abs(x)<=it.l*D.perFt/2+pad&&Math.abs(y)<=it.w*D.perFt/2+pad}).sort((a,b)=>a.l*a.w-b.l*b.w)[0];
const openingAt=p=>D.openings.find(o=>{const q=E.openingPoint(P(),o);return q&&E.dist(q,p)<=tol()*1.3});
const newId=()=>D.plan.next++;
/* doors and windows stay where they were when walls are split or joined */
const walls=f=>{E.keepOpenings(P(),D.openings,f);D.openings=D.openings.filter(o=>o.wall!==null)};
/* a tap near a line of the plan settles onto it */
function guided(p){
 if(!D.guides||!showPhoto||E.snap(P(),p,tol()).node)return p;
 const near=(list,v,w)=>list.filter(l=>Math.abs(l[0]-v)<=tol()*.7&&w>=l[1]-tol()&&w<=l[2]+tol()).sort((a,b)=>Math.abs(a[0]-v)-Math.abs(b[0]-v))[0];
 const x=near(D.guides.v,p.x,p.y),y=near(D.guides.h,p.y,p.x);return{x:x?x[0]:p.x,y:y?y[0]:p.y}}
function addWall(a,b){let end;walls(()=>end=E.addWall(P(),a,b,tol()));return end}
function tap(p){
 if(editing&&typeof editTap==="function"){editTap(p);return}/* VDRW 1.1.0: Edit plan handles every tap itself */
 if(tracing()){Flow.tap(p);return}
 if(stepNo===1){
  if((tool==="wall"||tool==="erase")&&typeof wallsLocked==="function"&&wallsLocked())return;/* VDRW 1.1.0 */
  if(tool==="wall")p=guided(p);
  if(tool==="wall"){if(!start){start=E.snap(P(),p,tol());return}
   if(roBlock()||photoBusy)return;/* round 29: nothing is drawn while changes are refused or the photos are busy */
   const before=snapshot(),closing=E.snap(P(),p,tol()).node&&P().walls.length>1,end=addWall(start,p);const saved=commit(before);start=!saved||!end||closing?null:{x:end.x,y:end.y}}
  else if(tool==="erase"){const w=wallAt(p);if(w)change(()=>{E.deleteWall(P(),w.wall.id);D.openings=D.openings.filter(o=>o.wall!==w.wall.id)})}}
 else if(stepNo===2){
  if(D.wallsSuggested){toast("First confirm your walls");return}
  const op=openingAt(p);ask=null;
  if(tool==="name"){const f=rooms().filter(f=>E.inside(p,f.pts)).sort((a,b)=>a.area-b.area)[0];sel=null;if(f)ask={room:f};else toast("That space is not closed yet")}
  else if(tool==="length"){const w=wallAt(p);if(w){ask={len:E.dist(E.node(P(),w.wall.a),E.node(P(),w.wall.b)),wall:w.wall.id};sel={t:"wall",id:w.wall.id}}}
  else if(op)sel={t:"op",id:op.id};
  else if(tool==="door"||tool==="window"){if(typeof wallsLocked==="function"&&wallsLocked())return;const w=wallAt(p);if(!w){sel=null;toast("Tap on a wall");return}
   change(()=>{const door=tool==="door",o={id:newId(),type:tool,no:D.nextNo[door?"d":"w"]++,wall:w.wall.id,t:Math.min(.98,Math.max(.02,w.t)),width:door?3:4,height:door?7:4,main:door&&!D.openings.some(x=>x.main)};D.openings.push(o);sel={t:"op",id:o.id}})}
  else sel=null}
 else if(stepNo===3){
  if(placing&&locked()){placing=null;toast("Before is protected. Choose Suggested.")}
  else if(placing){const name=placing,[l,w,colour]=SPEC[name];placing=null;change(()=>{const it={id:newId(),no:D.nextNo.o++,name,x:p.x,y:p.y,l,w,h:3,rot:0,face:null,colour,note:""};D.items.push(it);sel={t:"item",id:it.id}})}
  else{const it=itemAt(p);sel=it?{t:"item",id:it.id}:null}}
 else if(stepNo===8)openRoomAt(p)}

/* one finger draws or moves, two fingers zoom */
/* VDRW 1.1.0: during a drag, redraw at most once per screen frame */
let frame=0;const drawSoon=()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw()})};
const fingers=new Map();let pinch=null,press=null;
/* VDRW 1.1.0: with Edit plan on, the flat plan is shown on every step, so it can be touched on every step */
const flat=()=>(stepNo!==5&&stepNo!==7)||editing;
/* is a drag on empty ground drawing a wall? (step 2 Wall tool, or the Edit plan Wall tool) */
const wallDraw=()=>editing?etool==="wall":stepNo===1&&tool==="wall"&&!tracing();
const two=()=>{const[a,b]=[...fingers.values()];return{d:Math.hypot(a.x-b.x,a.y-b.y),x:(a.x+b.x)/2,y:(a.y+b.y)/2}};
svg.addEventListener("pointerdown",e=>{
 document.activeElement?.blur();
 if(readOnly){toast(RO_MSG);return}
 if(photoBusy)return;/* VDRW 1.1.0: no edits while the photos are being swapped */
 if(fingers.size>=2&&!fingers.has(e.pointerId))return;/* a third finger is ignored */
 if(!flat())return;try{svg.setPointerCapture(e.pointerId)}catch{}
 fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(fingers.size===2){const n=two(),r=svg.getBoundingClientRect();pinch={...n,w:view.w,anchor:{x:view.x+(n.x-r.left)/scale(),y:view.y+(n.y-r.top)/scale()}};press=null;if(drag){if(!dragStale())D=JSON.parse(drag.before);drag=null}return}
 const p=at(e);press={x:e.clientX,y:e.clientY,from:p,view:{...view},moved:false,touch:e.pointerType==="touch",epoch,D};drag=null;
/* VDRW 1.1.0: Edit plan finds the thing under the finger or mouse (corner handle, door or window, item, corner, wall) */
 if(editing&&typeof editGrab==="function")drag=editGrab(p);
 else if(tracing())drag=Flow.grab(p);
 else if(stepNo===1&&tool==="move"){const n=nearestNode(p,reachPlan(1.5));if(n)drag=typeof wallsLockedQuiet==="function"&&wallsLockedQuiet()?{edit:"locked",before:snapshot()}:{node:n.id,before:snapshot()}}/* locked: the reason is said only when the finger really moves */
 if(!editing&&stepNo===3&&!placing&&!locked()){const it=itemAt(p);if(it)drag={item:it.id,dx:it.x-p.x,dy:it.y-p.y,before:snapshot()}}
 /* VDRW 1.3.0: on the Centre step the orange dot can be dragged */
 if(!editing&&stepNo===4){const c=centre(rooms());if(c&&E.dist(p,c)<=tol()*1.6)drag={centre:true,before:snapshot()}}
 if(drag){drag.epoch=epoch;drag.D=D}});
svg.addEventListener("pointermove",e=>{
 if(photoBusy)return;
 if(dragStale()){drag=press=null;return}/* the drawing was replaced: this drag belongs to the old one */
 if(!fingers.has(e.pointerId)){if(start&&(stepNo===1||editing)){hover=at(e);draw()}return}
 fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pinch){if(fingers.size<2)return;const n=two(),r=svg.getBoundingClientRect();view.w=Math.min(8000,Math.max(120,pinch.w*pinch.d/n.d));view.x=pinch.anchor.x-(n.x-r.left)/scale();view.y=pinch.anchor.y-(n.y-r.top)/scale();draw();return}
 if(!press)return;if(Math.hypot(e.clientX-press.x,e.clientY-press.y)>8)press.moved=true;if(!press.moved)return;const p=at(e);
 if(drag?.flow){Flow.move(drag,p);drawSoon()}
 else if(drag?.centre){dragCentre(p);drawSoon()}
 else if(drag?.node){E.moveNode(P(),drag.node,p);drawSoon()}
 else if(drag?.item){const it=D.items.find(x=>x.id===drag.item);it.x=p.x+drag.dx;it.y=p.y+drag.dy;sel={t:"item",id:it.id};drawSoon()}
 else if(drag?.edit){editDrag(drag,p);drawSoon()}/* VDRW 1.1.0: a wall or a door/window being dragged */
 /* VDRW 1.1.0: a finger drag never draws a wall (it pans); only tap, tap draws on touch. A mouse still drags to draw. */
 else if(wallDraw()&&!press.touch){if(!(typeof wallsLockedQuiet==="function"&&wallsLockedQuiet())){start||=E.snap(P(),press.from,tol());hover=p;draw()}}
 else{view.x=press.view.x-(e.clientX-press.x)/scale();view.y=press.view.y-(e.clientY-press.y)/scale();draw()}});
function release(e){
 if(!fingers.delete(e.pointerId))return;
 if(dragStale()){drag=press=hover=null;draw();return}/* the drawing was replaced meanwhile: nothing of this drag is kept or reverted */
 if(photoBusy&&press){if(drag){D=JSON.parse(drag.before);if(press.moved)toast("A change you were making was dropped because the photos were being changed. Please do it again.")}drag=press=hover=null;draw();return}/* the photos are being changed: a drag that was on its way is dropped, not kept */
 if(pinch){if(!fingers.size)pinch=null;return}
 if(press&&e.type==="pointercancel"&&drag)D=JSON.parse(drag.before);/* VDRW 1.1.0: a cancelled drag puts the plan back as it was */
 if(press&&e.type==="pointerup"){
  if(drag&&press.moved){if(drag.flow)Flow.drop(drag);if(drag.node)walls(()=>safeMerge(drag.node));if(drag.edit)editDrop(drag);commit(drag.before);if(typeof editCheck==="function")editCheck(drag)}
  else if(press.moved&&wallDraw()&&!press.touch&&start){if(typeof wallsLocked==="function"&&wallsLocked()){start=null}else{const b=snapshot();addWall(start,guided(at(e)));commit(b);start=null}}
  else if(!press.moved)tap(at(e))}
 drag=press=hover=null;draw()}
svg.addEventListener("pointerup",release);svg.addEventListener("pointercancel",release);
/* VDRW 1.2.0: a tap on a sign of the Astro ring (step 6, North) shows its line in the panel. Nothing in the drawing changes and nothing is saved. */
svg.addEventListener("click",e=>{const t=e.target.closest&&e.target.closest("[data-astro]");if(!t||stepNo!==5)return;astroPick=+t.dataset.astro;draw()});
svg.addEventListener("wheel",e=>{e.preventDefault();if(flat())zoom(e.deltaY<0?1.15:1/1.15,at(e))},{passive:false});
function zoom(f,c){const h=view.w*svg.clientHeight/svg.clientWidth;c||={x:view.x+view.w/2,y:view.y+h/2};const w=Math.min(8000,Math.max(120,view.w/f)),r=w/view.w;view={x:c.x-(c.x-view.x)*r,y:c.y-(c.y-view.y)*r,w};draw()}
function fit(){
 const xs=P().nodes.map(n=>n.x).concat(D.items.map(i=>i.x)),ys=P().nodes.map(n=>n.y).concat(D.items.map(i=>i.y));if(D.photo){xs.push(0,D.photo.w);ys.push(0,D.photo.h)}
 if(!xs.length){view={x:-40,y:-40,w:Math.max(500,svg.clientWidth)};return draw()}
 const a=Math.min(...xs),b=Math.max(...xs),c=Math.min(...ys),d=Math.max(...ys),asp=svg.clientWidth/svg.clientHeight,w=Math.max(b-a,(d-c)*asp,100)*1.2;view={x:(a+b)/2-w/2,y:(c+d)/2-w/asp/2,w};draw()}
/* the tool bar can change the board's height, so draw first and then fit */
function go(n){document.activeElement?.blur();editing=false;etool="move";stepNo=Math.max(0,Math.min(9,n));tool=stepNo===2?"name":"wall";start=hover=ask=sel=placing=null;if(stepNo===1&&D.wallsSuggested)tool="move";if(stepNo===5&&typeof applyCompass==="function")applyCompass();draw();fit();if(tracing())Flow.enter()}
const setNorth=v=>{if(roBlock())return;if(photoBusy){toast(BUSY_MSG);return}transactNow("This change",()=>{D.mapped=false;D.north=Math.round(((+v%360)+360)%360*10)/10%360});document.querySelectorAll("[data-north]").forEach(x=>{if(x!==document.activeElement)x.value=D.north});draw()};

document.addEventListener("click",async e=>{
 const t=e.target.closest("button");if(!t)return;const d=t.dataset,it=sel?.t==="item"&&D.items.find(x=>x.id===sel.id);
 if(t.id==="back")tracing()?Flow.back():go(stepNo-1);else if(t.id==="next")tracing()?Flow.next():go(stepNo+1);else if(d.go!==undefined)go(+d.go);
 else if(t.id==="undo")tracing()?Flow.undo():travel(past,future);else if(t.id==="redo")travel(future,past);
 else if(t.id==="zin")zoom(1.3);else if(t.id==="zout")zoom(1/1.3);else if(t.id==="fit")fit();
 else if(d.floor){openRoom=0;centreNotice=false;switchFloor(d.floor)}
 else if(d.photoroom!==undefined){openRoom=+d.photoroom;draw();$("#side").scrollTop=0}
 else if(d.addfloor!==undefined)addFloor(d.addfloor==="copy");
 else if("delfloor" in d)await removeFloor();
 else if(d.scope){if(roBlock())return;if(photoBusy){toast(BUSY_MSG);return}transactNow("This change",()=>{D.scope=d.scope});draw()}
 else if(d.tool){tool=d.tool;start=ask=sel=null;draw()}
 else if(d.group){group=d.group;placing=sel=null;draw()}
 else if(d.place){placing=placing===d.place?null:d.place;sel=null;draw();if(placing)toast("Now tap the plan to place it")}
 else if("own" in d){const room=ask.room,name=$("#own").value.trim();ask=null;change(()=>E.setName(P(),room,name))}
 else if(d.name!==undefined){const room=ask.room;ask=null;change(()=>E.setName(P(),room,d.name))}
 else if("real" in d){const box=$("#real"),v=box.value===box.defaultValue?ask.len/D.perFt:Reader.parseLength(box.value);/* an untouched box keeps the exact length */if(!(v>=.5&&v<=2000)){toast("Type a length from 0.5 to 2000 feet");return}const a=ask;ask=sel=null;change(()=>{D.perFt=a.len/v;D.measured=true})}
 else if("fitSize" in d){const v=checks(rooms()).map(x=>x.f.net/((x.p.a+.5)*(x.p.b+.5))).map(Math.sqrt).sort((a,b)=>a-b);if(v.length)change(()=>{D.perFt=v[v.length>>1];D.measured=true})}

 else if("main" in d&&typeof wallsLocked==="function"&&wallsLocked()){}/* VDRW 1.1.0: the main-door switch is protected with Before */
 else if("main" in d)change(()=>D.openings.forEach(o=>o.main=o.id===sel.id));
 else if("delop" in d&&typeof wallsLocked==="function"&&wallsLocked()){}/* VDRW 1.1.0: doors are protected with Before */
 else if("delop" in d)change(()=>{D.openings=D.openings.filter(o=>o.id!==sel.id);sel=null});
 else if(("turn" in d||"copy" in d||"del" in d)&&locked())toast("Before is protected. Choose Suggested.");
 else if("turn" in d)change(()=>it.rot=(it.rot+45)%360);
 else if("copy" in d)change(()=>{const n={...it,id:newId(),no:D.nextNo.o++,x:it.x+D.perFt,y:it.y+D.perFt};D.items.push(n);sel={t:"item",id:n.id}});
 else if("del" in d)change(()=>{D.items=D.items.filter(x=>x!==it);sel=null});
 else if("done" in d){sel=null;start=hover=placing=null;draw()}/* VDRW 1.1.0: Done also ends a wall chain, so the next tap does not continue it */
 else if("wallsok" in d)change(()=>{delete D.wallsSuggested});
 else if("autocentre" in d)change(()=>{delete D.centreAt;D.confirmed=false});
 else if("confirm" in d){if(roBlock())return;if(photoBusy){toast(BUSY_MSG);return}if(change(()=>D.confirmed=!D.confirmed))centreNotice=false;}/* VDRW 1.1.0: confirming ends the "Centre moved" note for good (round 29: only when the change was saved) */
 else if("mapped" in d){if(!D.mapped)applyCompass();if(!northGap())change(()=>{D.mapped=!D.mapped;D.northFloor=D.fid})}
 else if("manual" in d)go(1);/* VDRW 1.3.0: client details are asked at the Report step */
 else if("hidephoto" in d){showPhoto=!showPhoto;draw()}
 else if("delphoto" in d){if(roBlock())return;if(photoBusy){toast("One moment: the photos are being changed.");return}try{await photoStore.apply([{op:"delete",id:d.delphoto}])}catch(e){toast(e.userMessage||"The photo could not be deleted. Nothing was changed.")}draw()}
 else if("report" in d)report();else if("close" in d)$("#sheet").hidden=true;else if("print" in d)print();
 else if("download" in d&&photosBlocked)toast(DOWNLOAD_REFUSED);
 else if("download" in d&&!photosTrusted&&await photoStore.refresh().then(()=>false,()=>true))toast("The stored photos could not be read, so the drawing file would be missing them. Reload the page and try again.");
 else if("download" in d&&await photoStore.refresh().then(()=>false,()=>true))toast("The stored photos could not be read, so the drawing file would be missing them. Reload the page and try again.");
 else if("download" in d){const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify({drawing:D,photos})],{type:"application/json"}));a.download=(D.info.client||"my-home").replace(/[^\w-]+/g,"-")+".draw";a.click()}
 else if("new" in d||"startagain" in d){if(roBlock())return;if(photoBusy){toast("One moment: the photos are being changed.");return}if(dragging()){toast("Finish the move you are making first.");return}const typed=D.sample?D.info:null;/* details typed while on the sample stay */
  /* VD-02: the job on screen goes to "My clients" only after the person says yes, and the question says so */
  const job=typeof Clients!=="undefined"?Clients.take():null,oldCopy=damagedBlob!==null||backupKeys().length;
  if(!confirm(typed?leaveSampleQuestion():job?"Start a new drawing? The walls, doors, items, typed details and photos will be removed from the screen. A copy of this job stays in My clients on this phone, with the client details and photos, until you delete it there."+(oldCopy?" The kept copy of the unreadable saved drawing will be removed.":""):"Start a new drawing? The walls, doors, items, typed details and photos on this device will be removed"+(oldCopy?", and so will the kept copy of the unreadable saved drawing":"")+". Download first to keep them."))return;
  /* round 26: the stored photos are cleared, the drawing is replaced and saved as ONE transact: if the save fails, all of it goes back */
  const tok=busyOn(); const wasSyncing=!!(typeof Sync!=="undefined"&&Sync.code); /* round 27: Sync.stop() is not undone by a refused save, so the user is told to start it again */
  try{
   if(job&&!(await Clients.store(job))){toast("This phone could not keep the job, so nothing was cleared. Please download your drawing first.");return}
   const started=await transact("The new drawing",async()=>{
    await photoStore.apply([{op:"clear"}],{recover:true});
    D=fresh();if(typed)D.info=typed;forgetDrag();past=[];future=[];centreNotice=false;photoAt=new Map();
    try{if(typeof Sync!=="undefined"&&Sync.code)Sync.stop()}catch{}/* a synced device must not send the empty drawing to the other one: sync is stopped now that the drawing is replaced, before it is saved */
   });
   if(started){clearOutOfStep();deleteBackups()/* "New drawing" also deletes the kept copy of an unreadable saved drawing, but only after the new drawing was saved */}
   else if(wasSyncing)toast(($("#toast").textContent||"")+" Sync was paused for this change: start it again from its panel.");
  }finally{busyOff(tok)}
  go(0)}});
/* typing is kept at once */
document.addEventListener("input",e=>{const t=e.target,d=t.dataset;
 if(readOnly){toast(RO_MSG);return}
 if(photoBusy){toast("One moment: the photos are being changed, so this box is switched off for now.");return}
 if(d.info){transactNow("This change",()=>{D.info[d.info]=t.value;if(d.info==="ceiling")D.info.ceilingSet=true/* VD-08: the report prints a ceiling height only when somebody chose one */})}
 else if(d.comment){transactNow("This change",()=>{D.marks={...D.marks,[d.comment]:{...D.marks[d.comment],note:t.value}}})}
 else if(d.read!==undefined)takeReading(d.read,t.value);
 else if("declination" in d){transactNow("This change",()=>{D.info.declination=t.value});showCompass()}
 else if("astroPick" in d){astroPick=t.value===""?null:+t.value;const l=document.querySelector("#astroLine");if(l)l.textContent=astroText();else draw()}/* VDRW 1.2.0: keyboard route to a sign's line; nothing in the drawing changes */
 else if(d.northfrom!==undefined){transactNow("This change",()=>{D.northFrom=d.northfrom;D.mapped=false});if(d.northfrom==="compass")useCompass();t.blur();draw()/* a focused box stops the panel repainting */}
 /* VD-01: a direction typed or slid by hand is no longer a compass reading, so the report must not say it is */
 else if("north" in d&&t.value!==""){if(D.northFrom==="compass")transactNow("This change",()=>{D.northFrom="hand"});setNorth(t.value)}});
/* VDRW 1.1.0: a file is checked completely before anything on the device is touched */
const isNum=v=>typeof v==="number"&&Number.isFinite(v);
const RASTER=/^data:image\/(png|jpeg|jpg|webp|gif|bmp);base64,/i; /* no svg: a picture that can carry code is refused */
function photoOk(p){return !!p&&typeof p==="object"&&(typeof p.id==="string"&&p.id!==""||isNum(p.id))&&typeof p.src==="string"&&RASTER.test(p.src)
 &&typeof p.at==="string"&&p.at!==""&&p.at.length<=40&&(p.floor==null||typeof p.floor==="string"&&/^[\w-]{1,40}$/.test(p.floor))&&(p.stage==null||["before","suggested","after"].includes(p.stage))}
function planOk(p){return !!p&&typeof p==="object"&&Array.isArray(p.nodes)&&Array.isArray(p.walls)&&isNum(p.next)
 &&p.nodes.every(n=>n&&isNum(n.id)&&isNum(n.x)&&isNum(n.y))&&p.walls.every(w=>w&&isNum(w.id)&&w.a!==w.b&&p.nodes.some(n=>n.id===w.a)&&p.nodes.some(n=>n.id===w.b))}
const openingsOk=(a,p)=>Array.isArray(a)&&a.every(o=>o&&typeof o==="object"&&(o.type==="door"||o.type==="window")&&isNum(o.width)&&o.width>0&&o.width<=100&&isNum(o.height)&&o.height>0&&o.height<=100&&isNum(o.t)&&o.t>=0&&o.t<=1&&(o.wall===null||isNum(o.wall)&&p.walls.some(w=>w.id===o.wall)))
const itemsOk=a=>Array.isArray(a)&&a.every(i=>i&&typeof i==="object"&&typeof i.name==="string"&&isNum(i.x)&&isNum(i.y)&&isNum(i.l)&&isNum(i.w)&&isNum(i.rot)&&(i.face==null||Number.isInteger(i.face)&&i.face>=0&&i.face<=3))
const plainObj=o=>!!o&&typeof o==="object"&&!Array.isArray(o);
const listOk=a=>Array.isArray(a)&&a.every(v=>typeof v==="string"||isNum(v));
/* where the step by step tracing of a floor stands (see flow.js). A record that cannot be used is dropped; the drawing itself is kept. */
const pointsOk=l=>Array.isArray(l)&&l.every(p=>p&&isNum(p.x)&&isNum(p.y));
const flowOk=f=>plainObj(f)&&["corners","outer","open","stairs","lift","rooms","done"].includes(f.at)&&(f.corners==null||pointsOk(f.corners))&&(f.names==null||pointsOk(f.names)&&f.names.every(n=>typeof n.name==="string"))&&(f.outer==null||pointsOk(f.outer))&&(f.shapes==null||Array.isArray(f.shapes)&&f.shapes.every(s=>plainObj(s)&&typeof s.label==="string"&&typeof s.roofed==="boolean"&&pointsOk(s.pts)))&&(f.walls==null||typeof f.walls==="string")
 &&(f.at==="done"||(f.at==="corners"?!!f.corners:!!f.outer&&f.outer.length>2))&&(f.cov==null||Array.isArray(f.cov)&&f.cov.every(v=>typeof v==="string"));
/* why a drawing cannot be used, in plain words ("" when it can) */
function drawingProblem(d,pics,noRender){
 if(!plainObj(d)||d.v!==2)return "it is not a drawing file of this kind (it may be damaged, or made by a newer version)";
 if(!planOk(d.plan))return "its walls and corners do not fit together (a wall with the same corner at both ends, or a corner that is missing)";
 if(!openingsOk(d.openings,d.plan))return "a door or window is on a wall that does not exist, is placed outside its wall, or has a size that is not more than 0 and at most 100 feet";
 if(!itemsOk(d.items))return "an item has no place or size, or does not face one of the four sides";
 if(!plainObj(d.info)||!plainObj(d.nextNo)||!plainObj(d.leaveOut))return "the details of the drawing are not in the expected form";
 if(d.centreAt!=null&&!(isNum(d.centreAt.x)&&isNum(d.centreAt.y)))return "its centre point has no place";
 if(!isNum(d.perFt)||d.perFt<0.01||d.perFt>100000)return "the scale is out of range";
 if(!["client","house","expert","notes","type"].every(k=>typeof d.info[k]==="string")||!(d.info.date==null||typeof d.info.date==="string")||typeof d.info.floor!=="string")return "the About details are not text";
 if(!listOk(d.info.readings)||!listOk(d.info.readingsOut))return "the compass readings are not in the expected form";
 if(!["d","w","o"].every(k=>isNum(d.nextNo[k])))return "its numbering is not in the expected form";
 if(d.photo!=null&&!(typeof d.photo.src==="string"&&RASTER.test(d.photo.src)))return "the traced picture is not a plain picture";
 if(!Array.isArray(d.floors)||!d.floors.every(f=>plainObj(f)&&typeof f.floor==="string"&&f.floor!==""&&planOk(f.plan)&&openingsOk(f.openings,f.plan)&&itemsOk(f.items)))return "a floor has no name, or its drawing is not complete";
 try{E.rooms(d.plan);d.floors.forEach(f=>E.rooms(f.plan))}catch{return "its rooms cannot be worked out"}
 if(noRender)return "";
 return stepsRender(d,pics)?"":"a screen could not be built from it"}
const drawingOk=(d,pics)=>!drawingProblem(d,pics);
const refuse=reason=>Object.assign(new Error(reason),{userMessage:"This is not a Vastu Draw drawing this version can open: "+reason+". Nothing was changed."});
/* every script of the page must be there before a file is judged (typeof also sees const functions, which window[name] does not) */
const pageLoaded=()=>[typeof objectList,typeof photoPanel,typeof compassPanel,typeof stageBar,typeof floorBar,typeof anchorPanel,typeof scopeBar,typeof focusRoom,typeof tidyLabels,
 typeof editBar,typeof editPanel,typeof editTap,typeof editGrab,typeof editDrag,typeof editDrop,typeof editHandles,typeof editCheck,typeof showCentreNote,typeof wallsLocked,typeof openAbout,typeof aboutBanner,typeof aboutDate].every(t=>t==="function");
/* a dry run: build the side panel of every step for this drawing, as the screen would. Nothing is kept. */
function stepsRender(d,pics){const keep={D,stepNo,sel,ask,placing,photos};
 try{D=d;photos=pics||[];sel=ask=placing=null;for(let n=0;n<10;n++){stepNo=n;const r=rooms(),c=centre(r);panel(r,c)}return true}catch{return false}
 finally{D=keep.D;photos=keep.photos;stepNo=keep.stepNo;sel=keep.sel;ask=keep.ask;placing=keep.placing}}
async function openFile(f){
 if(readOnly)throw Object.assign(new Error("read-only"),{userMessage:RO_MSG});
 if(photoBusy)throw Object.assign(new Error("busy"),{userMessage:BUSY_MSG+" Try again."});
 if(dragging())throw Object.assign(new Error("dragging"),{userMessage:"Finish the move you are making first, then open the file."});
 const tok=busyOn();/* taken before the first wait (reading the file) and held to the very end */
 try{return await openFileInner(f)}finally{busyOff(tok)}}
/* a drawing as read from a file or from the saved copy, with the usual start values for fields that older drawings may lack (a wrong kind of value is refused later) */
function completeDrawing(raw){const next=normalize(raw),blank=fresh();
 for(const k of ["openings","items","nextNo","leaveOut"])if(next[k]==null)next[k]=blank[k];
 if(plainObj(next.nextNo))next.nextNo={...blank.nextNo,...next.nextNo};
 if(next.info==null)next.info=blank.info;else if(plainObj(next.info))next.info={...blank.info,...next.info};
 if(next.plan&&typeof next.plan==="object")next.plan.names=next.plan.names||[];
 for(const d of [next,...(Array.isArray(next.floors)?next.floors:[])])if(d&&d.flow!==undefined&&!flowOk(d.flow))delete d.flow;
 return next}
async function openFileInner(f){
 let x;try{x=JSON.parse(await f.text())}catch{throw refuse("it cannot be read as a drawing file (it may be damaged)")}
 if(!x||typeof x!=="object"||!x.drawing||typeof x.drawing!=="object")throw refuse("it has no drawing in it");
 const incoming=x.photos==null?[]:x.photos;
 if(!Array.isArray(incoming)||!incoming.every(photoOk))throw Object.assign(new Error("bad photo"),{userMessage:"A photo in this file is not a plain picture with a place (png, jpeg, webp, gif or bmp), so this is not a Vastu Draw drawing this version can open. Nothing was changed."});
 const next=completeDrawing(x.drawing);
 if(!pageLoaded())throw Object.assign(new Error("not loaded"),{userMessage:"The page did not finish loading. Reload it and try again. Nothing was changed."});/* a missing script is not a bad file */
 {const why=drawingProblem(next,incoming);if(why)throw refuse(why)}
 /* opening a drawing replaces everything, so it respects a protected Before and asks first when there is something to lose */
 if(wallsLockedQuiet()){toast(photosBlocked?"Before is protected, so this file cannot replace the drawing yet. Choose Suggested or press Allow changes, then open the file again.":BEFORE_MSG);return}
 /* the stored photos are read fresh from the database (not taken from memory); if that read fails, nothing is changed anywhere */
 let stored0;try{stored0=await photoStore.refresh()}catch(e){throw storageError(e)}
 /* anything that would be lost: this floor, other floors, the traced picture, the About details, stored photos */
 const info=D.info||{},hasInfo=["client","house","expert","notes","date"].some(k=>String(info[k]||"").trim());
 if((P().walls.length||D.items.length||D.floors.length||D.photo||hasInfo||stored0.length)&&!confirm("Open this drawing? The drawing now on this device will be replaced"+(stored0.length?", with its stored photos":"")+". Undo brings the previous drawing back"+(stored0.length?" with its photos":"")+". Download it first if you want a copy."))return;
 const before=snapshot();
 /* round 26: the photos, the drawing and its Undo list change together (transact): if the save fails, all of it goes back */
 const opened=await transact("This file",async()=>{
  try{await photoStore.apply(replaceOps(incoming),{recover:true})}catch(e){throw e.userMessage?e:storageError(e)}
  photoAt=new Map([[before,stored0]]);/* always recorded, even with no photos on either side, so Undo puts the old photo set back */
  D=next;forgetDrag();centreNotice=false;past=[before];future=[];
 });
 if(!opened)return;
 clearOutOfStep();/* a whole drawing with its own photos puts things right */
 try{draw()}catch{}toast("Drawing opened")}
/* if the panel was redrawn while the file picker was open, the old button still delivers its file */
document.addEventListener("click",e=>{const t=e.target;if(t.type==="file")t.onchange=ev=>{if(!t.isConnected)onChange(ev)}},true);
document.addEventListener("change",onChange);
async function onChange(e){const t=e.target,d=t.dataset,f=t.files?.[0];
 if(readOnly&&!("open" in d||"openwarn" in d||"upload" in d)){toast(RO_MSG);return}
 if("upload" in d){if(!f)return;t.value="";
  if(!/\.(draw|json)$/i.test(f.name))return PlanReader.open(f);
  try{await openFile(f)}catch(e){toast(e.userMessage||"This drawing file could not be opened because of an unexpected error. Nothing was changed.")}}
 else if(d.room!==undefined){const f=rooms()[+d.room],v=t.value;if(!f)return;if(v==="*"){t.blur();ask={room:f};draw()}else change(()=>E.setName(P(),f,v))}
 else if(d.pick!==undefined)change(()=>pickRoom(+d.pick,t.checked));
 else if("astroOn" in d){astroPick=null;const on=t.checked;transactNow("This change",()=>{D.astro=on});draw()}/* a saved setting: transactNow rolls it back if the save is refused */
 else if("zones16" in d){const on=t.checked;transactNow("This change",()=>{D.zones16=on});draw()}
 else if("chakraphoto" in d){chakraPhoto=t.checked;draw()}
 else if("roompages" in d)change(()=>D.roomPages=t.checked);
 else if("by" in d){t.blur();change(()=>D.buildingBy=t.value)}
 else if("anchor" in d){t.blur();change(()=>D.anchor=t.value?+t.value:null)}
 else if(d.colour){t.blur();if(t.value!=="*")setColour(d.colour,t.value,COLOURS[t.value])}
 else if(d.palette){t.blur();setColour(d.palette,Object.keys(COLOURS).find(n=>COLOURS[n]===t.value)||"",t.value)}
 else if(d.comment){transactNow("This note",()=>{})}
 else if(d.read!==undefined||"declination" in d)useCompass();
 else if("count" in d)change(()=>{D.leaveOut[d.count]=!t.checked;D.confirmed=false});
 else if(d.op&&typeof wallsLocked==="function"&&wallsLocked()){t.blur();draw()}
 else if(d.op){const v=+t.value,o=D.openings.find(x=>x.id===sel?.id);if(o&&!(v>0&&v<=100)){toast("Type a number up to 100");t.blur();draw()}else if(o)change(()=>o[d.op]=d.op==="t"?Math.min(.98,Math.max(.02,v/100)):v)}
 else if(d.item&&locked()){t.blur();toast("Before is protected. Choose Suggested.");draw()}
 else if(d.item){const it=D.items.find(x=>x.id===sel?.id),k=d.item;if(it)change(()=>{if(k==="face")it.face=t.value===""?null:+t.value;else if(k==="note"||k==="colour")it[k]=t.value;else if(+t.value>0&&+t.value<=200)it[k]=+t.value;else toast("Sizes must be more than 0 and up to 200 feet")})}
 else if(d.addphoto&&f){t.value="";await addPhoto(d.addphoto,f)}
 else if(("open" in d||"openwarn" in d)&&f){try{await openFile(f)}catch(e){toast(e.userMessage||"This file is not a Vastu Draw drawing this version can open (it may be damaged, or made by a newer version).")}}}
/* VDRW 1.1.0: save when the page is hidden or closed, so the last change is not lost on a phone */
/* a drag in progress is not saved half done: the plan as it was before the drag is kept */
const flush=()=>{if(readOnly||pendingForeign||foreignOnDisk())return;
 /* round 26: a drag in progress saves the plan as it was before the drag, through save() (same guard, same failure handling); the drag itself is kept */
 if(drag&&press?.moved&&!dragStale()){const cur=D;try{D=JSON.parse(drag.before);save()}finally{D=cur}}else save()};
addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")flush()});addEventListener("pagehide",flush);
/* a page brought back from the back/forward cache missed the storage events: look at the saved copy again */
addEventListener("pageshow",e=>{if(e.persisted&&!readOnly&&foreignOnDisk()){if(photoBusy)pendingForeign=true;else goReadOnly()}});
addEventListener("keydown",e=>{if(e.key==="Escape"){if(drag){if(!dragStale())D=JSON.parse(drag.before);drag=press=null}/* VDRW 1.1.0: Esc cancels a drag */start=hover=placing=null;draw()}});
/* an uploaded plan fills the open floor; the other floors stay */
function loadDrawing(data){if(roBlock())return;if(photoBusy){toast(BUSY_MSG);return}if(dragging()){toast("Finish the move you are making first.");return}if(wallsLocked())return;/* VDRW 1.1.0: a plan read from a picture does not replace a protected Before */const before=snapshot();Object.assign(data,{fid:D.fid,floors:D.floors,buildingBy:D.buildingBy,roomPages:D.roomPages});if(D.floors.length)data.north=D.north;D=data;forgetDrag();showPhoto=true;/* VDRW 1.1.0: opening a plan is not an edit of the old one */if(commit(before)){centreNotice=false;go(1);toast(D.flow?"Plan loaded. Now mark the corners of the outer wall.":"Plan loaded. Trace the walls, then check sizes in step 3.")}}
new ResizeObserver(()=>draw()).observe(svg);
try{const s=localStorage.getItem(KEY);if(s){let x=null,next=null,why="";try{x=JSON.parse(s)}catch{}
 if(x&&x.v===2){try{next=completeDrawing(x);why=drawingProblem(next,[],true)}catch{why="unreadable"}}
 if(x&&x.v===2&&!why){D=next;bootRaw=s}
 else{damagedBlob=s;pristineText=JSON.stringify(D);toast(x&&x.v!==2&&x.v!==undefined?"The saved drawing was made by a version this page does not understand, so it was not opened. A new drawing is shown; the saved copy is kept on this device and is not overwritten until you change something (and then another copy is kept first). The yellow bar lets you download or delete it.":"The saved drawing is damaged, so it was not opened. A new drawing is shown; the saved copy is kept on this device and is not overwritten until you change something (and then another copy is kept first). The yellow bar lets you download or delete it.")}}}catch{toast("The saved drawing could not be opened")}
go(0);
showPhotoWarn();/* if photos were left out of step last time, say so now */
showBackupWarn();
metaGet().then(on=>{if(on&&!photosBlocked){photosBlocked=true;showPhotoWarn()}});
/* once every script is loaded, the saved drawing gets the same full check that Open uses (including building every screen from it); if it fails it is treated as damaged, exactly like at start-up */
addEventListener("load",()=>{if(bootRaw===null)return;let bad=false;try{bad=!stepsRender(D,[])}catch{bad=true}
 if(bad){damagedBlob=bootRaw;D=fresh();pristineText=JSON.stringify(D);toast("The saved drawing could not be shown, so it was not opened. A new drawing is shown; the saved copy is kept on this device and is not overwritten until you change something (and then another copy is kept first). The yellow bar lets you download or delete it.");showBackupWarn();draw()}bootRaw=null});
loadPhotos().then(draw);
