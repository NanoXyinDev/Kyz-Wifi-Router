import { NextResponse } from 'next/server';
import { createHash, randomInt } from 'node:crypto';
import { authorizedAdmin, db } from '@/lib/server';
export const runtime='nodejs';
export async function POST(req:Request){
 if(!authorizedAdmin(req)) return NextResponse.json({error:'Admin key tidak valid'},{status:401});
 let body:any={}; try{body=await req.json()}catch{}
 const code=String(randomInt(100000,1000000)); const expires=new Date(Date.now()+5*60*1000).toISOString();
 await db('wifi_agent_pairing_codes',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({code_hash:createHash('sha256').update(code).digest('hex'),expires_at:expires,used_at:null,created_at:new Date().toISOString(),label:typeof body.label==='string'?body.label.slice(0,80):null})});
 return NextResponse.json({ok:true,code,expiresAt:expires,expiresInSeconds:300});
}
