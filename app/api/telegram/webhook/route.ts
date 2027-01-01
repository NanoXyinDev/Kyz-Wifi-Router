import { NextResponse } from 'next/server';
import { config, db, ownerMessage, safeEqual, telegram, validTelegramSecret } from '@/lib/server';
export const runtime = 'nodejs';
export async function POST(req: Request) {
  if (!validTelegramSecret(req)) return NextResponse.json({error:'Unauthorized'}, {status:401});
  let update: any;
  try { update = await req.json(); } catch { return NextResponse.json({error:'Invalid JSON'}, {status:400}); }
  try {
    if (update.callback_query) {
      const q=update.callback_query; const [action,id]=String(q.data||'').split(':');
      if (String(q.from?.id) !== config.telegramOwnerId || !['allow','block'].includes(action) || !id) {
        await telegram('answerCallbackQuery',{callback_query_id:q.id,text:'Akses ditolak'}); return NextResponse.json({ok:true});
      }
      const rows:any[] = await db(`wifi_devices?id=eq.${encodeURIComponent(id)}&select=id,name,status`);
      const device=rows[0];
      if (!device || device.status!=='pending') {
        await telegram('answerCallbackQuery',{callback_query_id:q.id,text:'Permintaan sudah diproses atau kedaluwarsa'}); return NextResponse.json({ok:true});
      }
      const status=action==='allow'?'trusted':'block_requested';
      await db(`wifi_devices?id=eq.${encodeURIComponent(id)}&status=eq.pending`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({status,updated_at:new Date().toISOString()})});
      await db('wifi_commands',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({device_id:id,action,source:'telegram',status:'queued'})});
      await telegram('answerCallbackQuery',{callback_query_id:q.id,text:action==='allow'?'Perangkat diizinkan':'Permintaan blokir dikirim ke agent'});
      await telegram('editMessageReplyMarkup',{chat_id:q.message.chat.id,message_id:q.message.message_id,reply_markup:{inline_keyboard:[]}});
      await ownerMessage(`Keputusan ${action==='allow'?'ALLOW':'BLOCK'} disimpan untuk ${device.name}. Status router tetap menunggu konfirmasi agent.`);
      return NextResponse.json({ok:true});
    }
    const msg=update.message; if (!msg) return NextResponse.json({ok:true});
    if (String(msg.from?.id)!==config.telegramOwnerId) { if(msg.chat?.id) await telegram('sendMessage',{chat_id:msg.chat.id,text:'Bot ini hanya dapat digunakan owner.'}); return NextResponse.json({ok:true}); }
    const command=String(msg.text||'').trim().split(/\s+/)[0].split('@')[0].toLowerCase();
    if (command==='/start' || command==='/help') await telegram('sendMessage',{chat_id:msg.chat.id,text:'KYZ WiFi Manager PRO\n/status — status agent dan router\n/devices — daftar perangkat\n/pending — perangkat menunggu persetujuan'});
    else if(command==='/status') {
      const agents:any[]=await db('wifi_agent_state?select=*&order=updated_at.desc&limit=1'); const a=agents[0];
      await telegram('sendMessage',{chat_id:msg.chat.id,text:`Agent: ${a?.online?'Online':'Belum terhubung'}\nRouter: ${a?.router_status||'Belum diverifikasi'}\nTerakhir update: ${a?.updated_at||'—'}`});
    } else if(command==='/devices' || command==='/pending') {
      const filter=command==='/pending'?'&status=eq.pending':''; const rows:any[]=await db(`wifi_devices?select=id,name,ip,status&order=updated_at.desc&limit=30${filter}`);
      if(!rows.length) await telegram('sendMessage',{chat_id:msg.chat.id,text:'Belum ada perangkat pada database.'});
      for(const d of rows) await telegram('sendMessage',{chat_id:msg.chat.id,text:`${d.name}\nIP: ${d.ip||'—'}\nStatus: ${d.status}`,...(d.status==='pending'?{reply_markup:{inline_keyboard:[[{text:'Allow',callback_data:`allow:${d.id}`},{text:'Block',callback_data:`block:${d.id}`}]]}}:{})});
    } else await telegram('sendMessage',{chat_id:msg.chat.id,text:'Perintah tidak dikenal. Ketik /help.'});
    return NextResponse.json({ok:true});
  } catch (e) { console.error('telegram webhook failed', e); return NextResponse.json({ok:false}, {status:500}); }
}
