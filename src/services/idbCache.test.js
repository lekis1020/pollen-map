import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { idbGet, idbSet } from './idbCache.js';

function installIndexedDb({ transaction }) {
  const db = { transaction, close: vi.fn() };
  vi.stubGlobal('indexedDB', {
    open: () => {
      const req = { result: db };
      queueMicrotask(() => req.onsuccess());
      return req;
    },
  });
  return db;
}

function memoryTransaction(entries) {
  return () => {
    const tx = {
      objectStore: () => ({
        get: (key) => {
          const req = { result: entries.get(key) };
          queueMicrotask(() => req.onsuccess());
          return req;
        },
        put: (value, key) => {
          entries.set(key, value);
          queueMicrotask(() => tx.oncomplete());
        },
      }),
    };
    return tx;
  };
}

describe('idbCache', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('저장한 값을 TTL 안에서 돌려주고 연결을 닫는다', async () => {
    const db = installIndexedDb({ transaction: memoryTransaction(new Map()) });
    expect(await idbSet('k', [1, 2])).toBe(true);
    expect(await idbGet('k', 1000)).toEqual([1, 2]);
    expect(db.close).toHaveBeenCalledTimes(2);
  });

  it('TTL이 지났거나 없는 키는 null이다', async () => {
    installIndexedDb({ transaction: memoryTransaction(new Map()) });
    await idbSet('k', [1]);
    vi.advanceTimersByTime(1001);
    expect(await idbGet('k', 1000)).toBeNull();
    expect(await idbGet('missing', 1000)).toBeNull();
  });

  it('indexedDB가 없으면 던지지 않는다', async () => {
    vi.stubGlobal('indexedDB', undefined);
    expect(await idbGet('k', 1000)).toBeNull();
    expect(await idbSet('k', [1])).toBe(false);
  });

  it('트랜잭션을 열 수 없어도 던지지 않고 연결을 닫는다', async () => {
    const db = installIndexedDb({
      transaction: () => { throw new DOMException('missing store', 'NotFoundError'); },
    });
    await expect(idbGet('k', 1000)).resolves.toBeNull();
    await expect(idbSet('k', [1])).resolves.toBe(false);
    expect(db.close).toHaveBeenCalledTimes(2);
  });

  it('트랜잭션이 중단되면 끝없이 기다리지 않는다', async () => {
    installIndexedDb({
      transaction: () => {
        const tx = { objectStore: () => ({ get: () => ({}), put: () => {} }) };
        setTimeout(() => tx.onabort?.(), 0);
        return tx;
      },
    });
    await expect(idbGet('k', 1000)).resolves.toBeNull();
    await expect(idbSet('k', [1])).resolves.toBe(false);
  }, 1000);
});
