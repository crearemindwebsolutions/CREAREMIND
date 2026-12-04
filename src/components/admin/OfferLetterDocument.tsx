import React, { forwardRef } from "react";
import { Globe, Mail, Laptop, Settings, TrendingUp, Users } from "lucide-react";
import type { OfferLetterRecord } from "@/lib/offer-letters";
import { formatOfferIssueDate, formatOfferPeriodDate } from "@/lib/offer-letter.utils";
import { OFFER_CANVAS_HEIGHT, OFFER_CANVAS_WIDTH } from "@/lib/offer-letter.export";

interface OfferLetterDocumentProps {
  record: OfferLetterRecord;
}

/**
 * Official Creare Mind Internship Offer Letter on a fixed 864x1226 A4 portrait canvas.
 * Typography, font sizes, and spacing match the Canva PDF specification 1:1.
 */
export const OfferLetterDocument = forwardRef<HTMLDivElement, OfferLetterDocumentProps>(
  function OfferLetterDocument({ record }, ref) {
    const roleDisplay = record.roleTitle || `${record.domain} Intern`;
    const locationDisplay = record.workMode || "Virtual";
    const stipendDisplay =
      !record.stipend || record.stipend === "Performance-Based / Certification Track"
        ? "(Performance based)"
        : record.stipend;

    return (
      <div
        ref={ref}
        className="printable-document-paper relative flex flex-col justify-between overflow-hidden bg-white text-[#1a1a1a]"
        style={{
          width: `${OFFER_CANVAS_WIDTH}px`,
          height: `${OFFER_CANVAS_HEIGHT}px`,
          minWidth: `${OFFER_CANVAS_WIDTH}px`,
          minHeight: `${OFFER_CANVAS_HEIGHT}px`,
          printColorAdjust: "exact",
          WebkitPrintColorAdjust: "exact",
          fontFamily: "Arial, 'Helvetica Neue', sans-serif",
        }}
      >
        {/* Top Section: Letterhead + Body */}
        <div>
          {/* Top Letterhead (matches y=59.5..150) */}
          <div className="px-[44px] pt-[46px] pb-[20px]">
            <div className="flex items-center justify-between gap-4">
              {/* Brand Logo + Tagline */}
              <div className="flex flex-col">
                <div className="flex items-center gap-[14px]">
                  <img
                    src="/offer-assets/cm-logo.png"
                    alt="CM Logo"
                    className="h-[52px] w-auto shrink-0 object-contain"
                  />
                  <div className="text-[46px] font-bold tracking-[0.02em] leading-none">
                    <span className="text-[#0F2744]">CREARE </span>
                    <span className="text-[#8B122B]">MIND</span>
                  </div>
                </div>
                <p className="mt-[12px] pl-[12px] text-[11.5px] font-bold uppercase tracking-[0.26em] text-[#1F2937]">
                  WHERE IDEAS BECOME ICONIC DIGITAL PRODUCTS
                </p>
              </div>

              {/* Vertical Divider + Contact Details */}
              <div className="flex items-center border-l border-neutral-400 pl-[24px] py-[6px]">
                <div className="space-y-[12px] text-[15px] text-[#374151] font-normal">
                  <div className="flex items-center gap-[12px]">
                    <span className="inline-flex h-[26px] w-[26px] items-center justify-center rounded-full bg-[#8B122B] text-white shrink-0">
                      <Globe className="h-[15px] w-[15px]" />
                    </span>
                    <span>www.crearemind.in</span>
                  </div>
                  <div className="flex items-center gap-[12px]">
                    <span className="inline-flex h-[26px] w-[26px] items-center justify-center rounded-full bg-[#8B122B] text-white shrink-0">
                      <Mail className="h-[15px] w-[15px]" />
                    </span>
                    <span>career@crearemind.in</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Header Divider with Right Angled Burgundy Accent */}
          <div className="relative h-[2px] w-full bg-[#0F2744]">
            <div
              className="absolute right-0 top-0 h-[12px] w-[180px] bg-gradient-to-r from-[#2D0912] to-[#7C1429]"
              style={{ clipPath: "polygon(0 0, 100% 0, 100% 100%, 12px 100%)" }}
            />
          </div>

          {/* Main Letter Content Area with Subtle Center Watermark */}
          <div className="relative px-[39px] pt-[36px] pb-[12px]">
            {/* Subtle CM Watermark */}
            <div
              className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.06] select-none"
              aria-hidden="true"
            >
              <img
                src="/offer-assets/cm-logo.png"
                alt=""
                className="w-[340px] h-auto object-contain"
              />
            </div>

            {/* Sub-header Metadata Row (matches y=215..278) */}
            <div className="relative z-10 flex items-start justify-between gap-4">
              <div className="pl-[6px] text-[12px] font-normal uppercase tracking-[0.04em] leading-[1.9] text-neutral-400">
                <p>EMPOWERING</p>
                <p>THE NEXT</p>
                <p>GENERATION</p>
              </div>
              <div className="text-left text-[14.5px] leading-[1.7] text-[#111111] font-bold min-w-[205px] pr-[12px]">
                <p>Date: {formatOfferIssueDate(record.issuedDate)}</p>
                <p>Offer ID: {record.id}</p>
              </div>
            </div>

            {/* Document Title (matches y=299, size=25.3px) */}
            <div className="relative z-10 mt-[14px] mb-[36px] text-center">
              <h1 className="inline-block border-b border-neutral-500 pb-[8px] px-[24px] text-[25px] font-bold uppercase tracking-[0.02em] text-[#111111]">
                INTERNSHIP OFFER LETTER
              </h1>
            </div>

            {/* Salutation & Body Copy (matches size=20px salutation, size=18.5px body, line-height 24px) */}
            <div className="relative z-10 text-[18.2px] leading-[24.5px] text-[#1a1a1a]">
              <p className="font-bold text-[#111111] text-[20px] mb-[22px]">
                Dear {record.candidateName},
              </p>

              <p className="mb-[14px]">
                We are pleased to offer you the position of{" "}
                <strong className="font-bold text-[#111111]">
                  {roleDisplay} at CREARE MIND.
                </strong>{" "}
                We are excited to welcome you to our virtual internship program and look forward to
                supporting your learning and professional development. You are required to complete
                all assigned tasks on the CREARE MIND platform via the internship dashboard. Upon
                successful completion of all internship requirements, you will be awarded an
                Internship Completion Certificate in recognition of your dedication and
                achievements.
              </p>

              <p className="mb-[24px]">
                We are confident that this internship will be a valuable step in your career
                journey and we look forward to seeing your growth and success with{" "}
                <strong className="font-bold text-[#111111]">CREARE MIND</strong>.
              </p>

              {/* Offer Details List (matches y=660..800, size=18.5px, 24px line-height) */}
              <div className="space-y-[1px] text-[18.2px] leading-[24px] mb-[22px]">
                <p>
                  <strong className="font-bold text-[#111111]">Position:</strong> {roleDisplay}
                </p>
                <p>
                  <strong className="font-bold text-[#111111]">Duration:</strong> {record.duration}
                </p>
                <p>
                  <strong className="font-bold text-[#111111]">Start Date:</strong>{" "}
                  {formatOfferPeriodDate(record.startDate)}
                </p>
                <p>
                  <strong className="font-bold text-[#111111]">End Date:</strong>{" "}
                  {formatOfferPeriodDate(record.endDate)}
                </p>
                <p>
                  <strong className="font-bold text-[#111111]">Location:</strong> {locationDisplay}
                </p>
                <p>
                  <strong className="font-bold text-[#111111]">Stipend:</strong> {stipendDisplay}
                </p>
              </div>

              {record.customNote && (
                <p className="mb-[14px] rounded border border-neutral-200 bg-neutral-50/90 px-[12px] py-[8px] text-[14px] leading-[20px] text-[#374151]">
                  <strong className="text-[#111111]">Note:</strong> {record.customNote}
                </p>
              )}

              <div className="space-y-[4px]">
                <p>
                  Welcome to the <strong className="font-bold text-[#111111]">CREARE MIND</strong>{" "}
                  community!
                </p>
                <p className="text-[19.5px]">Best Regards,</p>
              </div>
            </div>

            {/* Signature & Official Stamps Row */}
            <div className="relative z-10 mt-[64px] flex items-end justify-between gap-6">
              {/* Founder Signature (centered around x=112) */}
              <div className="pl-[48px] text-center">
                <img
                  src="/offer-assets/gowthaman-signature.png"
                  alt="Gowthaman PR Signature"
                  width={130}
                  height={54}
                  loading="eager"
                  decoding="sync"
                  className="mx-auto h-[54px] w-[130px] object-contain mix-blend-multiply"
                />
                <p className="text-[16px] font-bold text-[#111111] leading-[1.25] mt-[4px]">
                  Gowthaman PR
                </p>
                <p className="text-[16px] font-bold text-[#111111] leading-[1.25]">
                  Founder &amp; CTO
                </p>
              </div>

              {/* Official Seals: Company Stamp + MSME Badge */}
              <div className="flex items-center gap-[30px] pr-[12px] shrink-0">
                <img
                  src="/offer-assets/company-stamp.jpg"
                  alt="Creare Mind Web Solutions Seal"
                  width={112}
                  height={112}
                  loading="eager"
                  decoding="sync"
                  className="h-[112px] w-[112px] shrink-0 object-contain mix-blend-multiply"
                />
                <img
                  src="/offer-assets/msme-badge.png"
                  alt="MSME Registered"
                  width={140}
                  height={112}
                  loading="eager"
                  decoding="sync"
                  className="h-[112px] w-[140px] shrink-0 object-contain mix-blend-multiply"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Feature Strip + Corner Ribbon */}
        <div className="relative pt-[8px] pb-[52px] px-[44px]">
          <div className="relative z-10 border-t border-neutral-300 pt-[18px] mr-[96px]">
            <div className="flex items-center justify-between gap-4 text-[13.5px] font-normal text-[#1F2937] pr-[52px]">
              <div className="flex items-center gap-[8px]">
                <Laptop className="h-[18px] w-[18px] text-[#8B122B] shrink-0" />
                <span>Virtual Learning</span>
              </div>
              <span className="h-[18px] w-px bg-neutral-300" />
              <div className="flex items-center gap-[8px]">
                <Settings className="h-[18px] w-[18px] text-[#8B122B] shrink-0" />
                <span>Hands-on Projects</span>
              </div>
              <span className="h-[18px] w-px bg-neutral-300" />
              <div className="flex items-center gap-[8px]">
                <TrendingUp className="h-[18px] w-[18px] text-[#8B122B] shrink-0" />
                <span>Skill Development</span>
              </div>
              <span className="h-[18px] w-px bg-neutral-300" />
              <div className="flex items-center gap-[8px]">
                <Users className="h-[18px] w-[18px] text-[#8B122B] shrink-0" />
                <span>Career Growth</span>
              </div>
            </div>
          </div>

          {/* Bottom-Right Corner Ribbon Asset + Tagline */}
          <div
            className="pointer-events-none absolute right-0 bottom-0 z-0 h-[108px] w-[224px] select-none"
            aria-hidden="true"
          >
            <img
              src="/offer-assets/corner-ribbon.png"
              alt=""
              className="h-full w-full object-contain object-right-bottom mix-blend-multiply"
            />
            <div className="absolute right-[16px] bottom-[9px] flex flex-col items-end text-right text-white">
              <span className="text-[8.5px] font-bold uppercase tracking-[0.22em] text-neutral-300">
                SKILLS TODAY
              </span>
              <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-white mt-[2px]">
                A BRIGHTER TOMORROW
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }
);
