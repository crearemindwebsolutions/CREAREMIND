import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { AdminInternApplicationsView } from "@/components/admin/AdminInternApplicationsView";
import type { InternshipApplication } from "@/lib/intern-applications";

const SAMPLE_APPLICATIONS: InternshipApplication[] = [
  {
    id: "CM-INT-10001",
    email: "alice@example.com",
    fullName: "Alice Johnson",
    gender: "Female",
    contactNumber: "+91 9876543210",
    country: "India",
    collegeName: "Anna University",
    qualification: "B.E. CSE",
    currentYear: "3rd Year",
    domain: "Frontend Development",
    referralSource: "LinkedIn",
    followedLinkedIn: "Yes",
    joinedWhatsApp: "Yes",
    status: "Pending Review",
    createdAt: "08 Dec 2026 at 10:00",
    timestamp: 1000,
  },
  {
    id: "CM-INT-10002",
    email: "omar@example.com",
    fullName: "Omar Hassan",
    gender: "Male",
    contactNumber: "+20 1234567890",
    country: "Egypt",
    collegeName: "Cairo University",
    qualification: "B.Sc. CS",
    currentYear: "4th Year",
    domain: "Generative AI",
    referralSource: "Instagram",
    followedLinkedIn: "Yes",
    joinedWhatsApp: "No",
    status: "Shortlisted",
    createdAt: "08 Dec 2026 at 11:00",
    timestamp: 2000,
  },
];

describe("AdminInternApplicationsView filters", () => {
  it("filters by Domain, College / University, Referral Source, Gender, Country and resets", () => {
    render(
      <AdminInternApplicationsView
        applications={SAMPLE_APPLICATIONS}
        onApplicationsChange={vi.fn()}
        onAppointInternUser={vi.fn()}
        adminEmail="admin@crearemind.in"
      />
    );

    expect(screen.getByText(/Alice Johnson/i)).toBeTruthy();
    expect(screen.getByText(/Omar Hassan/i)).toBeTruthy();

    // Filter by Country = Egypt
    fireEvent.change(screen.getByLabelText("Filter by Country"), {
      target: { value: "Egypt" },
    });
    expect(screen.queryByText(/Alice Johnson/i)).toBeNull();
    expect(screen.getByText(/Omar Hassan/i)).toBeTruthy();

    // Clear filters
    fireEvent.click(screen.getByRole("button", { name: /Clear Filters/i }));
    expect(screen.getByText(/Alice Johnson/i)).toBeTruthy();
    expect(screen.getByText(/Omar Hassan/i)).toBeTruthy();

    // Filter by College / University = Anna University
    fireEvent.change(screen.getByLabelText("Filter by College / University"), {
      target: { value: "Anna University" },
    });
    expect(screen.getByText(/Alice Johnson/i)).toBeTruthy();
    expect(screen.queryByText(/Omar Hassan/i)).toBeNull();

    // Filter by Gender = Female & Referral Source = LinkedIn
    fireEvent.change(screen.getByLabelText("Filter by Gender"), {
      target: { value: "Female" },
    });
    fireEvent.change(screen.getByLabelText("Filter by Referral Source"), {
      target: { value: "LinkedIn" },
    });
    expect(screen.getByText(/Alice Johnson/i)).toBeTruthy();

    // Switching Domain to Generative AI yields no matches with Female/Anna University
    fireEvent.change(screen.getByLabelText("Filter by Domain"), {
      target: { value: "Generative AI" },
    });
    expect(screen.getByText(/No internship applications found/i)).toBeTruthy();
  });
});
