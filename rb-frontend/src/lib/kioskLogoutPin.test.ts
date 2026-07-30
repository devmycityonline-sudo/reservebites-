import { describe, expect, it, vi, beforeEach } from 'vitest';

import { confirmKioskLogoutWithPin } from '@/lib/kioskLogoutPin';
import kioskApi from '@/services/kioskApi';

vi.mock('@/services/kioskApi', () => ({
  default: {
    verifyPin: vi.fn(),
  },
}));

describe('confirmKioskLogoutWithPin', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('succeeds when verify-pin confirms the PIN', async () => {
    vi.mocked(kioskApi.verifyPin).mockResolvedValue({
      data: { success: true, data: { verified: true } },
    } as never);

    await expect(confirmKioskLogoutWithPin('482910')).resolves.toEqual({ ok: true });
    expect(kioskApi.verifyPin).toHaveBeenCalledWith({ pin: '482910' });
  });

  it('blocks logout when PIN is wrong', async () => {
    vi.mocked(kioskApi.verifyPin).mockRejectedValue(new Error('Invalid kiosk credentials.'));

    await expect(confirmKioskLogoutWithPin('000000')).resolves.toEqual({
      ok: false,
      error: 'Invalid kiosk credentials.',
    });
  });

  it('allows unlimited retries like login (no lockout)', async () => {
    vi.mocked(kioskApi.verifyPin).mockRejectedValue(new Error('Invalid PIN'));

    for (let i = 0; i < 5; i += 1) {
      const result = await confirmKioskLogoutWithPin('111111');
      expect(result.ok).toBe(false);
    }
    expect(kioskApi.verifyPin).toHaveBeenCalledTimes(5);
  });

  it('rejects incomplete PIN without calling the API', async () => {
    await expect(confirmKioskLogoutWithPin('123')).resolves.toMatchObject({ ok: false });
    expect(kioskApi.verifyPin).not.toHaveBeenCalled();
  });
});
