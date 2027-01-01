import { NextResponse } from 'next/server';
import { createHash, randomBytes } from 'node:crypto';
import { db } from '@/lib/server';
export const runtime='nodejs';
export async function POST(req:Request){
 let b:any; try{b=await req.json()}catch{return NextResponse.json({error:'JSON tidak valid'},{status:400})}
 const code=typeof b.code==='string'?b.code.trim():''; const name=typeof b.name==='string'?b.name.trim().slice(0,80):''; const platform=typeof b.platform==='string'?b.platform.slice(0,40):'Android';
 if(!/^\d{6}$/.test(code)||!name) return NextResponse.json({error:'Kode 6 digit dan nama device wajib diisi'},{status:400});
 const hash=createHash('sha256').update(code).digest('hex');
 const consumed:any=await db<any>('rpc/consume_wifi_agent_pairing_code',{method:'POST',body:JSON.stringify({p_code_hash:hash})});
 const pairingId=consumed; if(!pairingId) return NextResponse.json({error:'Kode salah, kedaluwarsa, atau sudah dipakai'},{status:400});
 const agentId=`agent_${randomBytes(9).toString('hex')}`; const token=randomBytes(32).toString('base64url'); const tokenHash=createHash('sha256').update(token).digest('hex');
 await db('wifi_agents',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({agent_id:agentId,name,platform,token_hash:tokenHash,approved:false,online:false,created_at:new Date().toISOString(),updated_at:new Date().toISOString()})});
 return NextResponse.json({ok:true,agentId,agentToken:token,approved:false,message:'Menunggu persetujuan admin'});
}
