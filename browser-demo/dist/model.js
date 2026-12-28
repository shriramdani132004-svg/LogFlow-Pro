export const services=["auth","orders","payments","users","inventory","notifications"];
export const levels=["DEBUG","INFO","WARN","ERROR"];
export const endpoint={auth:"/api/login",orders:"/api/orders",payments:"/api/payments/process",users:"/api/users/profile",inventory:"/api/inventory/check",notifications:"/api/notifications/send"};
export const mean=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:0;
export function percentile(a,p=.95){if(!a.length)return 0;const b=[...a].sort((a,b)=>a-b);const i=(b.length-1)*p;return b[Math.floor(i)]+(b[Math.ceil(i)]-b[Math.floor(i)])*(i%1)}
function c(n){return n<=1?0:n===2?1:2*(Math.log(n-1)+.5772156649015329)-2*(n-1)/n}
export function score(model,event){
 const x=[Math.fround(Math.log1p(event.latency)),event.status/100|0,levels.indexOf(event.level)];
 let paths=0;
 for(const tree of model.trees){let i=0,depth=0;while(tree[i][0]!==-1){const n=tree[i];i=x[n[2]]<=n[3]?n[0]:n[1];depth++}paths+=depth+c(tree[i][4])}
 return -Math.pow(2,-paths/(model.trees.length*c(model.max_samples)))-model.offset;
}
export function rng(seed=42){let n=seed>>>0;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296}}
export function generate(random,model,id,time,scenario="normal"){
 const index=Math.floor(random()*services.length),service=services[index];
 const rare=random()<.035 || (scenario==="spike" && service==="payments" && random()<.8);
 const latency=rare?Math.round(850+random()*3800):Math.round(Math.max(12,Math.exp(Math.log(80+index*12)+(random()+random()+random()-1.5)*.8)));
 const status=rare?[500,503,429,200][Math.floor(random()*4)]:random()<.04?404:random()<.13?201:200;
 const level=status>=500?"ERROR":status>=400||latency>800?"WARN":random()<.13?"DEBUG":"INFO";
 const event={id,time,service,latency,status,level,endpoint:endpoint[service],method:index%2===0?"POST":"GET",message:status>=500?"Upstream request failed":status===429?"Rate limit exceeded":status>=400?"Request not found":latency>800?"Slow upstream response":"Request completed"};
 event.decision=score(model,event);event.anomaly=event.decision<0;
 event.reasons=[event.anomaly?"Isolation Forest outlier":"",latency>800?"Latency above 800 ms":"",status>=500?"HTTP 5xx response":"",status===429?"Rate limit":"",level==="ERROR"?"Error severity":""].filter(Boolean);
 return event;
}
export function summary(events){
 return {total:events.length,errors:events.filter(e=>e.status>=500).length,anomalies:events.filter(e=>e.anomaly).length,p95:percentile(events.map(e=>e.latency)),mean:mean(events.map(e=>e.latency))};
}
export function filter(events,query="",service="all",level="all",anomalyOnly=false){
 const q=query.trim().toLowerCase();return events.filter(e=>(service==="all"||e.service===service)&&(level==="all"||e.level===level)&&(!anomalyOnly||e.anomaly)&&(!q||[e.id,e.service,e.endpoint,e.status,e.message,e.level].join(" ").toLowerCase().includes(q)));
}
export function csv(events){
 const escape=v=>'"'+String(v??"").replaceAll('"','""')+'"';
 return ["id,timestamp,service,level,status,latency_ms,anomaly,model_decision,endpoint",...events.map(e=>[e.id,new Date(e.time).toISOString(),e.service,e.level,e.status,e.latency,e.anomaly,e.decision.toFixed(6),e.endpoint].map(escape).join(","))].join("\n");
}
