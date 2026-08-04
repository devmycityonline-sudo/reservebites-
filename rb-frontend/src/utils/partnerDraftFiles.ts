import type { PartnerRegisterFiles } from '@/types/partnerRegisterForm';
import type { PartnerDraftImages } from '@/utils/partnerDraftStorage';
import { dataUrlToFile, fileToDataUrl } from '@/utils/fileDataUrl';
import { compressImageFile } from '@/lib/uploadLimits';

export type DraftDocumentStored = string | { data: string; name: string };

const extFromMime = (mime: string): string => {
  const ct = mime.toLowerCase();
  if (ct.includes('pdf')) return '.pdf';
  if (ct.includes('png')) return '.png';
  if (ct.includes('jpeg') || ct.includes('jpg')) return '.jpg';
  if (ct.includes('webp')) return '.webp';
  return '.jpg';
};

const extFromDataUrl = (dataUrl: string): string => {
  const match = dataUrl.match(/^data:([^;]+);/);
  return extFromMime(match?.[1] ?? '');
};

const extFromBlob = (blob: Blob): string => extFromMime(blob.type);

const storeDocument = async (file: File | null): Promise<DraftDocumentStored | null> => {
  if (!file) return null;
  const prepared = file.type.startsWith('image/') ? await compressImageFile(file) : file;
  return { data: await fileToDataUrl(prepared), name: prepared.name };
};

const storeImageList = async (files: File[]): Promise<string[]> => {
  const urls: string[] = [];
  for (const file of files) {
    const prepared = await compressImageFile(file);
    urls.push(await fileToDataUrl(prepared));
  }
  return urls;
};

export const filesToDraftImages = async (files: PartnerRegisterFiles): Promise<PartnerDraftImages> => ({
  restaurantImages: await storeImageList(files.restaurantImages),
  foodImages: await storeImageList(files.foodImages),
  deliveryMenuImages: await storeImageList(files.deliveryMenuImages),
  diningMenuImages: await storeImageList(files.diningMenuImages),
  profileImage: files.profileImage
    ? await fileToDataUrl(await compressImageFile(files.profileImage))
    : null,
  fssaiDocument: await storeDocument(files.fssaiDocument),
  aadharDocument: await storeDocument(files.aadharDocument),
  panDocument: await storeDocument(files.panDocument),
  gstDocument: await storeDocument(files.gstDocument),
  cancelledCheque: await storeDocument(files.cancelledCheque),
});

export const draftImagesToFiles = async (saved?: PartnerDraftImages | null): Promise<PartnerRegisterFiles> => {
  if (!saved) {
    return {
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
    };
  }

  const convertSingle = async (val: DraftDocumentStored | null, fallbackStem: string): Promise<File | null> => {
    if (!val) return null;
    try {
      if (typeof val === 'object' && val.data) {
        return await dataUrlToFile(val.data, val.name);
      }
      if (val.startsWith('data:')) {
        const ext = extFromDataUrl(val);
        return await dataUrlToFile(val, `${fallbackStem}${ext}`);
      }
      const res = await fetch(val);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const urlName = val.split('/').pop()?.split('?')[0];
      const name = urlName && urlName.includes('.') ? urlName : `${fallbackStem}${extFromBlob(blob)}`;
      return new File([blob], name, { type: blob.type });
    } catch {
      return null;
    }
  };

  const toFiles = async (urls: string[], prefix: string) => {
    const list = await Promise.all(
      (urls || []).map(async (url, index) => {
        try {
          const res = await fetch(url);
          const blob = await res.blob();
          let name = `${prefix}-${index + 1}.jpg`;
          if (url.startsWith('http')) {
            const urlName = url.split('/').pop()?.split('?')[0];
            name = urlName && urlName.includes('.') ? urlName : `${prefix}-${index + 1}${extFromBlob(blob)}`;
          }
          return new File([blob], name, { type: blob.type });
        } catch (e) {
          console.error('Failed to restore file:', url, e);
          return null;
        }
      }),
    );
    return list.filter((f): f is File => f !== null);
  };

  return {
    fssaiDocument: await convertSingle(saved.fssaiDocument, 'fssai'),
    aadharDocument: await convertSingle(saved.aadharDocument, 'aadhar'),
    panDocument: await convertSingle(saved.panDocument, 'pan'),
    gstDocument: await convertSingle(saved.gstDocument, 'gst'),
    cancelledCheque: await convertSingle(saved.cancelledCheque, 'cancelled_cheque'),
    restaurantImages: await toFiles(saved.restaurantImages, 'restaurant'),
    foodImages: await toFiles(saved.foodImages, 'food'),
    deliveryMenuImages: await toFiles(saved.deliveryMenuImages, 'menu'),
    diningMenuImages: await toFiles(saved.diningMenuImages, 'dining-menu'),
    profileImage: await convertSingle(saved.profileImage, 'profile'),
  };
};
