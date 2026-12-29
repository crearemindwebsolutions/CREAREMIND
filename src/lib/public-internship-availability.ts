import type { ManagedInternDomain } from "./intern-domains";

export interface PublicInternshipAvailability {
  intakeOpen: boolean;
  acceptingApplications: boolean;
  domains: Array<ManagedInternDomain & { currentCount: number; remaining: number | null; isFull: boolean }>;
}

// No applicant identifiers or records. Failure must not be confused with an empty/open intake.
export async function fetchPublicInternshipAvailability(): Promise<PublicInternshipAvailability> {
  const response = await fetch("/api/public-internship-availability", { cache: "no-store" });
  if (!response.ok) throw new Error("Internship availability is temporarily unavailable.");
  return response.json();
}
