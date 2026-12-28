import {randomUUID} from 'node:crypto';
import {xmlEscape} from './twiml.js';
import {isCrisis} from './safety.js';

// Ephemeral, single-process demo. Fail closed on restart, disabled unless explicitly configured.
export function outreach(c,{now=Date.now,send=globalThis.fetch}={}){
  const {twilioAccountSid:sid,twilioAuthToken:token,twilioNumber:from,publicBaseUrl:base}=c;
  const enabled=Boolean(c.enableOutreach && sid && token && from && base.startsWith('https://') &&
    c.validateSignature && c.signatureMode==='enforce' && c.wsSignature==='enforce');
  const day=86400000, jobs=new Map(), receipts=new Map(), calls=new Map(), limits=new Map();
  const metrics={submitted:0,failed:0,completed:0};
  const ok=(to,kind)=>enabled && /^\+[1-9]\d{7,14}$/.test(to) && to!==from &&
    c.allowedOutbound.includes(to) && c.optIns[kind]?.includes(to);
  function bind(call,to){
    if(enabled && call && c.allowedOutbound.includes(to))calls.set(call,{to,expires:now()+2*3600000});
  }
  function queue(kind,to,at,text='',lang='en',call=''){
    const key=kind+':'+to;
    if(!ok(to,kind)||!Number.isFinite(at)||at<now()-1000||at>now()+7*day||
      typeof text!=='string'||text.length>160||isCrisis(text)||!['hi','en'].includes(lang))return false;
    if(['sms','gift','check'].includes(kind)&&!text.trim())return false;
    if(limits.has(key)||limits.size>=5||jobs.has(key))return false;
    limits.set(key,{expires:now()+day});
    jobs.set(key,{kind,to,at,text,lang,call,waiting:kind==='sms',expires:at+(kind==='sms'?7200000:900000)});
    return true;
  }
  function request(call,kind,text,lang){
    const s=calls.get(call);
    if(!s||s.expires<=now()||!['sms','check','medicine'].includes(kind))return false;
    return queue(kind,s.to,now()+(kind==='sms'?0:day),kind==='medicine'?'':text,lang,call);
  }
  function finish(call,forget=false){
    if(!call)return;
    calls.delete(call);
    for(const map of [jobs,receipts])for(const [key,j] of map)if(j.call===call){
      if(forget)map.delete(key);
      else if(j.waiting){j.waiting=false;j.at=now();j.expires=now()+900000;}
    }
  }
  function cancel(to){
    for(const map of [jobs,receipts])for(const [key,j] of map)if(j.to===to)map.delete(key);
  }
  const wrap=x=>'<Response>'+x+'<Hangup/></Response>';
  const say=(lang,text)=>'<Say language="'+(lang==='hi'?'hi-IN':'en-US')+'">'+xmlEscape(text)+'</Say>';
  const gate=(phase,id,speech)=>wrap('<Gather numDigits="1" action="'+xmlEscape(base+'/follow/'+phase+'/'+id)+'">'+speech+'</Gather>');
  function answer(id,phase,p){
    const j=receipts.get(id);
    if(!j||j.expires<=now()||p.To!==j.to||p.From!==from||!p.CallSid)return wrap('');
    if(phase==='open'&&!j.opened&&p.Digits==='1'){
      const hi=j.lang==='hi';
      j.opened=p.CallSid;
      if(j.kind==='check')return gate('result',id,say(j.lang,hi?'कल का वादा, '+j.text+' पूरा हुआ तो एक दबाएँ, नहीं तो दो।':'Your promise was '+j.text+'. Press one if done, two if not.'));
      receipts.delete(id);
      return wrap(say(j.lang,j.kind==='gift'?j.text:hi?'यह आपकी तय की हुई दवा की याद है।':'This is your requested medicine reminder.'));
    }
    if(phase==='result'&&j.kind==='check'&&j.opened===p.CallSid){
      receipts.delete(id);
      if(p.Digits==='1')metrics.completed++;
    }
    return wrap('');
  }
  async function tick(){
    for(const map of [limits,calls,jobs,receipts])for(const [k,v] of map)if(v.expires<=now())map.delete(k);
    for(const [key,j] of jobs){
      if(j.waiting||j.at>now())continue;
      jobs.delete(key);
      if(!ok(j.to,j.kind))continue;
      const sms=j.kind==='sms', id=randomUUID();
      const body=new URLSearchParams({To:j.to,From:from});
      if(sms)body.set('Body','Humsafar: '+j.text);
      else {
        body.set('TimeLimit','180');
        if(j.kind==='missed')body.set('Url',base+'/voice');
        else {
          receipts.set(id,{...j,expires:now()+300000});
          body.set('Twiml',gate('open',id,say(j.lang,j.lang==='hi'?'हमसफ़र से ए आई राही। संदेश सुनने के लिए एक दबाएँ।':'Raahi, an AI from Humsafar. Press one for your message.')));
        }
      }
      try{
        const r=await send('https://api.twilio.com/2010-04-01/Accounts/'+sid+'/'+(sms?'Messages':'Calls')+'.json',{
          method:'POST',body,signal:AbortSignal.timeout(7000),headers:{authorization:'Basic '+Buffer.from(sid+':'+token).toString('base64')}});
        if(!r.ok)throw Error();
        metrics.submitted++;
      }catch{receipts.delete(id);metrics.failed++;}
    }
  }
  return {enabled,bind,request,queue,finish,tick,answer,metrics,cancel};
}
