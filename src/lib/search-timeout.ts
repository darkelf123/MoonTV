/**
 * 服务端搜索超时参数解析。
 *
 * 前端有两种传参方式（单位不同，必须严格区分）：
 * - `timeoutMs`：毫秒，例如 `800` 表示 800 毫秒。
 * - `timeout`：秒（历史行为），例如 `30` 表示 30 秒。
 *
 * 如果把旧的 `timeout=30` 当成毫秒解读，所有源都会立刻超时、搜索结果全空，
 * 所以这里必须按参数名区分，且 `timeoutMs` 优先。
 */

/** 服务端允许的最小超时（毫秒）。 */
export const MIN_SEARCH_TIMEOUT_MS = 100;

/** 服务端允许的最大超时（毫秒）。 */
export const MAX_SEARCH_TIMEOUT_MS = 120_000;

/**
 * 从查询参数解析搜索超时，返回毫秒数。
 *
 * @param timeoutMsParam `timeoutMs` 参数（毫秒）
 * @param timeoutParam `timeout` 参数（秒，历史兼容）
 * @returns 毫秒数；两个参数都缺失或非法时返回 undefined（由调用方走默认值）
 */
export function parseSearchTimeout(
  timeoutMsParam: string | null,
  timeoutParam: string | null
): number | undefined {
  if (timeoutMsParam !== null) {
    const parsed = parseInt(timeoutMsParam, 10);
    if (
      !isNaN(parsed) &&
      parsed >= MIN_SEARCH_TIMEOUT_MS &&
      parsed <= MAX_SEARCH_TIMEOUT_MS
    ) {
      return parsed;
    }
    // 毫秒值非法时继续尝试旧格式，而不是直接放弃
  }

  if (timeoutParam !== null) {
    const seconds = parseInt(timeoutParam, 10);
    if (!isNaN(seconds) && seconds >= 1 && seconds <= 120) {
      return seconds * 1000;
    }
  }

  return undefined;
}
