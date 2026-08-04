import { describe, expect, it } from "vitest";

import {
  FILE_TOO_LARGE_MESSAGE,
  MAX_TOTAL_UPLOAD_BYTES,
  MAX_UPLOAD_FILE_BYTES,
  imageTooLargeMessage,
  largestFileFields,
  partitionImageUploads,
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

  it("partitions a mixed restaurant-image batch: keeps valid, rejects oversized individually", async () => {
    const ok1 = makeFile("a.jpg", 1000);
    const ok2 = makeFile("b.jpg", 2000);
    const ok3 = makeFile("c.jpg", 3000);
    const big = makeFile("huge.jpg", MAX_UPLOAD_FILE_BYTES + 1024 * 100);

    const { accepted, rejected, hitMax } = await partitionImageUploads([ok1, big, ok2, ok3]);

    expect(hitMax).toBe(false);
    expect(accepted).toHaveLength(3);
    expect(accepted.map((f) => f.name)).toEqual(["a.jpg", "b.jpg", "c.jpg"]);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].name).toBe("huge.jpg");
    expect(rejected[0].message).toBe(imageTooLargeMessage(big.size));
    expect(rejected[0].message).toMatch(/Too large \(/);
    expect(rejected[0].message).toMatch(/max 5MB/);
  });

  it("rejects an oversized cover / listing image as a single named reject", async () => {
    const big = makeFile("cover.jpg", 8.2 * 1024 * 1024);
    const { accepted, rejected } = await partitionImageUploads([big], { maxFiles: 1 });

    expect(accepted).toHaveLength(0);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].name).toBe("cover.jpg");
    expect(rejected[0].message).toBe(imageTooLargeMessage(big.size));
  });

  it("marks each oversized file when several fail in one batch", async () => {
    const big1 = makeFile("x.jpg", MAX_UPLOAD_FILE_BYTES + 1);
    const big2 = makeFile("y.jpg", MAX_UPLOAD_FILE_BYTES + 2);
    const ok = makeFile("z.jpg", 500);

    const { accepted, rejected } = await partitionImageUploads([big1, ok, big2]);

    expect(accepted.map((f) => f.name)).toEqual(["z.jpg"]);
    expect(rejected.map((r) => r.name)).toEqual(["x.jpg", "y.jpg"]);
    expect(rejected.every((r) => r.message.includes("Too large"))).toBe(true);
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
