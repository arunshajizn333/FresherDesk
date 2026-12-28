import nodemailer from 'nodemailer';
import { createHash } from 'node:crypto';
export const MAX_PDF=5*1024*1024;
export const escapeHtml=(v='')=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const emailOk=v=>typeof v==='string' && v.length<=254 && /^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?)+$/i.test(v);
const url=(u)=>{try{const x=new URL(u);return x.protocol==='https:'?x.href:null}catch{return null}};
const link=(u,label)=>url(u)?`<a href="${escapeHtml(url(u))}">${escapeHtml(label)}</a>`:escapeHtml(label);
export const defaultProfile={name:'Your name',location:'Your location',experience:'Your genuine experience or training',skills:'JavaScript, HTML, CSS',availability:'Confirm your availability',projectName:'Your project',projectUrl:'',github:'',linkedin:'',email:'you@example.com',phone:'',education:'Your actual education and expected graduation',projectEvidence:'Describe a feature you built and can explain.',summary:'Aspiring developer focused on practical projects.'};
export const defaultTemplates=[
{id:'search',name:'Project-focused application',greeting:'Hi {{company}} team,',intro:"I'm applying for your {{role}} opening{{location}}. In {{project}}, {{evidence}}. I would be glad to discuss how my practical experience fits your requirements.",closing:"I've attached my résumé for your review. Thank you for considering my application."},
{id:'brief',name:'Short fresher application',greeting:'Dear Hiring Team,',intro:"I'm interested in the {{role}} opening{{location}}. My hands-on work on {{project}} includes {{evidence}}. I would welcome the opportunity to learn and contribute to your team.",closing:"Please find my résumé attached. Thank you for your time."}];
export function populate(t,form){
  const replace=s=>String(s||'').replace(/{{company}}/g,form.company.trim()).replace(/{{role}}/g,form.role.trim()).replace(/{{location}}/g,form.location?.trim()?' in '+form.location.trim():'').replace(/{{project}}/g,form.projectName||'my project').replace(/{{evidence}}/g,form.projectEvidence||'I practised the relevant skills');
  return {subject:'Application for '+form.role.trim()+' | '+(form.name||'Arun Shaji'),greeting:replace(t.greeting),intro:replace(t.intro),closing:replace(t.closing)};
}
export function buildEmail(d,p){
  const rows=[['Name',escapeHtml(p.name)],['Location',escapeHtml(p.location)],['Experience',escapeHtml(p.experience)],['Skills',escapeHtml(d.skills||p.skills)],['Availability',escapeHtml(p.availability)],['Portfolio',[[p.projectUrl,p.projectName+' repository'],[p.github,'GitHub'],[p.linkedin,'LinkedIn']].filter(([u])=>url(u)).map(([u,l])=>link(u,l)).join(' · ')||'Not provided'],['Contact',escapeHtml(p.email)+(p.phone?' · '+escapeHtml(p.phone):'')]];
  const td='style="border:1px solid #888;padding:8px;text-align:left"';
  const para=x=>`<p>${escapeHtml(x).replace(/\n/g,'<br>')}</p>`;
  const html=`<!doctype html><html><body style="font-family:Arial,sans-serif;font-size:14px">${para(d.greeting)}${para(d.intro)}<table style="border-collapse:collapse;border:1px solid #888"><thead><tr><th ${td}>Detail</th><th ${td}>Information</th></tr></thead><tbody>${rows.map(([k,v])=>`<tr><td ${td}>${k}</td><td ${td}>${v}</td></tr>`).join('')}</tbody></table>${para(d.closing)}<p>Regards,<br>${escapeHtml(p.name)}</p></body></html>`;
  const text=[d.greeting,d.intro,'Name: '+p.name,'Location: '+p.location,'Experience: '+p.experience,'Skills: '+(d.skills||p.skills),'Availability: '+p.availability,'Portfolio: '+[p.projectUrl,p.github,p.linkedin].filter(Boolean).join(' | '),'Contact: '+p.email+' | '+p.phone,d.closing,'Regards,\n'+p.name].join('\n\n');
  return {html,text};
}
export function cleanInput(v,max=200){if(typeof v!=='string')throw new Error('Invalid text');return v.trim().slice(0,max)}
export function validateDraft(d,cv,p){
  if(!emailOk(d.to))throw new Error('Enter one valid recipient email address.');
  for(const k of ['company','role','subject','greeting','intro','closing']) if(typeof d[k]!=='string'||!d[k].trim())throw new Error('Complete '+k+'.');
  if(d.subject.length>240||/[\r\n]/.test(d.subject))throw new Error('Subject is invalid.');
  if(d.subject!=='Application for '+d.role.trim()+' | '+p.name.trim())throw new Error('Use the exact role title in the subject.');
  if(d.intro.length>4000||d.closing.length>1500||d.greeting.length>300||(d.skills||'').length>1500)throw new Error('Draft is too long.');
  if(!cv||!cv.data||!cv.name.toLowerCase().endsWith('.pdf'))throw new Error('Select a PDF résumé.');
  if(/{{[^}]+}}|\[(?:company|role|location|hiring team|exact role title)\]/i.test([d.intro,d.greeting,d.closing].join(' ')))throw new Error('Remove template placeholders.');
  if(!emailOk(p.email))throw new Error('Your profile contact email is invalid.');
}
export function fingerprint(d,cv){return createHash('sha256').update(JSON.stringify([d.to.toLowerCase().trim(),d.company.toLowerCase().trim(),d.role.toLowerCase().trim(),d.subject,d.greeting,d.intro,d.closing,d.skills||'',cv.id])).digest('hex')}
export function gmailTransport(email,appPassword){return nodemailer.createTransport({host:'smtp.gmail.com',port:465,secure:true,auth:{user:email,pass:appPassword},connectionTimeout:12000,greetingTimeout:12000,socketTimeout:30000,disableFileAccess:true,disableUrlAccess:true,tls:{minVersion:'TLSv1.2',rejectUnauthorized:true}})}
export function mailOptions(d,cv,p,from){
 const mail=buildEmail(d,p);
 return {from:{name:p.name,address:from},to:d.to.trim(),subject:d.subject,html:mail.html,text:mail.text,attachments:[{filename:cv.name,content:Buffer.from(cv.data,'base64'),contentType:'application/pdf'}]};
}
