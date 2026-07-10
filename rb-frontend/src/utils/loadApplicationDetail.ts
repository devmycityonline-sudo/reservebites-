import axios from 'axios';

import { getAccessToken, getRefreshToken } from '@/lib/auth';
import { ApplicationViewTokenExpiredError } from '@/lib/applicationDetailErrors';
import { documentMediaUrl } from '@/utils/documentMedia';
import {
  getApplicationByViewToken,
  getRegistrationDetail,
  type OwnerRegistrationDetail,
} from '@/services/ownerRegisterService';
import {
  cacheApplicationDetail,
  getStoredApplicationDetail,
  getStoredPartnerApplication,
  getStoredViewToken,
  saveStoredViewToken,
} from '@/utils/partnerApplicationStorage';

const needsMediaRefresh = (detail: OwnerRegistrationDetail) => {
  const media = detail.media;
  if (!media) return true;
  const hasGalleryImages =
    (media.restaurant?.length ?? 0) > 0 ||
    (media.food?.length ?? 0) > 0 ||
    (media.menu?.length ?? 0) > 0;
  const hasDocUrls = Boolean(
    documentMediaUrl(media.documents?.fssai) ||
      documentMediaUrl(media.documents?.aadhar) ||
      documentMediaUrl(media.documents?.pan) ||
      documentMediaUrl(media.documents?.gst) ||
      documentMediaUrl(media.documents?.cancelled_cheque),
  );
  if (!hasGalleryImages && !hasDocUrls) {
    const hasDocFlags =
      detail.documents?.fssai ||
      detail.documents?.aadhar ||
      detail.documents?.pan ||
      detail.documents?.gst ||
      detail.documents?.cancelled_cheque;
    if (hasDocFlags) return true;
  }
  return !hasGalleryImages && !hasDocUrls;
};

const mergeDetailMedia = (
  remote: OwnerRegistrationDetail,
  cached: OwnerRegistrationDetail | null,
): OwnerRegistrationDetail => {
  if (!cached?.media) return remote;
  const remoteMedia = remote.media ?? { restaurant: [], food: [], menu: [], documents: {} };
  const cachedMedia = cached.media ?? { restaurant: [], food: [], menu: [], documents: {} };

  const remoteHasDocs = Boolean(
    documentMediaUrl(remoteMedia.documents?.fssai) ||
      documentMediaUrl(remoteMedia.documents?.aadhar) ||
      documentMediaUrl(remoteMedia.documents?.pan) ||
      documentMediaUrl(remoteMedia.documents?.gst) ||
      documentMediaUrl(remoteMedia.documents?.cancelled_cheque),
  );

  return {
    ...remote,
    cover_image_url: remote.cover_image_url || cached.cover_image_url || null,
    media: {
      restaurant: remoteMedia.restaurant?.length ? remoteMedia.restaurant : cachedMedia.restaurant ?? [],
      food: remoteMedia.food?.length ? remoteMedia.food : cachedMedia.food ?? [],
      menu: remoteMedia.menu?.length ? remoteMedia.menu : cachedMedia.menu ?? [],
      documents: remoteHasDocs
        ? remoteMedia.documents
        : {
            fssai: cachedMedia.documents?.fssai || null,
            aadhar: cachedMedia.documents?.aadhar || null,
            pan: cachedMedia.documents?.pan || null,
            gst: cachedMedia.documents?.gst || null,
            cancelled_cheque: cachedMedia.documents?.cancelled_cheque || null,
          },
    },
  };
};

const isViewTokenFetchFailure = (err: unknown) => {
  if (!axios.isAxiosError(err)) return false;
  const status = err.response?.status;
  return status === 404 || status === 401 || status === 403;
};

const fetchRemoteDetail = async (): Promise<OwnerRegistrationDetail> => {
  const stored = getStoredPartnerApplication();

  if (getAccessToken() || getRefreshToken()) {
    try {
      const { data } = await getRegistrationDetail();
      cacheApplicationDetail(data, data.view_token);
      if (data.view_token) saveStoredViewToken(data.view_token);
      return data;
    } catch {
      // Logged-in callers should use authenticated endpoints directly when possible.
    }
  }

  const viewToken = getStoredViewToken();
  if (!viewToken) {
    if (stored?.email) {
      throw new ApplicationViewTokenExpiredError();
    }
    throw new Error('Could not load application details.');
  }

  try {
    const { data } = await getApplicationByViewToken(viewToken);
    cacheApplicationDetail(data, viewToken);
    return data;
  } catch (err) {
    if (isViewTokenFetchFailure(err)) {
      throw new ApplicationViewTokenExpiredError();
    }
    throw err;
  }
};

export const loadApplicationDetailByViewToken = async (
  viewToken: string,
): Promise<OwnerRegistrationDetail> => {
  try {
    const { data } = await getApplicationByViewToken(viewToken);
    cacheApplicationDetail(data, viewToken);
    saveStoredViewToken(viewToken);
    return data;
  } catch (err) {
    if (isViewTokenFetchFailure(err)) {
      throw new ApplicationViewTokenExpiredError();
    }
    throw err;
  }
};

export const loadApplicationDetail = async (forceRefresh = false): Promise<OwnerRegistrationDetail> => {
  const cached = getStoredApplicationDetail();

  try {
    const remote = await fetchRemoteDetail();
    return mergeDetailMedia(remote, cached);
  } catch (err) {
    if (err instanceof ApplicationViewTokenExpiredError) {
      throw err;
    }
    if (cached && !forceRefresh) return cached;
    throw new Error('Could not load application details.');
  }
};
