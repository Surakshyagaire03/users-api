import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryDenylist } from '../../src/auth/denylist.js';

describe('MemoryDenylist', () => {
  afterEach(() => vi.useRealTimers());

  it('reports a denied jti and not an unknown one', async () => {
    const list = new MemoryDenylist();
    await list.deny('jti-1', 60);
    expect(await list.isDenied('jti-1')).toBe(true);
    expect(await list.isDenied('jti-2')).toBe(false);
  });

  it('forgets a jti after its TTL, like Redis EX does', async () => {
    vi.useFakeTimers();
    const list = new MemoryDenylist();
    await list.deny('jti-1', 10);
    vi.advanceTimersByTime(11_000);
    expect(await list.isDenied('jti-1')).toBe(false);
  });
});
