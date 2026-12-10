import { afterEach, describe, expect, it, vi } from 'vitest';
import { publicApi } from './api';

describe('publicApi response handling', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('does not treat a 202 payment-pending response as success', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 202,
      json: async () => ({ error: { code: 'PAYMENT_NOT_CONFIRMED', message: 'Waiting for confirmations.' } }),
    }));

    await expect(publicApi('/purchases/verify', { method: 'POST', body: '{}' }))
      .rejects.toMatchObject({
        status: 202,
        code: 'PAYMENT_NOT_CONFIRMED',
        message: 'Waiting for confirmations.',
      });
  });
});