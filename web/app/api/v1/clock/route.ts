import { NextResponse } from 'next/server';

export async function GET() {
  const now = new Date();
  return NextResponse.json({
    server_time: now.toISOString(),
    unix_ms: now.getTime(),
  });
}
