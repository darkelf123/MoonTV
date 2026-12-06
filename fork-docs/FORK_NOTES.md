# Fork 改动说明

本文记录这个 fork 相对上游 `stardm0/MoonTV` 的改动：做了什么、为什么做、
怎么实现的，以及实测效果。

**基线**：`stardm0/MoonTV` @ `main`
**改动范围**：搜索性能、配置读取、渐进式播放

---

## 目录

1. [搜索超时与配置缓存](#1-搜索超时与配置缓存)
2. [渐进式播放与精确直取](#2-渐进式播放与精确直取)
3. [配套的电视端客户端](#3-配套的电视端客户端)

---

## 1. 搜索超时与配置缓存

两个独立的性能问题，都直接影响搜索响应速度。

### 1.1 `getConfig()` 每次调用都要拉完整配置

在 redis / upstash / d1 模式下，`getConfig()` 每次调用都从存储后端拉取完整的
`admin:config`（约 21KB）。

问题在于**调用次数**：一次搜索会调用 `getConfig()` 约 **69 次**
（1 次路由 + 每个源翻页各 1 次）。实测 Layerbase 单次 GET 的 p50 是 **263ms**，
这意味着一次搜索要等几十次网络往返。

**解法**：进程内 TTL 缓存（30 秒），并在各存储实现写回 `admin:config` 后
主动失效，保证管理后台的改动仍能及时生效。

缓存状态放在独立的 `src/lib/config-cache.ts` 模块 —— 这样各存储实现可以
`import` 它，而不会形成 `config.ts` ↔ 存储实现的循环依赖。

> 注意：`getConfig()` 的 30 秒缓存**只对非 localstorage 的远端存储模式生效**。
> localstorage 模式下本来就没有网络往返，缓存没有意义。

### 1.2 搜索超时只能按秒配置

原先的超时参数只支持秒级粒度，无法表达「某源 300ms 没反应就放弃」。

**解法**：新增 `timeoutMs` 参数（毫秒），服务端 `timeoutMs` 优先于历史
`timeout`（秒）；两者都缺失时沿用 downstream 默认值。非法值回退到旧参数
而不是直接放弃。

**向后兼容处理**：旧格式 `requestTimeout` 继续按秒解释 —— 如果把它当毫秒解读，
老用户本地存的 `"30"` 会变成 30ms，所有源都会被判超时、搜索结果全空。
新值写入 `requestTimeoutMs`，同时同步更新 `requestTimeout` 以兼容旧版前端。

前端超时设置增加了「秒 / 毫秒」单位切换，默认 30 秒。

### 实测

在服务器所在的美国 iad1 节点上测得：

| 单源超时 | 命中保留率 |
|---|---|
| 300ms | 75% |
| 500ms | 92% |
| 800ms | 97% |

用户可以自行选择档位。

### 涉及文件

```
src/lib/config-cache.ts          🆕  进程内 TTL 缓存
src/lib/search-timeout.ts        🆕  统一的新旧超时解析
src/lib/config.ts                     走缓存的 getConfig()
src/lib/d1.db.ts / redis-base.db.ts / upstash.db.ts   写回后失效缓存
src/app/api/search/route.ts         使用统一超时解析
src/app/api/search/one/route.ts
src/app/api/search/suggestions/route.ts
src/app/search/page.tsx              毫秒/秒单位切换
src/components/SourceSelector.tsx    超时设置 UI
src/lib/utils.ts                     搜索流程配合
```

**测试**：`src/lib/__tests__/` 下 3 个新文件，共 19 个用例 ——
`config-cache.test.ts` (5)、`request-timeout.test.ts` (7)、`search-timeout.test.ts` (7)。

---

## 2. 渐进式播放与精确直取

### 问题

用户在搜索页点中某个结果后，播放页已经知道 `source` / `id` / `title`，
但**仍然要把所有源重搜一遍**才能拿到剧集列表。

实测差距：

| 方式 | 耗时 |
|---|---|
| 全量搜索（所有源） | 11–14s |
| 单源精确检索 | 1–3s |

### 解法：新增 `/api/play-target`

按 `source + id` **精确取一条视频**的播放信息（剧集列表）。

**定位方式**：只查指定的**那一个源**，再用 `id` 精确匹配。

> **不做标题模糊匹配** —— 标题只用来向该源发起检索，最终以 `id` 为准。
> 这样可以避免把同名的另一部片子当成用户点的那一条。

参数：

| 参数 | 必填 | 说明 |
|---|---|---|
| `source` | ✅ | 源 key |
| `id` | ✅ | 视频 id |
| `title` | | 用于向源发起检索（源的检索需要关键词） |
| `timeoutMs` | | 单源检索超时（毫秒） |

### 渐进式播放

播放流程改成：

1. **立即**用 `source + id` 取目标并开播（1–3s）
2. 后台继续探测其它源，测出更快的源时**提示**用户
3. 当前源失败时，**只尝试同标题的候选**，避免换到删减版 / 预告片 / 不同集数

> 严格一致还需要 `source + id + episode` 三元组或短期 selection token，
> 当前实现用「同标题 + 失败兜底」在体验和准确度之间取平衡。

### 缓存边界

不同接口的缓存策略是刻意区分的：

| 接口 | Cache-Control | 跨用户共享 |
|---|---|---|
| `/api/search` | `private, max-age=7200` | ❌ 否 |
| `/api/play-target` | `public, max-age=7200, s-maxage=7200` | ✅ 是 |
| `/api/searchhistory` | `public, must-revalidate, max-age=0` | ❌ 否 |

`/api/search` 保持 `private`，是因为它的响应包含高权限用户可见的源信息，
不能让低权限用户复用。`/api/play-target` 返回的是公开片源信息，可以共享。

Redis 里的搜索历史按用户名隔离（`u:<username>:sh`），历史、记录、收藏同样
按用户名隔离。

### 实测效果

| 场景 | 原始 → 优化后 | 降幅 |
|---|---:|---:|
| 全量重搜 → 精确直取 | `17.7s → 1.86s` | **89%**（约 9.5×） |
| 直取失败 → 同标题换源 | `28.5s → 5.0s` | **82%** |
| 搜索首屏 | `18.1s → 3.24s` | **82%** |
| 输入搜索词 → 开始播放 | `35.8s → 5.1s` | **86%** |

### 涉及文件

```
src/app/api/play-target/route.ts   🆕  精确直取端点
src/app/play/usePlayEngine.ts           渐进式播放与后台优选
```

---

## 3. 配套的电视端客户端

这个 fork 的服务端改动与一个自研的电视端客户端配套使用：

**[darkelf123/OrionTV](https://github.com/darkelf123/OrionTV)**

—— 基于 [orion-lib/OrionTV](https://github.com/orion-lib/OrionTV) 的个人定制版，
原生 Android TV / Apple TV 客户端。

### 两边的分工

| | MoonTV（本 fork） | OrionTV（电视端） |
|---|---|---|
| 角色 | 服务端 / 网页端 | Android TV / Apple TV 客户端 |
| 播放源排序 | 网页端实测速度并排序 | 客户端实测速度并排序 |
| 排序规则 | `速度 → 清晰度 → 延迟` | 同一套口径 |
| 播放记录 | Redis 按用户名存储 | 读写同一套 `/api/playrecords` |
| 历史 / 收藏 | 按用户名隔离 | 与网页端同步 |

### 依赖关系

OrionTV 通过标准 MoonTV API 与服务端通信：

| 端点 | 用途 | 状态 |
|---|---|---|
| `/api/search` | 搜索 | 上游已有，本 fork 做了超时与缓存优化 |
| `/api/search/one` | 单源精确搜索 | 上游已有 |
| `/api/detail` | 剧集详情 | 上游已有 |
| `/api/douban` | 豆瓣分类 | 上游已有 |
| `/api/playrecords` | 播放记录（多端同步） | 上游已有 |
| `/api/searchhistory` | 搜索历史 | 上游已有 |
| `/api/favorites` | 收藏 | 上游已有 |
| `/api/login` | 登录 | 上游已有 |
| `/api/server-config` | 服务端配置 | 上游已有 |
| `/api/tvbox` | TVBox 订阅 | 上游已有 |

**说明**：OrionTV 当前使用的是上游已有的标准端点，**不依赖**本 fork 新增的
`/api/play-target`。本 fork 的服务端优化（超时、配置缓存、渐进式播放）作用于
**网页端**；客户端的测速排序与直达播放则是客户端侧独立实现。

两边共享的是同一套**源排序口径**（速度 → 清晰度 → 延迟）和同一套
**播放记录存储**，所以在电视上看到的内容与网页端是一致的。

---

## 测试与验证

| 项 | 结果 |
|---|---|
| typecheck | ✅ 通过 |
| ESLint（改动文件） | ✅ 通过 |
| Jest | ✅ 7 suites / 66 tests 全通过 |
| Next.js build | ✅ 通过 |
| 生产部署 | ✅ Vercel Production 成功 |

---

## 提交历史

| 提交 | 内容 |
|---|---|
| `perf(search): cache admin config in-process + support millisecond search timeout` | 搜索超时与配置缓存 |
| `perf(play): start playback from the clicked source instead of re-searching all sources` | 精确直取与渐进式播放 |
