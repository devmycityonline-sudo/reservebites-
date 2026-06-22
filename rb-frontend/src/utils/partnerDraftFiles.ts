import type { PartnerRegisterFiles } from '@/types/partnerRegisterForm';
import type { PartnerDraftImages } from '@/utils/partnerDraftStorage';
import { dataUrlToFile, filesToDataUrls, fileToDataUrl } from '@/utils/fileDataUrl';

export const filesToDraftImages = async (files: PartnerRegisterFiles): Promise<PartnerDraftImages> => ({
  restaurantImages: await filesToDataUrls(files.restaurantImages),
  foodImages: await filesToDataUrls(files.foodImages),
  deliveryMenuImages: await filesToDataUrls(files.deliveryMenuImages),
  diningMenuImages: await filesToDataUrls(files.diningMenuImages),
  profileImage: files.profileImage ? await fileToDataUrl(files.profileImage) : null,
  fssaiDocument: files.fssaiDocument ? await fileToDataUrl(files.fssaiDocument) : null,
  panDocument: files.panDocument ? await fileToDataUrl(files.panDocument) : null,
  gstDocument: files.gstDocument ? await fileToDataUrl(files.gstDocument) : null,
  cancelledCheque: files.cancelledCheque ? await fileToDataUrl(files.cancelledCheque) : null,
});

export const draftImagesToFiles = async (saved?: any): Promise<PartnerRegisterFiles> => {
  if (!saved) {
    return {
      fssaiDocument: null,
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

  const convertSingle = async (val: string | null, filename: string): Promise<File | null> => {
    if (!val) return null;
    try {
      if (val.startsWith('data:')) {
        return await dataUrlToFile(val, filename);
      }
      const res = await fetch(val);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const name = val.split('/').pop()?.split('?')[0] || filename;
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
            name = url.split('/').pop() || name;
          }
          return new File([blob], name, { type: blob.type });
        } catch (e) {
          console.error('Failed to restore file:', url, e);
          return null;
        }
      })
    );
    return list.filter((f): f is File => f !== null);
  };

  return {
    fssaiDocument: await convertSingle(saved.fssaiDocument, 'fssai.pdf'),
    panDocument: await convertSingle(saved.panDocument, 'pan.pdf'),
    gstDocument: await convertSingle(saved.gstDocument, 'gst.pdf'),
    cancelledCheque: await convertSingle(saved.cancelledCheque, 'cancelled_cheque.pdf'),
    restaurantImages: await toFiles(saved.restaurantImages, 'restaurant'),
    foodImages: await toFiles(saved.foodImages, 'food'),
    deliveryMenuImages: await toFiles(saved.deliveryMenuImages, 'menu'),
    diningMenuImages: await toFiles(saved.diningMenuImages, 'dining-menu'),
    profileImage: await convertSingle(saved.profileImage, 'profile.jpg'),
  };
};
