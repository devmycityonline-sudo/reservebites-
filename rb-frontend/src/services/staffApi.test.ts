import { describe, expect, it, vi } from 'vitest';
import axios from 'axios';

vi.mock('@/lib/axios', () => ({
  default: {
    post: vi.fn(),
    get: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

import api from '@/lib/axios';
import { extractApiFieldErrors } from '@/lib/apiErrors';
import staffApi, { ApiRequestError } from '@/services/staffApi';

describe('extractApiFieldErrors', () => {
  it('maps username and email from staff-create validation envelope', () => {
    expect(
      extractApiFieldErrors({
        success: false,
        error: 'Validation failed',
        message: 'Validation failed',
        errors: {
          username: ['This username is already taken.'],
          email: ['A user with this email already exists.'],
        },
      }),
    ).toEqual({
      username: 'This username is already taken.',
      email: 'A user with this email already exists.',
    });
  });
});

describe('staffApi.create field errors', () => {
  it('throws ApiRequestError with both username and email fields', async () => {
    vi.mocked(api.post).mockRejectedValue(
      new axios.AxiosError(
        'Request failed with status code 400',
        'ERR_BAD_REQUEST',
        undefined,
        undefined,
        {
          status: 400,
          statusText: 'Bad Request',
          headers: {},
          config: {} as never,
          data: {
            success: false,
            error: 'Validation failed',
            message: 'Validation failed',
            errors: {
              username: ['This username is already taken.'],
              email: ['A user with this email already exists.'],
            },
          },
        },
      ),
    );

    try {
      await staffApi.create(14, {
        username: 'devkishan',
        password: 'Password123!',
        name: 'Bhargav',
        email: 'dev.mycityonline@gmail.com',
        branch_id: 17,
        role: 'pos_manager',
      });
      expect.fail('expected ApiRequestError');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiRequestError);
      const apiErr = err as ApiRequestError;
      expect(apiErr.message).toBe('Please fix the highlighted fields');
      expect(apiErr.fields.username).toBe('This username is already taken.');
      expect(apiErr.fields.email).toBe('A user with this email already exists.');
    }
  });
});
