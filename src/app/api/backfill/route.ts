import { NextRequest, NextResponse } from "next/server";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";

// A current estimate cannot establish what a restaurant charged in a past week.
export async function POST(request:NextRequest) {
  if(!isAuthorizedCronRequest(request))return NextResponse.json({error:"Unauthorized"},{status:401});
  return NextResponse.json({error:"Historical fills require dated menu evidence. No snapshots were written."},{status:409});
}
