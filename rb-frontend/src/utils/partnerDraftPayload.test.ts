import { describe, expect, it, vi } from 'vitest';

import { MAX_DRAFT_JSON_CHARS } from '@/lib/uploadLimits';
import type { PartnerRegisterFiles, PartnerRegisterForm } from '@/types/partnerRegisterForm';
import * as partnerDraftFiles from '@/utils/partnerDraftFiles';
import {
  buildServerDraftData,
  canEmbedDraftImages,
  estimateSavedImagesJsonChars,
  estimateServerDraftJsonChars,
  filesFingerprint,
} from '@/utils/partnerDraftPayload';

function makeFile(name: string, size: number, type = 'application/pdf'): File {
  return new File([new ArrayBuffer(size)], name, { type });
}

const emptyFiles = (): PartnerRegisterFiles => ({
  fssaiDocument: null,
  aadharDocument: null,
  panDocument: null,
  gstDocument: null,
  cancelledCheque: null,
  restaurantImages: [],
  foodImages: [],
  deliveryMenuImages: [],
  diningMenuImages: [],
  profileImage: null,
});

const baseForm = {
  restaurantName: 'Cafe Test',
  email: 'owner@example.com',
  serviceTypes: ['delivery'],
} as PartnerRegisterForm;

const meta = {
  form: baseForm,
  step: 1,
  completed: [] as number[],
  serviceTypes: ['delivery'],
};

describe('partnerDraftPayload', () => {
  it('estimates base64 inflation without encoding', () => {
    const files = emptyFiles();
    files.aadharDocument = makeFile('a.pdf', 3 * 1024 * 1024);
    files.panDocument = makeFile('p.pdf', 3 * 1024 * 1024);
    files.cancelledCheque = makeFile('c.pdf', 3 * 1024 * 1024);
    files.fssaiDocument = makeFile('f.pdf', 3 * 1024 * 1024);
    files.gstDocument = makeFile('g.pdf', 3 * 1024 * 1024);

    const estimate = estimateSavedImagesJsonChars(files);
    expect(estimate).toBeGreaterThan(15 * 1024 * 1024);
    expect(canEmbedDraftImages(meta, files)).toBe(false);
    expect(estimateServerDraftJsonChars(meta, files)).toBeGreaterThan(MAX_DRAFT_JSON_CHARS);
  });

  it('skips FileReader/base64 when includeImages is false (text-only autosave)', async () => {
    const encodeSpy = vi.spyOn(partnerDraftFiles, 'filesToDraftImages');
    const files = emptyFiles();
    files.aadharDocument = makeFile('a.pdf', 500_000);
    files.panDocument = makeFile('p.pdf', 500_000);

    const { data, embeddedImages } = await buildServerDraftData({
      meta,
      files,
      includeImages: false,
    });

    expect(encodeSpy).not.toHaveBeenCalled();
    expect(embeddedImages).toBe(false);
    expect(data).not.toHaveProperty('savedImages');
    expect(JSON.stringify(data).length).toBeLessThan(10_000);
    expect(data.form.restaurantName).toBe('Cafe Test');
    encodeSpy.mockRestore();
  });

  it('checks size BEFORE encoding and skips base64 when over budget', async () => {
    const encodeSpy = vi.spyOn(partnerDraftFiles, 'filesToDraftImages');
    const files = emptyFiles();
    for (const key of [
      'aadharDocument',
      'panDocument',
      'cancelledCheque',
      'fssaiDocument',
      'gstDocument',
    ] as const) {
      files[key] = makeFile(`${key}.pdf`, 4 * 1024 * 1024);
    }

    const { data, embeddedImages } = await buildServerDraftData({
      meta,
      files,
      includeImages: true,
    });

    expect(encodeSpy).not.toHaveBeenCalled();
    expect(embeddedImages).toBe(false);
    expect(data).not.toHaveProperty('savedImages');
    encodeSpy.mockRestore();
  });

  it('changes fingerprint only when files change', () => {
    const files = emptyFiles();
    files.aadharDocument = makeFile('a.pdf', 1000);
    const fp1 = filesFingerprint(files);
    expect(filesFingerprint(files)).toBe(fp1);

    files.panDocument = makeFile('p.pdf', 2000);
    expect(filesFingerprint(files)).not.toBe(fp1);
  });
});
