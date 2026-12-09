import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, ...rest }: any) => (
    <a href={typeof to === "string" ? to : "#"} {...rest}>
      {children}
    </a>
  ),
}));
import { InternProfileView } from "@/components/intern/InternProfileView";
import { AdminApprovedInternsView } from "@/components/admin/AdminApprovedInternsView";
import { InternSidebar } from "@/components/intern/InternSidebar";
import type { InternProfile } from "@/lib/intern-data";
import * as offerLettersLib from "@/lib/offer-letters";
import * as internTeamsLib from "@/lib/intern-teams";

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

const COMPLETE_PROFILE: InternProfile = {
  ...BASE_PROFILE,
  avatarUrl: "data:image/jpeg;base64,abc",
  headline: "Frontend Intern",
  dateOfBirth: "2004-05-10",
  gender: "Male",
  city: "Chennai",
  country: "India",
  pincode: "600001",
  degree: "B.E.",
  graduationYear: "2027",
  githubUrl: "https://github.com/gowthaman",
  availabilityHours: "4-5 hrs/day",
  resumeUrl: "https://example.com/resume.pdf",
  tools: "VS Code",
  featuredProjectTitle: "AI Resume Screener",
};

describe("Offer Letter Acceptance & Admin Approved Interns", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("disables Accept Offer Letter until 100% Profile Strength & Profile Image are complete", async () => {
    vi.spyOn(offerLettersLib, "fetchOfferLettersForIntern").mockResolvedValue([MOCK_OFFER]);

    render(<InternProfileView profile={BASE_PROFILE} onUpdateProfile={vi.fn()} />);

    const acceptBtn = await screen.findByRole("button", { name: /Accept Offer Letter/i });
    expect((acceptBtn as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/Complete 100% Profile Strength & set a Profile Image/i)).toBeTruthy();
  });

  it("enables Accept Offer Letter at 100% Profile Strength with Profile Image", async () => {
    vi.spyOn(offerLettersLib, "fetchOfferLettersForIntern").mockResolvedValue([MOCK_OFFER]);
    const acceptSpy = vi
      .spyOn(offerLettersLib, "acceptOfferLetterByIntern")
      .mockResolvedValue({
        ...MOCK_OFFER,
        acceptedByIntern: true,
        acceptedAt: 1796755000000,
      });

    render(<InternProfileView profile={COMPLETE_PROFILE} onUpdateProfile={vi.fn()} />);

    const acceptBtn = await screen.findByRole("button", { name: /Accept Offer Letter/i });
    expect((acceptBtn as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByText("Offer Letter Details")).toBeTruthy();
    expect(screen.getByText("CM-OFR-123456")).toBeTruthy();

    fireEvent.click(acceptBtn);

    await waitFor(() => {
      expect(acceptSpy).toHaveBeenCalledWith(
        "CM-OFR-123456",
        expect.objectContaining({
          avatarUrl: "data:image/jpeg;base64,abc",
          featuredProjectTitle: "AI Resume Screener",
        }),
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

  it("opens full filled profile details modal in AdminApprovedInternsView and enlarges profile image on click", () => {
    const offers: offerLettersLib.OfferLetterRecord[] = [
      {
        ...MOCK_OFFER,
        acceptedByIntern: true,
        acceptedAt: 1796755000000,
        acceptedInternSnapshot: {
          avatarUrl: "data:image/jpeg;base64,abc",
          degree: "B.E.",
          specialization: "CSE",
          city: "Chennai",
          country: "India",
          featuredProjectTitle: "AI Resume Screener",
        },
      },
    ];

    render(
      <AdminApprovedInternsView offerLetters={offers} onOfferLettersChange={vi.fn()} />
    );

    fireEvent.click(screen.getByRole("button", { name: /Enlarge profile image of Gowthaman PR/i }));
    expect(screen.getByRole("dialog", { name: /Profile photo of Gowthaman PR/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Close enlarged photo/i }));

    fireEvent.click(screen.getByRole("button", { name: /View Details/i }));
    expect(screen.getByText("B.E.")).toBeTruthy();
    expect(screen.getByText("AI Resume Screener")).toBeTruthy();
    expect(screen.getByText("Chennai, India")).toBeTruthy();
  });

  it("allows Admin to assign a team from Approved Interns", async () => {
    const offers: offerLettersLib.OfferLetterRecord[] = [
      { ...MOCK_OFFER, acceptedByIntern: true, acceptedAt: 1796755000000 },
    ];
    vi.spyOn(internTeamsLib, "fetchInternTeamsFromCloud").mockResolvedValue([]);
    const saveTeamSpy = vi
      .spyOn(internTeamsLib, "saveInternTeamToCloud")
      .mockImplementation(async (team) => team);

    render(
      <AdminApprovedInternsView offerLetters={offers} onOfferLettersChange={vi.fn()} />
    );

    // Select intern via checkbox and open Assign Team modal
    fireEvent.click(screen.getByLabelText(/Select Gowthaman PR for team assignment/i));
    fireEvent.click(screen.getByRole("button", { name: /Assign Team \(1\)/i }));

    fireEvent.change(screen.getByPlaceholderText(/Alpha Backend Squad/i), {
      target: { value: "Alpha Squad" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Create Team/i }));

    await waitFor(() => {
      expect(saveTeamSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/Assigned Intern Teams \(1\)/i)).toBeTruthy();
    });
  });

  it("highlights Profile button with yellow border in InternSidebar until 100% profile and offer accepted", async () => {
    vi.spyOn(offerLettersLib, "fetchOfferLettersForIntern").mockResolvedValue([
      { ...MOCK_OFFER, acceptedByIntern: false },
    ]);

    const { rerender } = render(
      <InternSidebar
        currentTab="home"
        onSelectTab={vi.fn()}
        isOpenMobile={false}
        onCloseMobile={vi.fn()}
        profile={BASE_PROFILE}
        searchPageQuery=""
        onSearchPageChange={vi.fn()}
      />
    );

    const profileBtnIncomplete = screen.getAllByRole("button", { name: /Profile/i })[0];
    expect(profileBtnIncomplete.className).toContain("border-amber-400");

    vi.spyOn(offerLettersLib, "fetchOfferLettersForIntern").mockResolvedValue([
      { ...MOCK_OFFER, acceptedByIntern: true, acceptedAt: 1796755000000 },
    ]);

    rerender(
      <InternSidebar
        currentTab="home"
        onSelectTab={vi.fn()}
        isOpenMobile={false}
        onCloseMobile={vi.fn()}
        profile={COMPLETE_PROFILE}
        searchPageQuery=""
        onSearchPageChange={vi.fn()}
      />
    );

    window.dispatchEvent(new Event("creare:offer-status-changed"));

    await waitFor(() => {
      const profileBtnComplete = screen.getAllByRole("button", { name: /Profile/i })[0];
      expect(profileBtnComplete.className).not.toContain("border-amber-400");
    });
  });
});
