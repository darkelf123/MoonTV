/* eslint-disable no-console */
import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const out: Record<string, unknown> = {
    ok: false,
    node: process.version,
    vercel: process.env.VERCEL,
    storageType: process.env.NEXT_PUBLIC_STORAGE_TYPE,
    hasPassword: !!process.env.PASSWORD,
    siteName: process.env.NEXT_PUBLIC_SITE_NAME,
  };
  try {
    const mod: any = await import('@/lib/config');
    const cfg = await mod.getConfig();
    out.ok = true;
    out.config = { siteName: cfg?.SiteConfig?.SiteName, storageType: cfg?.SiteConfig?.StorageType };
  } catch (e: any) {
    out.error = String(e?.message || e);
    out.stack = String(e?.stack || '').split('\n').slice(0, 12);
  }
  try {
    const db: any = await import('@/lib/db');
    out.getStorage = typeof db.getStorage === 'function';
    const s = db.getStorage();
    out.storageClass = s?.constructor?.name || String(s);
  } catch (e: any) {
    out.dbError = String(e?.message || e);
    out.dbStack = String(e?.stack || '').split('\n').slice(0, 12);
  }
  return NextResponse.json(out);
}
