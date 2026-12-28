export function parseJobPost(raw=''){
 const text=String(raw).slice(0,30000);
 const lines=text.split(/\r?\n/).map(s=>s.replace(/^\s*[•▪–-]\s*/,'').trim()).filter(Boolean);
 const emails=[...new Set((text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)||[]).map(x=>x.toLowerCase()))];
 function field(names) {
  const re=new RegExp('^(?:'+names.join('|')+')\\s*[:–-]\\s*(.{1,160})$','i');
  return lines.map(l=>l.match(re)?.[1]?.trim()).find(Boolean)||'';
 }
 let role=field(['job title','position','role','designation','opening','vacancy']);
 if(!role){const line=lines.find(l=>/\b(?:developer|engineer|intern|trainee|designer|analyst|tester|programmer)\b/i.test(l)&&l.length<=100&&!/@|\b(?:apply|experience|required|qualification|degree|salary|skills)\b/i.test(l));if(line)role=line.replace(/^(?:we(?:'re| are) hiring|hiring for|hiring|job opening)\s*[:–-]?\s*/i,'')}
 const company=field(['company','employer','organisation','organization','hiring company']);
 const location=field(['location','work location','based in','job location']);
 const requirements=lines.filter(l=>/\b(?:qualifications?|eligibility|degree|graduate|bca|btech|b\.tech|experience|years?|skills?|requirements?|must|preferred|javascript|react|angular|node\.js|typescript|next\.js|python|java|rest api|html|css|git|redux|testing|sql|mongodb|firebase|docker|communication|freshers?|students?)\b/i.test(l)&&!emails.some(e=>l.toLowerCase().includes(e))).slice(0,20);
 const pay=lines.filter(l=>/(?:salary|stipend|compensation|ctc|₹|\bINR\b|\bLPA\b)/i.test(l)).slice(0,3).join('\n');
 return {emails,role:role?.slice(0,160)||'',company,location,requirements:requirements.join('\n'),pay};
}
export const dayKey=(d=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
export function previousDay(key){let t=new Date(key+'T00:00:00Z');t.setUTCDate(t.getUTCDate()-1);return t.toISOString().slice(0,10)}
export function hasStudy(log){return ['nodeVideo','nodeCode','react','dsa','speaking','typing','words'].some(k=>Number(log?.[k])>0)}
export function streak(daily){
 const keys=Object.keys(daily||{}).filter(k=>hasStudy(daily[k])&&k<=dayKey()).sort();const set=new Set(keys);
 let current=0,p=dayKey();if(!set.has(p))p=previousDay(p);
 while(set.has(p)){current++;p=previousDay(p)}
 let longest=0,run=0,last='';for(const k of keys){run=previousDay(k)===last?run+1:1;longest=Math.max(longest,run);last=k}
 return {current,longest,days:keys.length};
}
