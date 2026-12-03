import React from "react";
import type { OfferLetterRecord } from "@/lib/offer-letters";

interface OfferLetterDocumentProps {
  record: OfferLetterRecord;
}

export function OfferLetterDocument({ record }: OfferLetterDocumentProps) {
  return (
    <div className="mx-auto max-w-3xl rounded-2xl border border-neutral-200 bg-white p-8 sm:p-12 text-neutral-900 shadow-sm print:border-0 print:shadow-none print:p-6">
      {/* Letterhead */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-2 border-neutral-900 pb-6">
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-xl bg-neutral-900 text-white font-mono text-sm font-black">
            CM
          </div>
          <div>
            <h2 className="font-heading text-lg font-bold tracking-tight text-neutral-900">
              CREARE MIND
            </h2>
            <p className="font-mono text-[10px] uppercase tracking-widest text-neutral-500">
              Studio &amp; Software Engineering · crearemind.in · career@crearemind.in
            </p>
          </div>
        </div>

        <div className="text-left sm:text-right font-mono text-[11px] text-neutral-600 space-y-0.5">
          <p className="font-bold text-neutral-900">REF: {record.id}</p>
          <p>Date: {record.issuedDate}</p>
          {record.applicationId && <p>App ID: {record.applicationId}</p>}
        </div>
      </div>

      {/* Title */}
      <div className="my-8 text-center">
        <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-neutral-400 mb-1">
          Official Appointment Document
        </p>
        <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-neutral-900">
          INTERNSHIP OFFER LETTER
        </h1>
      </div>

      {/* Recipient Block */}
      <div className="mb-6 rounded-xl border border-neutral-200 bg-[#FAF8F5] p-4 sm:p-5 text-xs sm:text-sm space-y-1">
        <p className="font-mono text-[10px] uppercase tracking-wider text-neutral-400">
          To Candidate
        </p>
        <p className="font-bold text-base text-neutral-900">{record.candidateName}</p>
        <p className="text-neutral-600">{record.candidateEmail}</p>
        {record.collegeName && record.collegeName !== "—" && (
          <p className="text-neutral-600">{record.collegeName}</p>
        )}
      </div>

      {/* Body Copy */}
      <div className="space-y-4 font-sans text-xs sm:text-sm text-neutral-700 leading-relaxed">
        <p>
          Dear <strong className="text-neutral-900">{record.candidateName}</strong>,
        </p>
        <p>
          We are delighted to offer you the position of{" "}
          <strong className="text-neutral-900">{record.roleTitle}</strong> in the{" "}
          <strong className="text-neutral-900">{record.domain}</strong> division at{" "}
          <strong className="text-neutral-900">Creare Mind Studio &amp; Engineering</strong>.
          Your skills, enthusiasm, and academic background stood out during our evaluation,
          and we look forward to mentoring you on live studio systems.
        </p>

        {/* Terms Table */}
        <div className="my-6 rounded-xl border border-neutral-200 overflow-hidden">
          <table className="w-full text-left text-xs">
            <tbody className="divide-y divide-neutral-200">
              <tr className="bg-neutral-50/70">
                <th className="px-4 py-2.5 font-semibold text-neutral-600 w-44">Role / Title</th>
                <td className="px-4 py-2.5 font-semibold text-neutral-900">{record.roleTitle}</td>
              </tr>
              <tr>
                <th className="px-4 py-2.5 font-semibold text-neutral-600">Domain Track</th>
                <td className="px-4 py-2.5 text-neutral-900">{record.domain}</td>
              </tr>
              <tr className="bg-neutral-50/70">
                <th className="px-4 py-2.5 font-semibold text-neutral-600">Duration</th>
                <td className="px-4 py-2.5 text-neutral-900">
                  {record.duration} ({record.startDate} — {record.endDate})
                </td>
              </tr>
              <tr>
                <th className="px-4 py-2.5 font-semibold text-neutral-600">Work Mode</th>
                <td className="px-4 py-2.5 text-neutral-900">{record.workMode}</td>
              </tr>
              <tr className="bg-neutral-50/70">
                <th className="px-4 py-2.5 font-semibold text-neutral-600">Compensation / Track</th>
                <td className="px-4 py-2.5 text-neutral-900">{record.stipend}</td>
              </tr>
              <tr>
                <th className="px-4 py-2.5 font-semibold text-neutral-600">Reporting Mentor</th>
                <td className="px-4 py-2.5 text-neutral-900">{record.mentorName}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <p>
          During your tenure, you will collaborate on <strong>3+ practical projects</strong> and a
          final-week capstone deliverable via the official{" "}
          <span className="font-mono text-xs font-semibold text-neutral-900">crearemind.in/intern</span>{" "}
          workspace. Upon successful completion and mentor evaluation, you will be awarded:
        </p>

        <ul className="list-disc pl-5 space-y-1 text-neutral-700">
          <li>Official Program Completion &amp; Industrial Internship Certificate</li>
          <li>Performance-based Letter of Recommendation (LoR)</li>
          <li>Direct Portfolio &amp; Resume Review with Studio Leadership</li>
        </ul>

        {record.customNote && (
          <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-3 text-xs text-neutral-700">
            <strong className="text-neutral-900">Special Note:</strong> {record.customNote}
          </div>
        )}

        <p>
          Please sign in to your Intern Workspace at{" "}
          <span className="font-mono text-xs font-semibold text-neutral-900">
            https://crearemind.in/auth?redirect=/intern
          </span>{" "}
          using your registered email (<span className="font-mono text-xs">{record.candidateEmail}</span>) to begin onboarding.
        </p>
      </div>

      {/* Signature */}
      <div className="mt-10 pt-6 border-t border-neutral-200 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
        <div>
          <p className="font-serif italic text-xl text-neutral-900">Gowthaman PR</p>
          <p className="text-xs font-bold text-neutral-900 mt-1">Gowthaman PR</p>
          <p className="text-[11px] text-neutral-500">Founder &amp; Head of Engineering</p>
          <p className="text-[11px] text-neutral-500">Creare Mind Studio · career@crearemind.in</p>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-2.5 text-[11px] text-emerald-800 font-mono">
          <p className="font-bold">VERIFIED CREDENTIAL</p>
          <p>ID: {record.id}</p>
        </div>
      </div>
    </div>
  );
}
