/**
 * 进程内配置缓存工具。
 *
 * 本模块**刻意不 import 任何东西**，这样：
 * - `src/lib/config.ts` 可以安全地 import 它；
 * - 各个存储实现（redis-base.db.ts / upstash.db.ts / d1.db.ts）也可以安全地
 *   import 它来在写回配置后主动失效缓存。
 *
 * 若把缓存状态放在 config.ts 内部，存储层就需要 import config.ts，
 * 而 config.ts 又 import 了 lib/db.ts -> 存储实现，会形成循环依赖。
 */

/** 缓存条目 */
interface CacheEntry {
  config: unknown;
  expiresAt: number;
}

let entry: CacheEntry | null = null;

/**
 * 读取进程内缓存，未命中或已过期时返回 null。
 *
 * TTL 只在写入时决定，读取方无需关心有效期。
 */
export function readConfigCache<T>(): T | null {
  if (entry) {
    if (entry.expiresAt > Date.now()) {
      return entry.config as T;
    }
    // 已过期：顺手清理，避免常驻引用旧配置对象
    entry = null;
  }
  return null;
}

/**
 * 写入进程内缓存。
 *
 * @param config 要缓存的配置对象
 * @param ttlMs 缓存有效期（毫秒）
 */
export function writeConfigCache<T>(config: T, ttlMs: number): void {
  entry = { config, expiresAt: Date.now() + ttlMs };
}

/**
 * 使进程内配置缓存失效。
 *
 * 存储层写回 admin:config 后必须调用，否则管理后台的改动在 TTL 内不生效。
 */
export function invalidateConfigCache(): void {
  entry = null;
}
