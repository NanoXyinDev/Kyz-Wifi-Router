import { NextResponse } from 'next/server'; import { authorizedAgent, db } from '@/lib/server';
export const runtime='nodejs';
export async function GET(req:Request){ if(!authorizedAgent(req)) return NextResponse.json({error:'Unauthorized'},{status:401}); const rows=await db('wifi_commands?status=eq.queued&select=id,device_id,action,created_at&order=created_at.asc&limit=20'); return NextResponse.json({commands:rows}); }
