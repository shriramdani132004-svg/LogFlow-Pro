import {services,levels,rng,generate,summary,filter,csv,score,percentile} from "./model.js";
const $=s=>document.querySelector(s);
const fmt=n=>Number(n).toLocaleString();
const time=t=>new Date(t).toLocaleTimeString("en-GB",{hour12:false});
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pages={overview:["Overview","System overview","Monitor application events, latency and model-detected anomalies in real time."],logs:["Log explorer","Live log explorer","Search, filter and inspect structured request events."],anomalies:["Anomalies","Anomaly intelligence","Inspect outliers produced by the fitted Isolation Forest and contextual rules."],services:["Service health","Service health","Compare traffic, response times and error rates across six services."],pipeline:["ETL pipeline","Data engineering pipeline","Understand the original LogFlow processing stages and data-quality checks."],model:["Model lab","Isolation Forest lab","Experiment with the actual fitted model and see its decision boundary."],about:["About","About LogFlow","A standalone reviewer demo for the Python/PostgreSQL log analytics project."]};
let forest;
try{const res=await fetch("./forest.json");if(!res.ok)throw Error("Model could not load");forest=await res.json()}catch(e){$("#mainview").textContent="Unable to load the model. Please serve this folder through an HTTP server and reload.";throw e}
let random,events=[],history=[],seq=0,generated=0,paused=false,incidentUntil=0,active="overview",query="",svc="all",lev="all",only=false,limit=12,selectedId=null,modelValues={latency:160,status:200,level:"INFO"};
function addBatch(t,number,scenario="normal"){
 const batch=Array.from({length:number},(_,i)=>generate(random,forest,++seq,t-i*12,scenario));
 events.push(...batch);generated+=batch.length;
 if(events.length>1200)events.splice(0,events.length-1200);
 const s=summary(batch);
 history.push({time:t,count:batch.length,p95:s.p95,errors:s.errors,anomalies:s.anomalies});
 if(history.length>48)history.shift();
}
function reset(){
 random=rng(73);events=[];history=[];seq=0;generated=0;incidentUntil=0;paused=false;
 const end=Date.now();for(let i=47;i>=0;i--)addBatch(end-i*1000,12+Math.floor(random()*10));
 query="";svc="all";lev="all";only=false;limit=12;$("#notice").hidden=true;
}
function kpi(label,value,sub,icon,kind=""){return `<article class="metric"><div class="metric-head"><span>${label}</span><span class="metric-icon">${icon}</span></div><strong class="value ${kind}">${value}</strong><small>${sub}</small></article>`}
function metrics(){
 const s=summary(events),b=history.at(-1),err=s.total?100*s.errors/s.total:0;
 return `<div class="metrics">${kpi("Events ingested",fmt(generated),`${fmt(s.total)} retained · ${paused?"paused":b.count+"/sec"}`,"≋","cyan")}${kpi("P95 response time",Math.round(s.p95)+" ms","Rolling event window","◷")}${kpi("Server error rate",err.toFixed(1)+"%",fmt(s.errors)+" HTTP 5xx in window","!","red")}${kpi("Model anomalies",fmt(s.anomalies),(s.total?100*s.anomalies/s.total:0).toFixed(1)+"% of retained events","◇")}</div>`
}
function serviceBars(){
 const rows=services.map(s=>({service:s,...summary(events.filter(e=>e.service===s))}));const max=Math.max(1,...rows.map(s=>s.total));
 return `<div class="service-list">${rows.map(s=>`<div class="service-row"><b>${s.service}</b><div class="bar"><i style="width:${s.total/max*100}%"></i></div><span class="num">${fmt(s.total)}</span></div>`).join("")}</div>`
}
function row(e){
 const cls=e.level.toLowerCase();return `<tr data-id="${e.id}" tabindex="0" aria-label="Inspect event ${e.id}"><td class="time">${time(e.time)}</td><td><span class="chip ${cls}">${e.level}</span></td><td class="service">${e.service}</td><td>${esc(e.endpoint)}</td><td class="${e.status>=500?"text-red":e.status>=400?"warn-text":"text-green"}">${e.status}</td><td>${e.latency.toLocaleString()} ms</td><td><span class="chip ${e.anomaly?"error":"info"}">${e.anomaly?"Outlier":"Normal"}</span></td></tr>`;
}
function table(data,cap=limit){return `<div class="table-wrap"><table><thead><tr><th>Time</th><th>Level</th><th>Service</th><th>Endpoint</th><th>HTTP</th><th>Latency</th><th>ML verdict</th></tr></thead><tbody>${data.length?data.slice(0,cap).map(row).join(""):"<tr><td colspan='7' class='empty'>No matching events</td></tr>"}</tbody></table></div><p class="tagline">Showing ${Math.min(cap,data.length)} of ${fmt(data.length)} matching events · Select a row to inspect details.</p>`}
function filtered(){return filter([...events].reverse(),query,svc,lev,only||active==="anomalies")}
function filterbar(){return `<div class="toolbar"><input id="search" type="search" placeholder="Search endpoint, service, status..." value="${esc(query)}" aria-label="Search events"/><select id="service" aria-label="Service filter"><option value="all">All services</option>${services.map(s=>`<option value="${s}" ${svc===s?"selected":""}>${s}</option>`).join("")}</select><select id="level" aria-label="Severity filter"><option value="all">All levels</option>${levels.map(l=>`<option value="${l}" ${lev===l?"selected":""}>${l}</option>`).join("")}</select><select id="limit" aria-label="Page size">${[12,30,60,120].map(n=>`<option ${limit===n?"selected":""}>${n}</option>`).join("")}</select><button class="btn" id="export">Export CSV</button></div>`}
function overview(){
 return `<div id="live-metrics">${metrics()}</div><div class="row-grid"><section class="panel"><div class="panel-header"><div><h2>Request throughput</h2><p>Rolling 48-second window · one-second resolution</p></div><span class="chip info">LIVE</span></div><canvas class="graph" id="traffic" aria-label="Requests and server errors over time" role="img"></canvas><div class="legend"><span><i style="background:#4ee1d5"></i>Requests/sec</span><span><i style="background:#ff758d"></i>5xx/sec</span></div></section><section class="panel"><div class="panel-header"><div><h2>Service distribution</h2><p>Retained event volume</p></div><span class="chip">6 SERVICES</span></div><div id="bars">${serviceBars()}</div></section></div><div class="row-grid"><section class="panel"><div class="panel-header"><div><h2>Latency trend</h2><p>95th percentile per generated batch</p></div><span class="chip">P95 · MS</span></div><canvas class="graph" id="latency" role="img" aria-label="P95 latency trend"></canvas><div class="legend"><span><i style="background:#53a8ff"></i>P95 latency</span></div></section><section class="panel"><div class="panel-header"><div><h2>Incident watch</h2><p>Latest model-detected outliers</p></div><button class="btn" data-page="anomalies">Inspect</button></div><div id="incidents">${incidentList()}</div></section></div><section class="panel"><div class="panel-header"><div><h2>Live event stream</h2><p>Inspect the newest structured application logs</p></div><button class="btn" data-page="logs">Explore logs</button></div><div id="rows">${table([...events].reverse(),8)}</div></section>`
}
function incidentList(){
 const data=[...events].reverse().filter(e=>e.anomaly).slice(0,4);
 if(!data.length)return '<p class="tagline">No outliers in the retained window.</p>';
 return data.map(e=>`<button data-id="${e.id}" class="incident-item" style="display:flex;width:100%;align-items:center;gap:10px;border:0;border-bottom:1px solid #26384c;background:transparent;color:#e0e9f6;padding:13px 0;text-align:left"><span class="chip error">◇</span><div style="flex:1;min-width:0"><b style="display:block;font-size:13px;overflow-wrap:anywhere">${esc(e.service)} · ${esc(e.message)}</b><small style="color:#8da1b9;font-size:11px">${time(e.time)} · ${e.latency} ms · score ${e.decision.toFixed(3)}</small></div></button>`).join("");
}
function charts(){
 if(active!=="overview")return;
 plot($("#traffic"),[{values:history.map(h=>h.count),color:"#4ee1d5"},{values:history.map(h=>h.errors),color:"#ff758d"}],false);
 plot($("#latency"),[{values:history.map(h=>h.p95),color:"#53a8ff"}],true);
}
function plot(canvas,series,ms){
 if(!canvas)return;
 const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
 const dpr=Math.min(devicePixelRatio||1,2);canvas.width=w*dpr;canvas.height=h*dpr;
 const ctx=canvas.getContext("2d");ctx.scale(dpr,dpr);
 const l=ms?52:37,r=10,top=12,bottom=25,gw=w-l-r,gh=h-top-bottom;
 const max=Math.max(ms?100:5,...series.flatMap(s=>s.values));
 const cap=Math.ceil(max/(ms?200:5))*(ms?200:5);
 ctx.font="11px system-ui";ctx.fillStyle="#8da1b9";ctx.textBaseline="middle";
 for(let i=0;i<=4;i++){const y=top+gh*i/4;ctx.strokeStyle="#26394e";ctx.beginPath();ctx.moveTo(l,y);ctx.lineTo(w-r,y);ctx.stroke();ctx.fillText(Math.round(cap*(1-i/4)).toString(),1,y)}
 ctx.textBaseline="alphabetic";const stamps=[0,Math.floor((history.length-1)/2),history.length-1];stamps.forEach((i,j)=>{const x=l+gw*i/Math.max(1,history.length-1);ctx.textAlign=j===0?"left":j===2?"right":"center";ctx.fillText(time(history[i].time),x,h-4)});ctx.textAlign="left";
 for(const s of series){const coords=s.values.map((v,i)=>[l+i*gw/Math.max(1,s.values.length-1),top+gh*(1-v/cap)]);const gradient=ctx.createLinearGradient(0,top,0,top+gh);gradient.addColorStop(0,s.color+"3a");gradient.addColorStop(1,s.color+"04");ctx.beginPath();coords.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.lineTo(coords.at(-1)[0],top+gh);ctx.lineTo(coords[0][0],top+gh);ctx.closePath();ctx.fillStyle=gradient;ctx.fill();ctx.beginPath();coords.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.strokeStyle=s.color;ctx.lineWidth=2;ctx.stroke();const last=coords.at(-1);ctx.fillStyle=s.color;ctx.beginPath();ctx.arc(last[0],last[1],3,0,Math.PI*2);ctx.fill()}
}
function serviceCards(){
 return services.map(s=>{const rows=events.filter(e=>e.service===s),a=summary(rows),rate=rows.length?a.errors/rows.length*100:0;return `<section class="panel service-card"><div class="panel-header"><h3>${s}</h3><span class="chip ${rate>=8?"error":"info"}">${rate>=8?"Elevated errors":"Monitoring"}</span></div><div class="service-stats"><div><small>Events</small><strong>${fmt(a.total)}</strong></div><div><small>P95 latency</small><strong>${Math.round(a.p95)} ms</strong></div><div><small>Server errors</small><strong>${rate.toFixed(1)}%</strong></div><div><small>ML outliers</small><strong>${a.anomalies}</strong></div></div><button class="btn" style="margin-top:14px" data-service="${s}">View logs</button></section>`}).join("")
}
function pipeline(){return `<section class="panel"><div class="panel-header"><div><h2>Log processing architecture</h2><p>Original Python pipeline · not executed by the public browser demo</p></div></div><div class="pipeline"><div class="stage"><h3>Ingest & parse</h3><strong>Python</strong><p>Pipe-delimited raw application logs → structured fields.</p></div><div class="stage"><h3>Validate & clean</h3><strong>Pandas</strong><p>Schema validation, duplicate removal and rejection reports.</p></div><div class="stage"><h3>Persist</h3><strong>Postgres</strong><p>Batch loading, idempotency and 13 operational SQL queries.</p></div><div class="stage"><h3>Analyze</h3><strong>ML</strong><p>Isolation Forest on features and rule signals, reports and dashboard.</p></div></div></section><section class="panel" style="margin-top:15px"><div class="panel-header"><div><h2>Structured event preview</h2><p>Latest synthetic record in the original log format</p></div></div><pre class="code" id="raw-preview">${esc(raw(events.at(-1)))}</pre><p class="tagline">Browser demo generates structured synthetic records directly; the local Python application handles the original ETL and database workflow.</p></section>`}
function raw(e){return `${new Date(e.time).toISOString().replace("T"," ").slice(0,23).replace(".",",")} | ${e.level} | API_REQUEST | service=${e.service} | endpoint=${e.endpoint} | method=${e.method} | status=${e.status} | response_time_ms=${e.latency}`}
function modelLab(){return `<section class="panel"><div class="panel-header"><div><h2>Model architecture</h2><p>Exported scikit-learn model · real browser-side tree inference</p></div><span class="chip info">FITTED</span></div><div class="model-grid"><div><span>Training samples</span><b>${fmt(forest.rows)}</b></div><div><span>Isolation trees</span><b>${forest.trees.length}</b></div><div><span>Contamination parameter</span><b>5%</b></div></div><p class="tagline">Trained on a reproducible synthetic baseline. Model inputs are log-transformed response time, HTTP status family, and log severity. Negative decision score indicates an outlier. This is not measured accuracy or a production security guarantee.</p></section><section class="panel" style="margin-top:16px"><div class="panel-header"><div><h2>Score a synthetic request</h2><p>Change features to inspect the decision function</p></div></div><div class="toolbar"><label>Latency (ms)<br><input id="lab-latency" type="number" min="0" max="60000" value="${modelValues.latency}"></label><label>HTTP status<br><select id="lab-status">${[200,201,400,404,429,500,502,503].map(s=>`<option value="${s}" ${s===modelValues.status?"selected":""}>${s}</option>`).join("")}</select></label><label>Severity<br><select id="lab-level">${levels.map(l=>`<option ${l===modelValues.level?"selected":""}>${l}</option>`).join("")}</select></label></div><div id="lab-output"></div></section>`}
function labScore(){const el=$("#lab-output");if(!el)return;const ms=Number($("#lab-latency").value);if(!Number.isFinite(ms)||ms<0||ms>60000||$("#lab-latency").value===""){el.textContent="Enter latency from 0 to 60,000 ms.";return}modelValues={latency:ms,status:Number($("#lab-status").value),level:$("#lab-level").value};const d=score(forest,modelValues);el.innerHTML=`<div class="model-grid"><div><span>Decision score</span><b style="color:${d<0?"#ff758d":"#4ee1d5"}">${d.toFixed(5)}</b></div><div><span>Verdict</span><b style="color:${d<0?"#ff758d":"#4ee1d5"}">${d<0?"Outlier":"Normal"}</b></div><div><span>Boundary</span><b>0.00000</b></div></div><p class="tagline">Scores are relative to the fitted synthetic baseline; they do not represent a probability.</p>`}
function about(){return `<section class="panel"><div class="panel-header"><div><h2>LogFlow · Observability control center</h2><p>Portfolio demonstration</p></div></div><p class="tagline">This public demo runs a synthetic request generator and performs real inference using 48 exported scikit-learn Isolation Forest trees. All telemetry is generated locally in your browser. No real operational systems or personal records are connected.</p><p class="tagline">The source project includes the original Python ETL pipeline, PostgreSQL schema, SQL analytics, batch model, reports and Streamlit dashboard. This browser workbench uses a separate three-feature model, trained on synthetic data, for reproducible live inference.</p><p class="tagline"><a href="https://github.com/shriramdani132004-svg/LogFlow" target="_blank" rel="noreferrer">Original GitHub repository</a></p></section>`}
function navigate(page){if(!pages[page])return;active=page;query="";svc="all";lev="all";only=false;limit=12;render();$("#sidebar").classList.remove("open");window.scrollTo({top:0,behavior:"instant"})}
function render(){
 const [crumb,title,sub]=pages[active];$("#crumb").textContent=crumb;$("#page-title").textContent=title;$("#page-sub").textContent=sub;
 document.querySelectorAll("#nav button[data-page]").forEach(b=>b.classList.toggle("selected",b.dataset.page===active));
 const target=$("#mainview");
 if(active==="overview")target.innerHTML=overview();
 else if(active==="logs"||active==="anomalies")target.innerHTML=`<div id="live-metrics">${metrics()}</div><section class="panel"><div class="panel-header"><div><h2>${active==="logs"?"Structured events":"Isolation Forest outliers"}</h2><p>${active==="logs"?"Newest first · retained buffer":"Negative model decision score · newest first"}</p></div><span class="chip info">SYNTHETIC</span></div>${filterbar()}<div id="rows">${table(filtered())}</div></section>`;
 else if(active==="services")target.innerHTML=`<div class="cards" id="services">${serviceCards()}</div>`;
 else if(active==="pipeline")target.innerHTML=pipeline();
 else if(active==="model"){target.innerHTML=modelLab();labScore()}
 else target.innerHTML=about();
 updateChrome();requestAnimationFrame(charts);
}
function updateChrome(){
 const s=summary(events);$("#anomaly-nav").textContent=s.anomalies;
 $("#clock").textContent=time(Date.now());$("#stream-status").textContent=paused?"PAUSED":"LIVE STREAM";$(".live-badge").classList.toggle("paused",paused);
 $("#pause").textContent=paused?"▶":"Ⅱ";$("#pause").setAttribute("aria-label",paused?"Resume stream":"Pause stream");
 const remaining=Math.max(0,Math.ceil((incidentUntil-Date.now())/1000));$("#spike").disabled=remaining>0;$("#spike").textContent=remaining>0?"Incident · "+remaining+"s":"Simulate incident";
 if(remaining){$("#notice").hidden=false;$("#notice").textContent="Synthetic payment-service incident active. Elevated latency and 5xx traffic may trigger model outliers."}
 else $("#notice").hidden=true;
}
function update(){
 updateChrome();
 if(paused)return;
 const metricsEl=$("#live-metrics");if(metricsEl)metricsEl.innerHTML=metrics();
 if(active==="overview"){$("#bars").innerHTML=serviceBars();$("#incidents").innerHTML=incidentList();$("#rows").innerHTML=table([...events].reverse(),8);charts()}
 if(active==="logs"||active==="anomalies")$("#rows").innerHTML=table(filtered());
 if(active==="services")$("#services").innerHTML=serviceCards();
 if(active==="pipeline")$("#raw-preview").textContent=raw(events.at(-1));
}
function detail(id){const e=events.find(x=>x.id===Number(id));if(!e)return;
 $("#detail-body").innerHTML=`<h2>Event #${e.id}</h2><p class="tagline">${esc(e.message)} · Synthetic request</p><div class="detail-grid">${Object.entries({"Timestamp":new Date(e.time).toISOString(),"Service":e.service,"Severity":e.level,"HTTP status":e.status,"Latency":e.latency+" ms","Model decision":e.decision.toFixed(6),"Model verdict":e.anomaly?"Outlier":"Normal","Endpoint":e.endpoint}).map(([k,v])=>`<div><small>${k}</small><b>${esc(v)}</b></div>`).join("")}</div><p class="tagline"><b>Signals:</b> ${e.reasons.length?e.reasons.map(esc).join(" · "):"No configured outlier signals."}</p><pre class="code">${esc(raw(e))}</pre>`;
 $("#detail").showModal();
}
function exportCSV(){const data=filtered();const link=document.createElement("a");link.href=URL.createObjectURL(new Blob([csv(data)],{type:"text/csv;charset=utf-8"}));link.download="logflow-events.csv";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)}
document.addEventListener("click",e=>{const page=e.target.closest("[data-page]");if(page){navigate(page.dataset.page);return}const service=e.target.closest("[data-service]");if(service){navigate("logs");svc=service.dataset.service;render();return}const row=e.target.closest("[data-id]");if(row){detail(row.dataset.id);return}if(e.target.id==="export")exportCSV()});
document.addEventListener("keydown",e=>{if(e.key==="Enter"&&e.target.matches("tr[data-id]"))detail(e.target.dataset.id)});
document.addEventListener("input",e=>{if(e.target.id==="search"){query=e.target.value;$("#rows").innerHTML=table(filtered())}if(e.target.id.startsWith("lab-"))labScore()});
document.addEventListener("change",e=>{if(e.target.id==="service")svc=e.target.value;else if(e.target.id==="level")lev=e.target.value;else if(e.target.id==="limit")limit=Number(e.target.value);else if(e.target.id.startsWith("lab-")){labScore();return}else return;if($("#rows"))$("#rows").innerHTML=table(filtered())});
$("#menu").onclick=()=>$("#sidebar").classList.toggle("open");
$("#pause").onclick=()=>{paused=!paused;updateChrome()};
$("#reset").onclick=()=>{reset();render()};
$("#spike").onclick=()=>{incidentUntil=Date.now()+20000;paused=false;updateChrome()};
$("#close-detail").onclick=()=>$("#detail").close();
window.addEventListener("resize",()=>requestAnimationFrame(charts));
reset();render();
setInterval(()=>{if(!paused){const t=Date.now();addBatch(t,12+Math.floor(random()*10),t<incidentUntil?"spike":"normal")}update()},1000);

if (["localhost","127.0.0.1"].includes(location.hostname)) {
  fetch("/api/health").then(r=>r.ok?r.json():null).then(data=>{
    if(data?.mode==="local in-memory ETL"){
      const link=document.createElement("a");link.className="btn";link.href="/workbench";link.textContent="Local ETL workbench";link.style.textDecoration="none";document.querySelector(".sidebar-bottom").prepend(link);
    }
  }).catch(()=>{});
}
