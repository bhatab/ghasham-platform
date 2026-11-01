import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export async function GET(_:Request,{params}:{params:Promise<{serviceId:string}>}){const {serviceId}=await params;if(!/^[a-z0-9_-]{10,40}$/i.test(serviceId))return new NextResponse(null,{status:404});const service=await prisma.telegramUploadService.findUnique({where:{id:serviceId},select:{tutorialImagePath:true,isActive:true}});if(!service?.isActive||!service.tutorialImagePath)return new NextResponse(null,{status:404});for(const [ext,type] of [[".png","image/png"],[".jpg","image/jpeg"],[".webp","image/webp"]] as const){try{const data=await fs.readFile(path.join(process.cwd(),"storage","telegram-tutorials",`${serviceId}${ext}`));return new NextResponse(data,{headers:{"content-type":type,"cache-control":"private, max-age=3600","x-content-type-options":"nosniff"}});}catch{}}return new NextResponse(null,{status:404});}
