// Kaarya front end: upload+blur, processing, explanation.
const $=s=>document.querySelector(s);
let lang=localStorage.getItem("lang")||"en", result=null, base=null, rects=[], abort=null;
let checked=JSON.parse(localStorage.getItem("chk")||"{}");

/* ---------- language ---------- */
function drawLangs(){drawHeader("app",k=>{lang=k;speechSynthesis.cancel();applyText();});}
function applyText(){
  const t=T[lang];document.documentElement.lang=lang;drawLangs();
  $("#t-title").textContent=t.title;$("#pick").textContent=t.pick;$("#sample").textContent=t.sample;
  $("#t-pdf").textContent=t.pdf;$("#t-blur").textContent=t.blur;$("#undo").textContent=t.undo;
  $("#go").textContent=t.go;$("#t-priv").textContent=t.priv;$("#t-proc").textContent=t.proc;
  $("#cancel").textContent=t.cancel;$("#listen").textContent=t.listen;$("#again").textContent=t.again;
  $("#x-stepsH").textContent=t.stepsH;$("#x-docsH").textContent=t.docsH;$("#x-whereH").textContent=t.whereH;
  $("#x-disc").textContent=t.disc;
  if(result)renderExplanation();
}
function show(id){for(const s of ["upload","proc","exp"])$("#s-"+s).classList.toggle("hide",s!==id);window.scrollTo(0,0);}
function showErr(k){const e=$("#err");e.textContent=k?T[lang][k]:"";e.classList.toggle("hide",!k);}

/* ---------- PAGE 1: pick + on-device blur ---------- */
$("#pick").onclick=()=>$("#file").click();
$("#file").onchange=e=>{const f=e.target.files[0];if(f)loadImage(URL.createObjectURL(f));};
$("#sample").onclick=()=>loadImage("/sample-notice.jpg");  // put a fake notice image in public/
function loadImage(src){
  const im=new Image();
  im.onerror=()=>showErr("unread");
  im.onload=()=>{
    const sc=Math.min(1,1280/Math.max(im.width,im.height)), cv=$("#cv");
    cv.width=im.width*sc;cv.height=im.height*sc;
    base=im;rects=[];redraw();showErr(null);
    $("#editor").classList.remove("hide");$("#go").classList.remove("hide");
  };
  im.src=src;
}
function redraw(){
  const cv=$("#cv"),c=cv.getContext("2d");c.drawImage(base,0,0,cv.width,cv.height);
  c.fillStyle="#000";rects.forEach(r=>c.fillRect(...r));
}
let start=null;
const cv=$("#cv");
const pos=e=>{const b=cv.getBoundingClientRect();return[(e.clientX-b.left)*cv.width/b.width,(e.clientY-b.top)*cv.height/b.height];};
cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);start=pos(e);};
cv.onpointermove=e=>{if(!start)return;const[x,y]=pos(e);redraw();const c=cv.getContext("2d");
  c.fillStyle="rgba(0,0,0,.6)";c.fillRect(start[0],start[1],x-start[0],y-start[1]);};
cv.onpointerup=e=>{if(!start)return;const[x,y]=pos(e);
  rects.push([start[0],start[1],x-start[0],y-start[1]]);start=null;redraw();};
$("#undo").onclick=()=>{rects.pop();redraw();};

/* ---------- PAGE 2: processing ---------- */
function paintSteps(n){  // n = number of completed steps
  $("#steps").innerHTML=T[lang].st.map((s,i)=>
    `<div class="step ${i<n?"done2":i===n?"on2":""}">${i<n?"✓":i===n?"●":"○"} ${s}</div>`).join("");
}
$("#go").onclick=async()=>{
  show("proc");let n=0,timedOut=false;const t0=Date.now();paintSteps(0);
  const tick=setInterval(()=>{$("#elapsed").textContent="⏱ "+Math.round((Date.now()-t0)/1000)+"s";},1000);
  const timer=setInterval(()=>{if(n<3){n++;paintSteps(n);}},1800);
  abort=new AbortController();const kill=setTimeout(()=>{timedOut=true;abort.abort();},100000);
  try{
    const r=await fetch("/api/explain",{method:"POST",signal:abort.signal,
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({image:$("#cv").toDataURL("image/jpeg",0.8)})});
    const d=await r.json();clearInterval(timer);clearInterval(tick);clearTimeout(kill);
    if(!r.ok){show("upload");showErr(d.error==="busy"?"busy":"fail");if(d.detail)$("#err").textContent+="  ["+d.detail+"]";return;}
    if(d.status==="ok"){paintSteps(5);result=d;saveHist(d.service);await new Promise(r=>setTimeout(r,500));renderExplanation();show("exp");return;}
    show("upload");showErr(d.status==="unreadable"?"unread":"unsup");
  }catch(e){clearInterval(timer);clearInterval(tick);clearTimeout(kill);if(e.name==="AbortError"&&!timedOut)return;show("upload");showErr("fail");$("#err").textContent+=timedOut?"  [no answer after 100s: check the terminal and /api/test]":"  ["+(e.message||"network error")+"]";}
};
$("#cancel").onclick=()=>{abort&&abort.abort();show("upload");};

/* ---------- PAGE 3: explanation ---------- */
function renderExplanation(){
  const t=T[lang],s=result.service;
  $("#x-title").textContent=tx(s.name,lang);
  $("#x-sum").textContent=tx(result.summary,lang);
  $("#x-steps").innerHTML=s.steps.map(x=>`<li>${tx(x,lang)}</li>`).join("");
  $("#x-docs").innerHTML=s.docs.map(d=>
    `<label class="doc ${checked[d.id]?"done":""}"><input type="checkbox" data-id="${d.id}" ${checked[d.id]?"checked":""}><span>${tx(d,lang)}</span></label>`).join("");
  document.querySelectorAll("#x-docs input").forEach(i=>i.onchange=()=>{
    checked[i.dataset.id]=i.checked;localStorage.setItem("chk",JSON.stringify(checked));renderExplanation();});
  const done=s.docs.filter(d=>checked[d.id]).length,left=s.docs.length-done;
  // flags are computed from checklist state, never static text
  $("#x-flags").innerHTML=
    `<div class="note card">✓ ${t.ready}: ${done}/${s.docs.length}</div>`+
    (left?`<div class="warn card">⏱ ${t.need}: ${left} ${t.items}</div>`:"")+
    `<div class="bad card">⚠ ${tx(s.warning,lang)}</div>`;
  const o=s.office;
  $("#x-where").innerHTML=`<b>${o.name}</b><br>${o.address}<br>${o.hours||t.hours}<br><br><b>${t.fee}:</b> ${tx(s.fee,lang)}<br>
    <a href="${s.source}" target="_blank" rel="noopener">${t.src}</a>`;
}
$("#listen").onclick=()=>{
  const t=T[lang];if(speechSynthesis.speaking){speechSynthesis.cancel();$("#listen").textContent=t.listen;return;}
  const s=result.service;
  const text=[tx(s.name,lang),tx(result.summary,lang),...s.steps.map(x=>tx(x,lang)),...s.docs.map(d=>tx(d,lang))].join(". ");
  const u=new SpeechSynthesisUtterance(text);u.lang=VOICE[lang];u.rate=prefs().rate;
  const has=speechSynthesis.getVoices().some(v=>v.lang.replace("_","-").startsWith(lang));
  if(!has&&lang!=="en"){alert(t.voiceNo);return;}
  u.onend=()=>$("#listen").textContent=t.listen;$("#listen").textContent=t.stop;speechSynthesis.speak(u);
};
$("#again").onclick=()=>{result=null;base=null;$("#editor").classList.add("hide");$("#go").classList.add("hide");show("upload");};

applyText();
