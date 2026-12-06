import {
  MAX_SEARCH_TIMEOUT_MS,
  MIN_SEARCH_TIMEOUT_MS,
  parseSearchTimeout,
} from '../search-timeout';

describe('parseSearchTimeout', () => {
  it('timeoutMs 参数按毫秒解析', () => {
    expect(parseSearchTimeout('800', null)).toBe(800);
    expect(parseSearchTimeout('300', null)).toBe(300);
  });

  it('timeout 参数按秒解析（历史兼容）', () => {
    expect(parseSearchTimeout(null, '30')).toBe(30000);
    expect(parseSearchTimeout(null, '1')).toBe(1000);
  });

  it('timeoutMs 优先于 timeout', () => {
    expect(parseSearchTimeout('800', '30')).toBe(800);
  });

  it('timeoutMs 非法时回退到 timeout', () => {
    expect(parseSearchTimeout('30', '30')).toBe(30000);
    expect(parseSearchTimeout('abc', '5')).toBe(5000);
  });

  it('参数缺失时返回 undefined，交给调用方走默认值', () => {
    expect(parseSearchTimeout(null, null)).toBeUndefined();
  });

  it('参数全部非法时返回 undefined', () => {
    expect(parseSearchTimeout('abc', 'abc')).toBeUndefined();
    expect(parseSearchTimeout('0', '0')).toBeUndefined();
  });

  it('边界值处理', () => {
    expect(parseSearchTimeout(String(MIN_SEARCH_TIMEOUT_MS), null)).toBe(
      MIN_SEARCH_TIMEOUT_MS
    );
    expect(
      parseSearchTimeout(String(MIN_SEARCH_TIMEOUT_MS - 1), null)
    ).toBeUndefined();
    expect(parseSearchTimeout(String(MAX_SEARCH_TIMEOUT_MS), null)).toBe(
      MAX_SEARCH_TIMEOUT_MS
    );
    expect(
      parseSearchTimeout(String(MAX_SEARCH_TIMEOUT_MS + 1), null)
    ).toBeUndefined();
  });
});
