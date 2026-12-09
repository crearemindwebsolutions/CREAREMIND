import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { InternProfileView } from "@/components/intern/InternProfileView";
import type { InternProfile } from "@/lib/intern-data";

const BASE_PROFILE: InternProfile = {
  id: "89189497",
  name: "Pirem Anandh N",
  email: "piremanandh@gmail.com",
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
  portfolioUrl: "https://crearemind.in",
  emergencyContact: "—",
  skills: ["React", "TypeScript"],
};

describe("InternProfileView extended fields", () => {
  it("renders all expanded sections and auto-saves updated fields without manual save button", async () => {
    const onUpdateProfile = vi.fn();
    render(
      <InternProfileView profile={BASE_PROFILE} onUpdateProfile={onUpdateProfile} />
    );

    expect(screen.getByText("Profile Strength")).toBeTruthy();
    const initialPctText = screen.getByText(/%$/).textContent;

    expect(screen.getByText("Personal & Identity Details")).toBeTruthy();
    expect(screen.getByText("Contact, Location & Address Details")).toBeTruthy();
    expect(screen.queryByText("Emergency Contact Number")).toBeNull();
    expect(screen.queryByText("Emergency Contact Name")).toBeNull();
    expect(screen.queryByText("Relationship")).toBeNull();
    expect(screen.getByPlaceholderText("e.g. 637001")).toBeTruthy();
    expect(screen.getByText("Academic & Education Details")).toBeTruthy();
    expect(screen.getByText("Work Preferences & Logistics")).toBeTruthy();
    expect(screen.getByText("Portfolio, Social Links & Resume")).toBeTruthy();
    expect(screen.getByLabelText("Upload resume file")).toBeTruthy();
    expect(screen.queryByText("Blood Group")).toBeNull();
    expect(screen.queryByText("Preferred Pronouns")).toBeNull();
    expect(screen.queryByText("WhatsApp Number")).toBeNull();
    expect(screen.queryByText("Timezone")).toBeNull();
    expect(screen.queryByText("Roll / Register Number")).toBeNull();
    expect(screen.queryByText("Preferred Working Slot")).toBeNull();
    expect(screen.queryByText(/LeetCode/i)).toBeNull();
    expect(screen.getByText("Technical Skills, Tools & Certifications")).toBeTruthy();
    expect(screen.getByText("Featured Project Showcase (Optional)")).toBeTruthy();

    fireEvent.change(
      screen.getByPlaceholderText("e.g. Frontend Engineering Intern · Final Year CSE"),
      { target: { value: "Fullstack Intern" } }
    );
    fireEvent.change(screen.getByPlaceholderText("e.g. Chennai"), {
      target: { value: "Coimbatore" },
    });
    fireEvent.change(screen.getByPlaceholderText("e.g. India"), {
      target: { value: "India" },
    });
    fireEvent.change(screen.getByPlaceholderText("e.g. 637001"), {
      target: { value: "637001" },
    });
    fireEvent.change(screen.getByPlaceholderText("e.g. 2027"), {
      target: { value: "2027" },
    });
    fireEvent.change(screen.getByPlaceholderText("e.g. AI Resume Screener"), {
      target: { value: "Smart Portfolio" },
    });

    const updatedPctText = screen.getByText(/%$/).textContent;
    expect(updatedPctText).not.toBe(initialPctText);

    // Quick-add skill button
    fireEvent.click(screen.getByRole("button", { name: "+ Docker" }));

    expect(screen.queryByRole("button", { name: /Save Profile/i })).toBeNull();

    await waitFor(
      () => {
        expect(onUpdateProfile).toHaveBeenCalled();
        const payload = onUpdateProfile.mock.calls.at(-1)?.[0];
        expect(payload.headline).toBe("Fullstack Intern");
        expect(payload.city).toBe("Coimbatore");
        expect(payload.graduationYear).toBe("2027");
        expect(payload.featuredProjectTitle).toBe("Smart Portfolio");
        expect(payload.skills).toContain("Docker");
      },
      { timeout: 2000 }
    );
  });
});
