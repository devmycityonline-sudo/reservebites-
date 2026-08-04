import { describe, expect, it } from 'vitest';

import { extractApiErrorMessage, extractApiFieldErrors, getApiErrorMessage } from '@/lib/apiErrors';
import axios from 'axios';

describe('extractApiErrorMessage', () => {
  it('surfaces field details instead of generic Validation failed', () => {
    expect(
      extractApiErrorMessage({
        success: false,
        error: 'Validation failed',
        message: 'Validation failed',
        errors: {
          status: ['"out_for_delivery" is not a valid choice.'],
        },
      }),
    ).toBe('status: "out_for_delivery" is not a valid choice.');
  });

  it('keeps specific top-level transition errors', () => {
    expect(
      extractApiErrorMessage({
        success: false,
        error: "Cannot move order from 'ready' to 'completed'.",
        message: "Cannot move order from 'ready' to 'completed'.",
      }),
    ).toBe("Cannot move order from 'ready' to 'completed'.");
  });
});

describe('extractApiFieldErrors', () => {
  it('returns simultaneous username and email messages for staff create', () => {
    expect(
      extractApiFieldErrors({
        success: false,
        error: 'Validation failed',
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

describe('getApiErrorMessage', () => {
  it('uses field details from axios validation responses', () => {
    const err = new axios.AxiosError(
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
          errors: { version: ['A valid integer is required.'] },
        },
      },
    );
    expect(getApiErrorMessage(err, 'fallback')).toBe('version: A valid integer is required.');
  });
});
