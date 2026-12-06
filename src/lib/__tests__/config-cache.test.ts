import {
  invalidateConfigCache,
  readConfigCache,
  writeConfigCache,
} from '../config-cache';

describe('config cache', () => {
  beforeEach(() => {
    invalidateConfigCache();
  });

  it('未写入时返回 null', () => {
    expect(readConfigCache()).toBeNull();
  });

  it('写入后可以读回', () => {
    const config = { SiteName: 'MoonTV' };
    writeConfigCache(config, 30_000);
    expect(readConfigCache()).toEqual(config);
  });

  it('过期后返回 null', () => {
    writeConfigCache({ a: 1 }, -1); // 负数 TTL = 立即过期
    expect(readConfigCache()).toBeNull();
  });

  it('invalidate 后返回 null', () => {
    writeConfigCache({ a: 1 }, 30_000);
    expect(readConfigCache()).not.toBeNull();
    invalidateConfigCache();
    expect(readConfigCache()).toBeNull();
  });

  it('重复写入覆盖旧值', () => {
    writeConfigCache({ v: 1 }, 30_000);
    writeConfigCache({ v: 2 }, 30_000);
    expect(readConfigCache()).toEqual({ v: 2 });
  });
});
