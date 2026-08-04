import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import Step2MenuOperational from '@/components/restaurant-register/Step2MenuOperational';
import { MAX_UPLOAD_FILE_BYTES } from '@/lib/uploadLimits';
import type { PartnerRegisterFiles, PartnerRegisterForm } from '@/types/partnerRegisterForm';

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() },
}));

beforeAll(() => {
  if (typeof URL.createObjectURL !== 'function') {
    URL.createObjectURL = vi.fn(() => 'blob:mock') as typeof URL.createObjectURL;
  }
  if (typeof URL.revokeObjectURL !== 'function') {
    URL.revokeObjectURL = vi.fn() as typeof URL.revokeObjectURL;
  }
});

function makeFile(name: string, size: number, type = 'image/jpeg'): File {
  return new File([new ArrayBuffer(size)], name, { type });
}

function resolveRejects(
  onRejected: ReturnType<typeof vi.fn>,
): { name: string; message: string }[] {
  const arg = onRejected.mock.calls.at(-1)?.[0];
  return typeof arg === 'function' ? arg([]) : arg;
}

const baseForm = {
  serviceTypes: ['delivery'],
  cuisineTypes: ['Indian'],
  primaryCuisine: 'Indian',
  deliveryHours: {},
  diningHours: {},
  deliveryLinkedToDining: {},
} as unknown as PartnerRegisterForm;

const emptyFiles = {
  restaurantImages: [],
  deliveryMenuImages: [],
  diningMenuImages: [],
  foodImages: [],
  profileImage: null,
  aadharDocument: null,
  fssaiDocument: null,
  panDocument: null,
  gstDocument: null,
  cancelledCheque: null,
} as PartnerRegisterFiles;

describe('Step2MenuOperational restaurant images', () => {
  it('accepts valid images and shows a per-file rejected card for the oversized one', async () => {
    const onFiles = vi.fn();
    const onRejectedRestaurant = vi.fn();

    const { rerender } = render(
      <Step2MenuOperational
        form={baseForm}
        files={emptyFiles}
        onChange={() => undefined}
        onFiles={onFiles}
        fieldErrors={{}}
        rejectedRestaurant={[]}
        onRejectedRestaurant={onRejectedRestaurant}
      />,
    );

    const input = screen.getByTestId('restaurant-images-input') as HTMLInputElement;
    const ok1 = makeFile('a.jpg', 1000);
    const ok2 = makeFile('b.jpg', 2000);
    const ok3 = makeFile('c.jpg', 3000);
    const big = makeFile('huge.jpg', MAX_UPLOAD_FILE_BYTES + 250_000);

    fireEvent.change(input, { target: { files: [ok1, big, ok2, ok3] } });

    await waitFor(() => {
      expect(onRejectedRestaurant).toHaveBeenCalled();
    });

    const rejectedList = resolveRejects(onRejectedRestaurant);
    expect(rejectedList).toHaveLength(1);
    expect(rejectedList[0].name).toBe('huge.jpg');
    expect(rejectedList[0].message).toMatch(/Too large/);
    expect(rejectedList[0].message).toMatch(/max 5MB/);

    await waitFor(() => {
      expect(onFiles).toHaveBeenCalled();
    });
    const patch = onFiles.mock.calls.at(-1)?.[0];
    expect(patch.restaurantImages).toHaveLength(3);
    expect(patch.restaurantImages.map((f: File) => f.name)).toEqual(['a.jpg', 'b.jpg', 'c.jpg']);

    // Prove the Step 2 UI actually renders the red rejected card (not toast-only).
    rerender(
      <Step2MenuOperational
        form={baseForm}
        files={{ ...emptyFiles, restaurantImages: patch.restaurantImages }}
        onChange={() => undefined}
        onFiles={onFiles}
        fieldErrors={{}}
        rejectedRestaurant={rejectedList}
        onRejectedRestaurant={onRejectedRestaurant}
      />,
    );

    const card = await screen.findByTestId('rejected-image-card');
    expect(card).toHaveAttribute('data-rejected-name', 'huge.jpg');
    expect(card.textContent).toMatch(/Too large/);
    expect(card.textContent).toMatch(/huge\.jpg/);
    expect(screen.getByText(/1 image couldn’t be added — see below/i)).toBeTruthy();
  });

  it('shows a per-file rejected card for an oversized cover image', async () => {
    const onFiles = vi.fn();
    const onRejectedCover = vi.fn();

    const { rerender } = render(
      <Step2MenuOperational
        form={baseForm}
        files={emptyFiles}
        onChange={() => undefined}
        onFiles={onFiles}
        fieldErrors={{}}
        rejectedCover={[]}
        onRejectedCover={onRejectedCover}
      />,
    );

    const input = screen.getByTestId('cover-image-input');
    const big = makeFile('cover-big.jpg', 8.2 * 1024 * 1024);
    fireEvent.change(input, { target: { files: [big] } });

    await waitFor(() => expect(onRejectedCover).toHaveBeenCalled());
    const rejectedList = resolveRejects(onRejectedCover);
    expect(rejectedList[0].name).toBe('cover-big.jpg');
    expect(onFiles).not.toHaveBeenCalled();

    rerender(
      <Step2MenuOperational
        form={baseForm}
        files={emptyFiles}
        onChange={() => undefined}
        onFiles={onFiles}
        fieldErrors={{}}
        rejectedCover={rejectedList}
        onRejectedCover={onRejectedCover}
      />,
    );

    const card = await screen.findByTestId('rejected-image-card');
    expect(card).toHaveAttribute('data-rejected-name', 'cover-big.jpg');
    expect(card.textContent).toMatch(/Too large/);
  });
});
