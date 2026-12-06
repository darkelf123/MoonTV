import { NextRequest, NextResponse } from 'next/server';

import { getAuthInfoFromCookie } from '@/lib/auth';
import { getAvailableApiSites, getCacheTime } from '@/lib/config';
import { searchFromApiStream } from '@/lib/downstream';
import { parseSearchTimeout } from '@/lib/search-timeout';
import { SearchResult } from '@/lib/types';

export const dynamic = 'force-dynamic';

/**
 * 按 source + id 精确取一条视频的播放信息（剧集列表）。
 *
 * 用途：用户在搜索页点中某个结果后，播放页已经知道 source / id / title，
 * 没必要为了拿到 episodes 再把所有源重搜一遍（实测全量搜索要 11~14s，
 * 而单源搜索只需 1~3s）。
 *
 * 定位方式：只查指定的**那一个源**，再用 id 精确匹配。
 * 不做标题模糊匹配 —— 标题只用来向该源发起检索，
 * 最终以 id 为准，避免把同名的另一部片子当成用户点的那一条。
 *
 * 参数：
 * - source：必填，源 key
 * - id：必填，视频 id
 * - title：可选，用于向源发起检索（缺失时仍可尝试，源的检索需要关键词）
 * - timeoutMs：可选，单源检索超时（毫秒）
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const source = searchParams.get('source');
  const id = searchParams.get('id');
  const title = (searchParams.get('title') || '').trim();
  const timeout = parseSearchTimeout(
    searchParams.get('timeoutMs'),
    searchParams.get('timeout')
  );

  if (!source || !id) {
    return NextResponse.json(
      { error: '缺少必要参数' },
      { status: 400 }
    );
  }

  // 非 localstorage 模式要求登录，与其他搜索接口保持一致
  const storageType = process.env.NEXT_PUBLIC_STORAGE_TYPE || 'localstorage';
  let username: string | undefined;
  if (storageType !== 'localstorage') {
    const auth = getAuthInfoFromCookie(request);
    if (!auth || !auth.username) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    username = auth.username;
  }

  try {
    const apiSites = await getAvailableApiSites(username);
    const apiSite = apiSites.find((site) => site.key === source);
    if (!apiSite) {
      return NextResponse.json(
        { error: '无效的API来源' },
        { status: 404 }
      );
    }

    // 只检索这一个源，并在结果里按 id 精确匹配。
    // 源没有标题关键词时无法检索，直接返回未找到（不猜、不回退到别的条目）。
    if (!title) {
      return NextResponse.json(
        { error: '缺少标题，无法定位', result: null },
        { status: 404 }
      );
    }

    let matched: SearchResult | null = null;
    for await (const batch of searchFromApiStream(
      apiSite,
      title,
      true,
      timeout
    )) {
      const hit = batch.find((item) => String(item.id) === String(id));
      if (hit) {
        matched = hit;
        break;
      }
    }

    if (!matched) {
      const cacheTime = await getCacheTime();
      return NextResponse.json(
        { error: '未找到该条目', result: null },
        {
          status: 404,
          headers: {
            'Cache-Control': `public, max-age=${cacheTime}, s-maxage=${cacheTime}`,
          },
        }
      );
    }

    const cacheTime = await getCacheTime();
    return NextResponse.json(
      { result: matched },
      {
        headers: {
          'Cache-Control': `public, max-age=${cacheTime}, s-maxage=${cacheTime}`,
          'CDN-Cache-Control': `public, s-maxage=${cacheTime}`,
          'Vercel-CDN-Cache-Control': `public, s-maxage=${cacheTime}`,
          'Netlify-Vary': 'query',
        },
      }
    );
  } catch (error) {
    return NextResponse.json(
      { error: '获取播放信息失败', result: null },
      { status: 500 }
    );
  }
}
