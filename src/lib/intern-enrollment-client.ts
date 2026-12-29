import { supabase } from "@/integrations/supabase/client";
import type { InternshipApplication } from "./intern-applications";
import type { OfferLetterRecord } from "./offer-letters";

export interface InternEnrollment {
  role: "Intern" | "Super Admin" | "Customer";
  applications: InternshipApplication[];
  offerLetters: OfferLetterRecord[];
  multiDomainHold: boolean;
}
/** No email or ID is sent. Expected identity protects against stale browser account switches. */
export async function fetchOwnInternEnrollment(expectedEmail: string): Promise<InternEnrollment> {
  const email=expectedEmail.trim().toLowerCase();
  const {data:{session}}=await supabase.auth.getSession();
  if (!email || !session?.access_token || session.user.email?.trim().toLowerCase()!==email)
    throw new Error("Enrollment identity changed");
  const res=await fetch("/api/intern-enrollment",{headers:{Authorization:"Bearer "+session.access_token},cache:"no-store"});
  if (!res.ok) throw new Error("Enrollment unavailable");
  const body=await res.json() as InternEnrollment;
  const {data:{session:current}}=await supabase.auth.getSession();
  if (current?.user.id!==session.user.id || current?.user.email?.trim().toLowerCase()!==email)
    throw new Error("Enrollment identity changed");
  if (!["Intern","Super Admin","Customer"].includes(body.role) || !Array.isArray(body.applications) ||
      !Array.isArray(body.offerLetters) || typeof body.multiDomainHold !== "boolean" ||
      body.applications.some(a=>a.email?.trim().toLowerCase()!==email) ||
      body.offerLetters.some(o=>o.candidateEmail?.trim().toLowerCase()!==email)) throw new Error("Invalid enrollment response");
  return body;
}
