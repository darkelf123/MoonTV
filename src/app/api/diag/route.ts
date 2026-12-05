/* eslint-disable no-console */
import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const out: Record<string, any> = { env: {}, checks: {} };
  const names = ['UPSTASH_URL','UPSTASH_TOKEN','UPSTASH_REST_URL','UPSTASH_REST_TOKEN','NEXT_PUBLIC_STORAGE_TYPE','REDIS_URL','KVROCKS_URL'];
  for (const n of names) {
    const v = process.env[n];
    out.env[n] = v === undefined ? 'UNDEFINED' : (v === '' ? 'EMPTY' : ('SET(len=' + v.length + ')'));
  }
  const url = process.env.UPSTASH_URL || process.env.UPSTASH_REST_URL;
  const token = process.env.UPSTASH_TOKEN || process.env.UPSTASH_REST_TOKEN;
  if (url) {
    try {
      const u = new URL(url);
      const t0 = Date.now();
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 12000);
      let res: any;
      try {
        res = await fetch(u.toString(), {
          headers: token ? { Authorization: 'Bearer ' + token } : {},
          signal: ctrl.signal,
        });
      } finally {
        clearTimeout(timer);
      }
      out.checks.upstashStatus = res.status;
      out.checks.upstashMs = Date.now() - t0;
      out.checks.upstashHost = u.host;
      const txt = await res.text();
      out.checks.upstashBody = txt.slice(0, 300);
    } catch (e: any) {
      out.checks.upstashError = String((e && e.message) || e);
      out.checks.upstashCause = String((e && e.cause && e.cause.message) || (e && e.cause) || '');
      out.checks.upstack = String((e && e.stack) || '').split('\n').slice(0, 10);
    }
  } else {
    out.checks.upstashError = 'no URL env';
  }
  return NextResponse.json(out);
}
