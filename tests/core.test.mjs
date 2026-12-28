import test from 'node:test';
import assert from 'node:assert/strict';
import nodemailer from 'nodemailer';
import {parseJobPost,streak,dayKey,previousDay} from '../src/jobParser.js';
import {buildEmail,mailOptions,validateDraft,defaultProfile,emailOk,fingerprint} from '../mail.mjs';
test('extract labelled fields and emails without inventing facts',()=>{
 const x=parseJobPost('Company: Sample Tech\nRole: Junior React Developer\nLocation: Kochi\nQualification: BCA pursuing accepted\nSkills: React, REST API, Git\nEmail: careers@example.com\nCC: recruiter@example.com\nStipend: ₹15,000');
 assert.equal(x.company,'Sample Tech');assert.equal(x.role,'Junior React Developer');assert.equal(x.location,'Kochi');assert.deepEqual(x.emails,['careers@example.com','recruiter@example.com']);assert.match(x.requirements,/BCA/);assert.match(x.pay,/15,000/);
 assert.equal(parseJobPost('We have an opportunity; DM me').company,'');
});
test('streak ignores plans and counts consecutive real practice',()=>{
 const today=dayKey(),y=previousDay(today),z=previousDay(y),w=previousDay(z);
 const result=streak({[today]:{plan:'Study later'},[y]:{react:45},[z]:{dsa:1},[w]:{plan:'Study'}});
 assert.deepEqual(result,{current:2,longest:2,days:2});
});
test('application HTML has real table, safe user text, exact subject and PDF attachment',async()=>{
 const profile={...defaultProfile,name:'Test Candidate',projectName:'Demo Project',projectUrl:'https://example.com/project',email:'candidate@example.com'};
 const d={company:'Sample Tech',role:'Junior React Developer',to:'career@example.com',subject:'Application for Junior React Developer | Test Candidate',greeting:'Hi team,',intro:'I built a <safe> feature.',closing:'Thank you.',skills:'React, JavaScript'};
 const cv={id:'test',name:'test-cv.pdf',data:Buffer.from('%PDF-1.4\nfixture').toString('base64')};
 validateDraft(d,cv,profile);assert(emailOk(d.to));assert(!emailOk('a@example.com,b@example.com'));assert(!emailOk('a@example.com\r\nBcc: b@example.com'));
 const m=buildEmail(d,profile);assert.match(m.html,/<table/);assert.match(m.html,/&lt;safe&gt;/);assert.match(m.html,/Experience/);assert(!/Gender/.test(m.html));assert.match(m.html,/https:\/\/example.com\/project/);
 const transport=nodemailer.createTransport({streamTransport:true,buffer:true,newline:'unix'});
 const compiled=await transport.sendMail(mailOptions(d,cv,profile,'candidate@example.com'));
 const mime=compiled.message.toString();assert.match(mime,/Content-Type: application\/pdf/);assert.match(mime,/test-cv.pdf/);assert.match(mime,/Subject: Application for Junior React Developer/);
 assert.equal(fingerprint(d,cv),fingerprint({...d},cv));
 assert.throws(()=>validateDraft({...d,to:'bad addy'},cv,profile),/recipient/);
 assert.throws(()=>validateDraft({...d,subject:'wrong'},cv,profile),/exact role/);
});
