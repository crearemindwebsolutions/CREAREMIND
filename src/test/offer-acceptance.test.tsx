import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { InternProfileView } from "@/components/intern/InternProfileView";
import { AdminApprovedInternsView } from "@/components/admin/AdminApprovedInternsView";
import type { InternProfile } from "@/lib/intern-data";
import * as offerLettersLib from "@/lib/offer-letters";

const MOCK_OFFER: offerLettersLib.OfferLetterRecord = {
  id: "CM-OFR-123456",
  internId: "89189497",
  candidateName: "Gowthaman PR",
  candidateEmail: "gowthaman@crearemind.in",
  candidatePhone: "+91 9876543210",
  collegeName: "Anna University",
  domain: "Frontend Development",
  roleTitle: "Frontend Development Intern",
  duration: "3 Months",
  startDate: "01 Dec 2026",
  endDate: "01 Mar 2027",
  stipend: "Unpaid / Performance-based",
  workMode: "Remote",
  mentorName: "Gowthaman PR",
  issuedDate: "01 Dec 2026",
  emailStatus: "Sent",
  status: "issued",
  timestamp: 1796750000000,
};

const BASE_PROFILE: InternProfile = {
  id: "89189497",
  name: "Gowthaman PR",
  email: "gowthaman@crearemind.in",
  phone: "+91 9876543210",
  college: "Anna University",
  department: "Frontend Development",
  role: "Frontend Development Intern",
  startDate: "01 Dec 2026",
  endDate: "01 Mar 2027",
  mentorName: "Gowthaman PR",
  mentorRole: "Head of Engineering",
  mentorEmail: "gowthaman@crearemind.in",
  bio: "Engineering Intern",
  githubUrl: "",
  linkedinUrl: "",
  portfolioUrl: "",
  emergencyContact: "—",
  skills: ["React"],
};

describe("Offer Letter Acceptance & Admin Approved Interns", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("shows Offer Letter Details and Accept Offer Letter button in InternProfileView", async () => {
    vi.spyOn(offerLettersLib, "fetchOfferLettersForIntern").mockResolvedValue([MOCK_OFFER]);
    const acceptSpy = vi
      .spyOn(offerLettersLib, "acceptOfferLetterByIntern")
      .mockResolvedValue({
        ...MOCK_OFFER,
        acceptedByIntern: true,
        acceptedAt: 1796755000000,
      });

    render(<InternProfileView profile={BASE_PROFILE} onUpdateProfile={vi.fn()} />);

    const acceptBtn = await screen.findByRole("button", { name: /Accept Offer Letter/i });
    expect(screen.getByText("Offer Letter Details")).toBeTruthy();
    expect(screen.getByText("CM-OFR-123456")).toBeTruthy();

    fireEvent.click(acceptBtn);

    await waitFor(() => {
      expect(acceptSpy).toHaveBeenCalledWith(
        "CM-OFR-123456",
        expect.any(Object),
        expect.any(Object)
      );
      expect(screen.getByText("Offer Accepted")).toBeTruthy();
    });
  });

  it("renders only accepted interns in AdminApprovedInternsView and allows Undo Accept", async () => {
    const offers: offerLettersLib.OfferLetterRecord[] = [
      { ...MOCK_OFFER, acceptedByIntern: true, acceptedAt: 1796755000000 },
      { ...MOCK_OFFER, id: "CM-OFR-999999", candidateName: "Unaccepted Candidate", acceptedByIntern: false },
    ];
    const onOfferLettersChange = vi.fn();
    const undoSpy = vi
      .spyOn(offerLettersLib, "undoOfferLetterAcceptance")
      .mockResolvedValue({
        ...MOCK_OFFER,
        acceptedByIntern: false,
        acceptedAt: undefined,
      });

    render(
      <AdminApprovedInternsView offerLetters={offers} onOfferLettersChange={onOfferLettersChange} />
    );

    expect(screen.getByText("Gowthaman PR")).toBeTruthy();
    expect(screen.queryByText("Unaccepted Candidate")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Undo Accept/i }));

    await waitFor(() => {
      expect(undoSpy).toHaveBeenCalledWith("CM-OFR-123456");
      expect(onOfferLettersChange).toHaveBeenCalledTimes(1);
    });
  });
});
