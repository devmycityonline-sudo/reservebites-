import { beforeEach, describe, expect, it } from "vitest";

import {
  clearReservationWizardDraft,
  consumeReservationWizardDraft,
  peekReservationWizardDraft,
  saveReservationWizardDraft,
} from "@/lib/reservationWizardDraft";

describe("reservationWizardDraft", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("saves and consumes a matching path draft", () => {
    saveReservationWizardDraft({
      path: "/restaurants/demo/reserve?branch=3",
      slug: "demo",
      branchId: 3,
      step: 2,
      date: "2026-08-10",
      partySize: 4,
      selectedTime: "19:00",
      selectedTableId: 12,
      activeFloorId: "all",
      guestName: "Ada",
      guestPhone: "9876543210",
      guestEmail: "ada@example.com",
      specialRequests: "Window",
      autoConfirm: true,
    });

    expect(peekReservationWizardDraft()?.selectedTime).toBe("19:00");
    const draft = consumeReservationWizardDraft("/restaurants/demo/reserve?branch=3");
    expect(draft?.partySize).toBe(4);
    expect(draft?.autoConfirm).toBe(true);
    expect(peekReservationWizardDraft()).toBeNull();
  });

  it("does not consume when path mismatches", () => {
    saveReservationWizardDraft({
      path: "/restaurants/demo/reserve?branch=3",
      slug: "demo",
      branchId: 3,
      step: 1,
      date: "2026-08-10",
      partySize: 2,
      selectedTime: "18:00",
      selectedTableId: null,
      activeFloorId: "all",
      guestName: "",
      guestPhone: "",
      guestEmail: "",
      specialRequests: "",
      autoConfirm: false,
    });
    expect(consumeReservationWizardDraft("/other")).toBeNull();
    expect(peekReservationWizardDraft()).not.toBeNull();
    clearReservationWizardDraft();
  });
});
