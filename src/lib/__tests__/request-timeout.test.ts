import {
  MAX_REQUEST_TIMEOUT_MS,
  MIN_REQUEST_TIMEOUT_MS,
  parseRequestTimeoutMs,
} from '../utils';

describe('parseRequestTimeoutMs', () => {
  it('新格式：毫秒值原样返回', () => {
    expect(parseRequestTimeoutMs('800', null)).toBe(800);
    expect(parseRequestTimeoutMs('300', null)).toBe(300);
    expect(parseRequestTimeoutMs('30000', null)).toBe(30000);
  });

  it('旧格式：秒值乘以 1000', () => {
    // 这是最关键的兼容场景：老用户 localStorage 里存的是秒
    expect(parseRequestTimeoutMs(null, '30')).toBe(30000);
    expect(parseRequestTimeoutMs(null, '1')).toBe(1000);
    expect(parseRequestTimeoutMs(null, '60')).toBe(60000);
  });

  it('毫秒值优先于秒值', () => {
    expect(parseRequestTimeoutMs('800', '30')).toBe(800);
  });

  it('毫秒值非法时回退到旧秒值', () => {
    // 旧值不能被当成毫秒解读，否则 "30" 会被当成 30ms 导致结果全空
    expect(parseRequestTimeoutMs('30', '30')).toBe(30000);
    expect(parseRequestTimeoutMs('abc', '30')).toBe(30000);
    expect(parseRequestTimeoutMs('0', '30')).toBe(30000);
    expect(parseRequestTimeoutMs('999999', '30')).toBe(30000);
  });

  it('两者都缺失时返回 null', () => {
    expect(parseRequestTimeoutMs(null, null)).toBeNull();
  });

  it('两者都非法时返回 null', () => {
    expect(parseRequestTimeoutMs('abc', 'abc')).toBeNull();
    expect(parseRequestTimeoutMs('0', '0')).toBeNull();
  });

  it('边界值：低于下限或高于上限的毫秒值视为非法', () => {
    expect(
      parseRequestTimeoutMs(String(MIN_REQUEST_TIMEOUT_MS - 1), null)
    ).toBeNull();
    expect(parseRequestTimeoutMs(String(MIN_REQUEST_TIMEOUT_MS), null)).toBe(
      MIN_REQUEST_TIMEOUT_MS
    );
    expect(parseRequestTimeoutMs(String(MAX_REQUEST_TIMEOUT_MS), null)).toBe(
      MAX_REQUEST_TIMEOUT_MS
    );
    expect(
      parseRequestTimeoutMs(String(MAX_REQUEST_TIMEOUT_MS + 1), null)
    ).toBeNull();
  });
});
