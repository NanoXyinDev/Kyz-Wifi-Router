import { NextResponse } from 'next/server';
import { authorizedAdminOrSession, db } from '@/lib/server';
export const runtime='nodejs';
export async function POST(req:Request){ if(!authorizedAdminOrSession(req)) return NextResponse.json({error:'Admin key tidak valid'},{status:401}); let b:any;try{b=await req.json()}catch{return NextResponse.json({error:'JSON tidak valid'},{status:400})}; if(typeof b.agentId!=='string')return NextResponse.json({error:'agentId wajib diisi'},{status:400}); await db(`wifi_agents?agent_id=eq.${encodeURIComponent(b.agentId)}`,{method:'DELETE'}); return NextResponse.json({ok:true}); }
