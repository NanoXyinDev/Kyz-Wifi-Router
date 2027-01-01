import { NextResponse } from 'next/server';
import { config, safeEqual, telegram } from '@/lib/server';
export const runtime='nodejs';
export async function GET(req:Request){ const expected=process.env.CRON_SECRET||''; if(!expected||!safeEqual(req.headers.get('authorization')||'',`Bearer ${expected}`)) return NextResponse.json({error:'Unauthorized'},{status:401}); try { const info=await telegram<{url?:string}>('getWebhookInfo',{}); return NextResponse.json({ok:true,webhook:info,expectedUrl:`${config.appUrl}/api/telegram/webhook`,matchesProject:info.url===`${config.appUrl}/api/telegram/webhook`}); } catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Status failed'},{status:502});}}
