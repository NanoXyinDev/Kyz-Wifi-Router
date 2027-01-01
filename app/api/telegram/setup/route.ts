import { NextResponse } from 'next/server';
import { config, configured, safeEqual, telegram } from '@/lib/server';
export const runtime='nodejs';
export async function POST(req:Request){
 const auth=req.headers.get('authorization')||''; const missing=configured();
 if(!process.env.CRON_SECRET || !safeEqual(auth,`Bearer ${process.env.CRON_SECRET}`)) return NextResponse.json({error:'Unauthorized'}, {status:401});
 if(missing.length) return NextResponse.json({error:'Missing environment variables',missing}, {status:400});
 const url=`${config.appUrl}/api/telegram/webhook`;
 try { const result=await telegram('setWebhook',{url,secret_token:config.telegramSecret,allowed_updates:['message','callback_query'],drop_pending_updates:false}); return NextResponse.json({ok:true,url,result}); }
 catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Telegram setup failed'},{status:502});}
}
