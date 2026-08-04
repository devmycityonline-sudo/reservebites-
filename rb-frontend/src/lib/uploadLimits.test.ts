import { describe, expect, it } from "vitest";

import {
  FILE_TOO_LARGE_MESSAGE,
  MAX_TOTAL_UPLOAD_BYTES,
  MAX_UPLOAD_FILE_BYTES,
  largestFileFields,
  sumFileBytes,
  validateUploadFile,
} from "@/lib/uploadLimits";
import { validateRegisterStep3 } from "@/lib/registerValidation";
import type { PartnerRegisterFiles, PartnerRegisterForm } from "@/types/partnerRegisterForm";

function makeFile(name: string, size: number, type = "image/jpeg"): File {
  const buffer = new ArrayBuffer(size);
  return new File([buffer], name, { type });
}

const baseForm = {
  aadharNumber: "123456789012",
  panNumber: "ABCDE1234F",
  ownerNameOnPan: "Owner",
  accountHolderName: "Owner",
  accountNumber: "1234567890",
  confirmAccountNumber: "1234567890",
  ifscCode: "HDFC0001234",
  accountType: "savings",
  businessType: "sole_proprietorship",
  fssaiNumber: "",
  fssaiExpiry: "",
  gstNumber: "",
  showGst: false,
} as PartnerRegisterForm;

describe("uploadLimits", () => {
  it("rejects oversized document files before upload", () => {
    const big = makeFile("aadhaar.pdf", MAX_UPLOAD_FILE_BYTES + 1, "application/pdf");
    expect(validateUploadFile(big, { kind: "document" })).toContain("too large");
  });

  it("accepts pdf and images under the limit", () => {
    expect(validateUploadFile(makeFile("ok.pdf", 1000, "application/pdf"), { kind: "document" })).toBeNull();
    expect(validateUploadFile(makeFile("ok.jpg", 1000, "image/jpeg"), { kind: "image" })).toBeNull();
  });

  it("identifies the largest fields for 413 mapping", () => {
    const ranked = largestFileFields([
      { field: "aadharDocument", label: "Aadhaar", file: makeFile("a.jpg", 1000) },
      { field: "panDocument", label: "PAN", file: makeFile("p.jpg", 5000) },
      { field: "cancelledCheque", label: "Bank", file: makeFile("b.jpg", 3000) },
    ]);
    expect(ranked.map((r) => r.field)).toEqual(["panDocument", "cancelledCheque", "aadharDocument"]);
  });
});

describe("validateRegisterStep3 upload size", () => {
  it("flags an oversized Aadhaar at the field without needing submit", () => {
    const files = {
      aadharDocument: makeFile("aadhaar.jpg", MAX_UPLOAD_FILE_BYTES + 10),
      fssaiDocument: null,
      panDocument: makeFile("pan.jpg", 1000),
      gstDocument: null,
      cancelledCheque: makeFile("cheque.jpg", 1000),
      restaurantImages: [],
      foodImages: [],
      deliveryMenuImages: [],
      diningMenuImages: [],
      profileImage: null,
    } as PartnerRegisterFiles;

    const errors = validateRegisterStep3(baseForm, files);
    expect(errors.aadharDocument).toBe(FILE_TOO_LARGE_MESSAGE);
  });

  it("keeps normal field validation for missing PAN document", () => {
    const files = {
      aadharDocument: makeFile("aadhaar.jpg", 1000),
      fssaiDocument: null,
      panDocument: null,
      gstDocument: null,
      cancelledCheque: makeFile("cheque.jpg", 1000),
      restaurantImages: [],
      foodImages: [],
      deliveryMenuImages: [],
      diningMenuImages: [],
      profileImage: null,
    } as PartnerRegisterFiles;

    const errors = validateRegisterStep3(baseForm, files);
    expect(errors.panDocument).toBe("Upload your PAN card");
    expect(errors.aadharDocument).toBeUndefined();
  });

  it("flags combined payload over the total ceiling", () => {
    const chunk = Math.floor(MAX_TOTAL_UPLOAD_BYTES / 3) + 1024;
    const files = {
      aadharDocument: makeFile("a.jpg", chunk),
      fssaiDocument: null,
      panDocument: makeFile("p.jpg", chunk),
      gstDocument: null,
      cancelledCheque: makeFile("c.jpg", chunk),
      restaurantImages: [],
      foodImages: [],
      deliveryMenuImages: [],
      diningMenuImages: [],
      profileImage: null,
    } as PartnerRegisterFiles;

    expect(sumFileBytes([files.aadharDocument, files.panDocument, files.cancelledCheque])).toBeGreaterThan(
      MAX_TOTAL_UPLOAD_BYTES,
    );
    const errors = validateRegisterStep3(baseForm, files);
    expect(errors.submit).toMatch(/too large combined/i);
  });
});
