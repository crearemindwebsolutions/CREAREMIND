import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, renderHook, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, ...rest }: any) => (
    <a href={typeof to === "string" ? to : "#"} {...rest}>
      {children}
    </a>
  ),
}));
import { InternProfileView } from "@/components/intern/InternProfileView";
import { AdminApprovedInternsView } from "@/components/admin/AdminApprovedInternsView";
import { AdminInternTeamsView } from "@/components/admin/AdminInternTeamsView";
import { InternSidebar } from "@/components/intern/InternSidebar";
import { InternTeamView } from "@/components/intern/InternTeamView";
import type { InternProfile } from "@/lib/intern-data";
import * as offerLettersLib from "@/lib/offer-letters";
import * as internTeamsLib from "@/lib/intern-teams";
import * as internCloudLib from "@/lib/intern-cloud";
import { useInternStore } from "@/lib/use-intern-store";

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

  it("merges live cloud intern profile details into AdminApprovedInternsView View Details modal", async () => {
    vi.spyOn(internCloudLib, "fetchInternWorkspaceSnapshot").mockResolvedValue({
      tasks: [],
      projects: [],
      schedule: [],
      announcements: [],
      announcementViews: {},
      attendance: [],
      resources: [],
      leaveRequests: [],
      activities: [],
      profiles: {},
      panelConfig: { ...internCloudLib.DEFAULT_INTERN_PANEL_CONFIG },
    });
    vi.spyOn(internCloudLib, "fetchCloudInternProfile").mockResolvedValue({
      ...COMPLETE_PROFILE,
      email: "gowthaman@crearemind.in",
      domain: "Frontend Development",
      deviceSpec: "MacBook Pro M3 · 16GB RAM",
      tools: "VS Code, Docker, Linear",
      featuredProjectDesc: "Built real-time analytics engine",
    });

    const offers: offerLettersLib.OfferLetterRecord[] = [
      {
        ...MOCK_OFFER,
        acceptedByIntern: true,
        acceptedAt: 1796755000000,
        acceptedInternSnapshot: {
          phone: "+91 9876543210",
          college: "Anna University",
        },
      },
    ];

    render(
      <AdminApprovedInternsView offerLetters={offers} onOfferLettersChange={vi.fn()} />
    );

    fireEvent.click(screen.getByRole("button", { name: /View Details/i }));

    await waitFor(() => {
      expect(screen.getByText("MacBook Pro M3 · 16GB RAM")).toBeTruthy();
      expect(screen.getByText("VS Code, Docker, Linear")).toBeTruthy();
      expect(screen.getByText("Built real-time analytics engine")).toBeTruthy();
    });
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
      expect(screen.queryByText(/Assigned Intern Teams/i)).toBeNull();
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

  it("displays and manages assigned teams in AdminInternTeamsView", () => {
    const sampleTeams: internTeamsLib.InternTeam[] = [
      {
        id: "TEAM-1001",
        name: "Alpha Backend Squad",
        projectTitle: "API v2",
        mentorName: "Gowthaman PR",
        leadEmail: "gowthaman@crearemind.in",
        members: [
          {
            offerId: "CM-OFR-123456",
            internId: "89189497",
            name: "Gowthaman PR",
            email: "gowthaman@crearemind.in",
            domain: "Frontend Development",
            roleTitle: "Frontend Development Intern",
          },
        ],
        createdAt: 1796755000000,
        updatedAt: 1796755000000,
      },
    ];

    render(
      <AdminInternTeamsView
        teams={sampleTeams}
        onTeamsChange={vi.fn()}
        offerLetters={[MOCK_OFFER]}
      />
    );

    expect(screen.getByText("Alpha Backend Squad")).toBeTruthy();
    expect(screen.getByText("API v2")).toBeTruthy();
    expect(screen.getByText("Gowthaman PR")).toBeTruthy();
  });

  it("displays the intern's assigned team and teammates in InternTeamView", async () => {
    const sampleTeams: internTeamsLib.InternTeam[] = [
      {
        id: "TEAM-2002",
        name: "Phoenix Product Squad",
        projectTitle: "Unified Intern Portal",
        mentorName: "Mentor Priya",
        leadEmail: "gowthaman@crearemind.in",
        members: [
          {
            offerId: "CM-OFR-123456",
            internId: "89189497",
            name: "Gowthaman PR",
            email: "gowthaman@crearemind.in",
            domain: "Frontend Development",
            roleTitle: "Frontend Development Intern",
          },
          {
            offerId: "CM-OFR-999999",
            internId: "55443322",
            name: "Ananya Verma",
            email: "ananya@crearemind.in",
            domain: "UI/UX Design",
            roleTitle: "UI/UX Design Intern",
          },
        ],
        createdAt: 1796755000000,
        updatedAt: 1796755000000,
      },
    ];

    vi.spyOn(internTeamsLib, "getStoredInternTeams").mockReturnValue(sampleTeams);
    vi.spyOn(internTeamsLib, "fetchInternTeamsFromCloud").mockResolvedValue(sampleTeams);
    vi.spyOn(offerLettersLib, "getStoredOfferLetters").mockReturnValue([MOCK_OFFER]);
    vi.spyOn(offerLettersLib, "fetchOfferLettersFromCloud").mockResolvedValue([MOCK_OFFER]);

    render(<InternTeamView profile={BASE_PROFILE} />);

    await waitFor(() => {
      expect(screen.getByText("Phoenix Product Squad")).toBeTruthy();
    });
    expect(screen.getByText(/Team ID:\s*TEAM-2002/)).toBeTruthy();
    expect(screen.getByText("Unified Intern Portal")).toBeTruthy();
    expect(screen.getByText(/Mentor Priya/)).toBeTruthy();
    expect(screen.getByText("Ananya Verma")).toBeTruthy();
    expect(screen.getByText("You are Team Lead")).toBeTruthy();
    expect(screen.getByText("You")).toBeTruthy();
  });

  it("syncs saved cloud profile in useInternStore across devices for Admin Test Mode and Intern accounts", async () => {
    try {
      window.localStorage?.clear?.();
    } catch {}
    const cloudProfile: internCloudLib.CloudInternProfile = {
      ...COMPLETE_PROFILE,
      email: "admin-test@crearemind.in",
      domain: "Test Workspace",
    };

    vi.spyOn(internCloudLib, "fetchInternWorkspaceSnapshot").mockResolvedValue({
      tasks: [],
      projects: [],
      schedule: [],
      announcements: [],
      announcementViews: {},
      attendance: [],
      resources: [],
      leaveRequests: [],
      activities: [],
      profiles: {
        "admin-test@crearemind.in__test workspace": cloudProfile,
      },
      panelConfig: { ...internCloudLib.DEFAULT_INTERN_PANEL_CONFIG },
    });
    vi.spyOn(internCloudLib, "fetchCloudInternProfile").mockResolvedValue(cloudProfile);

    const { result } = renderHook(() =>
      useInternStore({
        user: { email: "admin-test@crearemind.in" } as any,
        managedUser: {
          id: "54360931",
          name: "Gowthaman PR",
          email: "admin-test@crearemind.in",
          phone: "—",
          provider: "Google OAuth",
          role: "Super Admin",
          joinedDate: "Recently",
        },
        activeAccount: {
          accountId: "admin-test-0data",
          internId: "54360931",
          domain: "Test Workspace",
          roleTitle: "Super Admin Test Mode",
          department: "0-Data Sandbox",
          mentorName: "—",
          statusLabel: "0-Data Test Mode",
        },
      })
    );

    await waitFor(() => {
      expect(result.current.profile.avatarUrl).toBe(COMPLETE_PROFILE.avatarUrl);
      expect(result.current.profile.pincode).toBe(COMPLETE_PROFILE.pincode);
      expect(result.current.profile.resumeUrl).toBe(COMPLETE_PROFILE.resumeUrl);
    });
  });

  it("enforces 1-intern-1-team rule in AdminInternTeamsView until removed from existing team", () => {
    const firstOffer = { ...MOCK_OFFER, acceptedByIntern: true };
    const secondOffer = {
      ...MOCK_OFFER,
      id: "CM-OFR-2026-002",
      internId: "INT-002",
      candidateName: "Ananya Verma",
      candidateEmail: "ananya@example.com",
      acceptedByIntern: true,
    };
    const existingTeams: internTeamsLib.InternTeam[] = [
      {
        id: "TEAM-101",
        name: "Alpha Squad",
        members: [
          {
            offerId: firstOffer.id,
            internId: firstOffer.internId,
            name: firstOffer.candidateName,
            email: firstOffer.candidateEmail,
            domain: firstOffer.domain,
            roleTitle: firstOffer.roleTitle,
          },
        ],
        createdAt: 1796755000000,
        updatedAt: 1796755000000,
      },
    ];

    render(
      <AdminInternTeamsView
        teams={existingTeams}
        onTeamsChange={vi.fn()}
        offerLetters={[firstOffer, secondOffer]}
        adminEmail="gowtham@crearemind.in"
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Create Team/i }));

    // Intern already in Alpha Squad has checkbox disabled and shows badge
    const checkboxes = screen.getAllByRole("checkbox") as HTMLInputElement[];
    expect(checkboxes[0].disabled).toBe(true);
    expect(checkboxes[1].disabled).toBe(false);
    expect(screen.getByText("In Alpha Squad")).toBeTruthy();

    // Once removed from Alpha Squad, the intern becomes assignable again
    expect(
      internTeamsLib.findAssignedTeamForMember(
        [{ ...existingTeams[0], members: [] }],
        firstOffer.id,
        firstOffer.candidateEmail
      )
    ).toBeUndefined();
  });

  it("hides team details and shows No Team Assigned Yet for unassigned interns in InternTeamView", async () => {
    vi.spyOn(internTeamsLib, "fetchInternTeamsFromCloud").mockResolvedValue([
      {
        id: "TEAM-2002",
        name: "Phoenix Product Squad",
        members: [
          {
            offerId: "CM-OFR-2026-002",
            internId: "INT-002",
            name: "Ananya Verma",
            email: "ananya@example.com",
            domain: "Full Stack Development",
            roleTitle: "Full Stack Developer Intern",
          },
        ],
        createdAt: 1796755000000,
        updatedAt: 1796755000000,
      },
    ]);
    vi.spyOn(offerLettersLib, "fetchOfferLettersFromCloud").mockResolvedValue([MOCK_OFFER]);

    render(<InternTeamView profile={BASE_PROFILE} />);

    await waitFor(() => {
      expect(screen.getByText("No Team Assigned Yet")).toBeTruthy();
    });
    expect(screen.queryByText(/Team ID:\s*TEAM-2002/)).toBeNull();
    expect(screen.queryByText("Ananya Verma")).toBeNull();
  });
});
