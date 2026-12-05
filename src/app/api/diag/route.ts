/* eslint-disable no-console */
import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const out: Record<string, unknown> = { env: {}, checks: {} };
  const names = ['UPSTASH_URL','UPSTASH_TOKEN','UPSTASH_REST_URL','UPSTASH_REST_TOKEN','NEXT_PUBLIC_STORAGE_TYPE','REDIS_URL','KVROCKS_URL'];
  for (const n of names) {
    const v = process.env[n];
    out.env[n] = v === undefined ? 'UNDEFINED' : (v === '' ? 'EMPTY' : ('SET(len=' + v.length + ')'));
  }
  const url = process.env.UPSTASH_URL || process.env.UPSTASH_REST_URL;
  const token = process.env.UPSTASH_TOKEN || process.env.UPSTASH_REST_TOKEN;
  const checks: any = out.checks;
  if (url) {
    try {
      const u = new URL(url);
      const t0 = Date.now();
      const res = await fetch(u.toString(), {
        headers: token ? { Authorization: 'Bearer ' + token } : {},
        signal: AbortSignal.timeout(15000),
      });
      checks.upstashStatus = res.status;
      checks.upstashMs = Date.now() - t0;
      const txt = await res.text();
      checks.upstashBody = txt.slice(0, 300);
      checks.upstashHost = u.host;
    } catch (e: any) {
      checks.upstashError = String(e?.message || e);
      checks.upstashCause = String((e?.cause && e.cause.message) || e?.cause || '');
      checks.upstack = String(e?.stack || '').split('\n').slice(0, 10);
    }
  } else {
    checks.upstashError = 'no URL env';
  }
  return NextResponse.json(out);
}
