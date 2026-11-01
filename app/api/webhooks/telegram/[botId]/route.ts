import crypto from "crypto";
import { NextResponse } from "next/server";

import prisma from "@/lib/prisma";
import { webhookRateLimit } from "@/lib/ratelimit";
import { readClientIp } from "@/lib/security/client-ip";
import { handleTelegramUpdate, type TelegramUpdate } from "@/lib/telegram-webhook";

function secureEqual(left: string, right: string) {
  const a = Buffer.from(left); const b = Buffer.from(right);
  return a.length === b.length && crypto.timingSafeEqual(a,b);
}

export async function POST(request:Request,{params}:{params:Promise<{botId:string}>}){
 const {botId}=await params; const length=Number(request.headers.get("content-length")??0); if(Number.isFinite(length)&&length>1_048_576)return NextResponse.json({ok:false},{status:413});
 const ip=readClientIp(request.headers,"unknown")??"unknown";const rate=await webhookRateLimit.limit(`telegram:${botId}:${ip}`);if(!rate.success)return NextResponse.json({ok:false},{status:429});
 const bot=await prisma.telegramBot.findUnique({where:{id:botId},select:{id:true,name:true,username:true,type:true,tokenEncrypted:true,webhookSecret:true,isActive:true,startMessage:true,autoReplyMessage:true,requireConfirmation:true,contactTargetGroupId:true,createdById:true}});if(!bot||!bot.isActive)return NextResponse.json({ok:true});
 const secret=request.headers.get("x-telegram-bot-api-secret-token")??"";if(!secret||!secureEqual(secret,bot.webhookSecret))return NextResponse.json({ok:false},{status:401});
 let update:TelegramUpdate;try{update=await request.json() as TelegramUpdate;}catch{return NextResponse.json({ok:false},{status:400});}
 if(typeof update!=="object"||update===null)return NextResponse.json({ok:false},{status:400});
 await handleTelegramUpdate(bot,update).catch(()=>undefined);return NextResponse.json({ok:true});
}
