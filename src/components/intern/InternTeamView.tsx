import React, { useEffect, useMemo, useState } from "react";
import {
  Users,
  Briefcase,
  UserCheck,
  Mail,
  Phone,
  GraduationCap,
  Loader2,
  ShieldCheck,
  MessageCircle,
} from "lucide-react";
import type { InternProfile } from "@/lib/intern-data";
import {
  fetchInternTeamsFromCloud,
  getStoredInternTeams,
  type InternTeam,
} from "@/lib/intern-teams";
import {
  fetchOfferLettersFromCloud,
  getStoredOfferLetters,
  type OfferLetterRecord,
} from "@/lib/offer-letters";
import { supabase } from "@/integrations/supabase/client";
import { supabasePublic } from "@/lib/supabase-public";
import { sanitizeExternalUrl } from "@/lib/url-safety";
import { teamRosterKey } from "@/lib/team-acceptance";
import { ProjectBriefDownload } from "./ProjectBriefDownload";
import { AcceptTeamButton } from "./AcceptTeamButton";
import { FernlyRiseTitle } from "./fernly-theme";

interface InternTeamViewProps {
  profile: InternProfile;
  accountEmail?: string;
  readOnlyPreview?: boolean;
}

export function TeamMemberPhoto({
  name, initials, sources,
}: { name: string; initials: string; sources: string[] }) {
  const [failed, setFailed] = useState<string[]>([]);
  const src = sources.find((candidate) => !failed.includes(candidate));
  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className="h-12 w-12 rounded-xl object-cover border border-neutral-200 shrink-0"
        decoding="async"
        onError={() => setFailed((previous) => [...previous, src])}
      />
    );
  }
  return (
    <div className="grid h-12 w-12 place-items-center rounded-xl bg-neutral-900 text-white text-sm font-bold font-mono shrink-0">
      {initials}
    </div>
  );
}

export function InternTeamView({ profile, accountEmail, readOnlyPreview = false }: InternTeamViewProps) {
  const [teams, setTeams] = useState<InternTeam[]>(() => getStoredInternTeams());
  const [offers, setOffers] = useState<OfferLetterRecord[]>(() => getStoredOfferLetters());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const sync = (force = false) => {
      Promise.all([
        fetchInternTeamsFromCloud(force).catch(() => getStoredInternTeams()),
        fetchOfferLettersFromCloud().catch(() => getStoredOfferLetters()),
      ])
        .then(([cloudTeams, cloudOffers]) => {
          if (!active) return;
          setTeams(cloudTeams);
          setOffers(cloudOffers);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };

    sync(true);

    const onFocusOrVisible = () => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        sync(true);
      }
    };
    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);

    const channel = supabasePublic
      .channel(`intern_team_sync_${(profile.email || "guest").replace(/[^a-z0-9]/g, "_")}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "media" },
        (payload) => {
          const rec = payload.new as { resource_type?: string } | undefined;
          if (rec?.resource_type === "intern_team") {
            sync(true);
          }
        }
      )
      .subscribe();

    return () => {
      active = false;
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
      supabasePublic.removeChannel(channel);
    };
  }, [profile.email, profile.id]);

  const [whatsappInvite, setWhatsAppInvite] = useState<{ email: string; href: string } | null>(null);
  const [whatsappPreviewOwner, setWhatsAppPreviewOwner] = useState<string | null>(null);
  // Use the authenticated account (or intended admin preview target), not cached profile data.
  const inviteOwner = (accountEmail || "").trim().toLowerCase();
  useEffect(() => {
    setWhatsAppInvite(null);
    setWhatsAppPreviewOwner(null);
    if (!inviteOwner) return;
    let active = true;
    let running = false;
    let sessionVersion = 0;
    const check = async () => {
      if (running || !active) return;
      running = true;
      const requestVersion = sessionVersion;
      const isCurrent = () => active && requestVersion === sessionVersion;
      try {
        const { data } = await supabase.auth.getSession();
        const session = data.session;
        if (!session?.access_token || (!readOnlyPreview && session.user.email?.trim().toLowerCase() !== inviteOwner)) {
          if (isCurrent()) {
            setWhatsAppInvite(null);
            setWhatsAppPreviewOwner(null);
          }
          return;
        }
        if (readOnlyPreview) {
          const preview = await fetch("/api/intern-whatsapp-announcements", {
            method: "POST",
            headers: { Authorization: "Bearer " + session.access_token, "Content-Type": "application/json" },
            cache: "no-store",
            signal: AbortSignal.timeout(10000),
            body: JSON.stringify({ targetEmail: inviteOwner }),
          });
          if (preview.status >= 500) return;
          const state = preview.ok ? await preview.json() as { previewEligible?: boolean } : null;
          if (isCurrent()) setWhatsAppPreviewOwner(state?.previewEligible === true ? inviteOwner : null);
          return;
        }
        const res = await fetch("/api/intern-whatsapp-announcements", {
          headers: { Authorization: "Bearer " + session.access_token },
          cache: "no-store",
          signal: AbortSignal.timeout(10000),
        });
        if (res.status >= 500) return;
        const body = res.ok ? await res.json() as { invite?: unknown } : null;
        const href = typeof body?.invite === "string" && /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{20,32}$/.test(body.invite)
          ? body.invite : null;
        if (isCurrent()) setWhatsAppInvite(href ? { email: inviteOwner, href } : null);
      } catch {
        // A temporary network error should not hide an already verified, same-account invite.
        // The next successful check can still remove it if the account is no longer eligible.
      } finally {
        running = false;
      }
    };
    const onVisible = () => { if (document.visibilityState === "visible") void check(); };
    void check();
    const tick = window.setInterval(onVisible, 30_000);
    let authTick: number | undefined;
    const auth = supabase.auth.onAuthStateChange?.((_event, session) => {
      if (!session || (!readOnlyPreview && session.user.email?.trim().toLowerCase() !== inviteOwner)) {
        sessionVersion++;
        setWhatsAppInvite(null);
        setWhatsAppPreviewOwner(null);
      }
      window.clearTimeout(authTick);
      // Defer getSession until the Supabase auth callback releases its lock.
      authTick = window.setTimeout(onVisible, 0);
    });
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      window.clearInterval(tick);
      window.clearTimeout(authTick);
      auth?.data.subscription.unsubscribe();
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [inviteOwner, readOnlyPreview]);

  const myEmailLower = (accountEmail || profile.email || "").trim().toLowerCase();

  const myTeams = useMemo(
    () =>
      teams.filter((t) =>
        t.members.some(
          (m) =>
            (myEmailLower && (m.email || "").trim().toLowerCase() === myEmailLower) ||
            (!accountEmail && profile.id && m.internId === profile.id)
        )
      ),
    [teams, myEmailLower, profile.id, accountEmail]
  );

  const offerById = useMemo(() => {
    const map = new Map<string, OfferLetterRecord>();
    for (const o of offers) {
      map.set(o.id, o);
    }
    return map;
  }, [offers]);

  const photoScope = JSON.stringify(myTeams.map((team) => [team.id, teamRosterKey(team)]));
  const [teamPhotos, setTeamPhotos] = useState<{
    scope: string;
    owner: string;
    byTeam: Record<string, Record<string, string | null>>;
  } | null>(null);

  useEffect(() => {
    const targets = JSON.parse(photoScope) as Array<[string, string]>;
    if (!inviteOwner || targets.length === 0) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    let active = true;
    void (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const session = data.session;
        if (!session?.access_token || !active) return;
        if (!readOnlyPreview && session.user.email?.trim().toLowerCase() !== inviteOwner) return;
        const entries = await Promise.all(targets.map(async ([teamId]) => {
          try {
            const response = await fetch(`/api/intern-team-photos?teamId=${encodeURIComponent(teamId)}`, {
              method: readOnlyPreview ? "POST" : "GET",
              headers: {
                Authorization: "Bearer " + session.access_token,
                ...(readOnlyPreview ? { "Content-Type": "application/json" } : {}),
              },
              ...(readOnlyPreview ? { body: JSON.stringify({ targetEmail: inviteOwner }) } : {}),
              cache: "no-store",
              signal: controller.signal,
            });
            const body = response.ok ? await response.json() as { photos?: Record<string, string | null> } : null;
            return [teamId, body?.photos ?? {}] as const;
          } catch {
            return [teamId, {}] as const;
          }
        }));
        if (active) setTeamPhotos({ scope: photoScope, owner: inviteOwner, byTeam: Object.fromEntries(entries) });
      } catch {
        // Teammate cards still use their saved image or initials during outages.
      } finally {
        window.clearTimeout(timeout);
      }
    })();
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [inviteOwner, photoScope, readOnlyPreview]);

  if (loading && myTeams.length === 0) {
    return (
      <div className="rounded-2xl border border-neutral-200 bg-white p-12 text-center space-y-3">
        <Loader2 className="h-6 w-6 animate-spin mx-auto text-neutral-500" />
        <p className="text-xs text-neutral-500">Loading your assigned team...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full">
      <div className="mb-1 flex flex-wrap items-start justify-end gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-64">
          <FernlyRiseTitle text="My Team" />
          <p className="mt-1.5 text-sm text-[var(--muted-foreground)]">
            View the squad you belong to, your assigned mentor, and your teammates&apos; contact details.
          </p>
        </div>
        <div className="ml-auto flex max-w-full shrink-0 justify-end self-start empty:hidden">
          {readOnlyPreview && whatsappPreviewOwner === inviteOwner && (
            <button
              type="button"
              disabled
              title="Read-only preview. The real invite is available only in the intern’s own account."
              className="inline-flex max-w-full cursor-default items-center gap-1.5 rounded-full border border-emerald-600/30 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
            >
              <MessageCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              WhatsApp Announcements <span className="text-[10px] tracking-wide">(New)</span>
            </button>
          )}
          {!readOnlyPreview && whatsappInvite?.email === inviteOwner && (
            <a
              href={whatsappInvite.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-emerald-600/30 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:bg-emerald-950 dark:text-emerald-200"
            >
              <MessageCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              WhatsApp Announcements
              <span className="text-[10px] tracking-wide">(New)</span>
            </a>
          )}
        </div>
      </div>

      {myTeams.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-300 bg-white p-12 text-center space-y-2">
          <Users className="h-9 w-9 text-neutral-300 mx-auto" />
          <h3 className="text-sm font-bold text-neutral-900">No Team Assigned Yet</h3>
          <p className="text-xs text-neutral-500 max-w-md mx-auto">
            Once an administrator assigns you to a team from the Admin Panel, your team name,
            project focus, and teammate info will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {myTeams.map((team) => {
            const isLead = myEmailLower && team.leadEmail?.trim().toLowerCase() === myEmailLower;
            return (
              <div
                key={team.id}
                className="rounded-2xl border border-neutral-200/80 bg-white p-5 sm:p-6 shadow-xs space-y-5"
              >
                {/* Team Banner Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-100 pb-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                        <Users className="h-3 w-3" />
                        Assigned Team
                      </span>
                      <span className="font-mono text-[10px] rounded bg-neutral-100 px-2 py-0.5 text-neutral-700 font-semibold">
                        Team ID: {team.id}
                      </span>
                      {isLead && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                          <UserCheck className="h-3 w-3" />
                          You are Team Lead
                        </span>
                      )}
                    </div>

                    <h2 className="text-lg sm:text-xl font-bold text-neutral-900">
                      {team.name}
                    </h2>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-500">
                      {team.projectTitle && (
                        <span className="inline-flex items-center gap-1.5 text-neutral-700 font-medium">
                          <Briefcase className="h-3.5 w-3.5 text-neutral-400" />
                          {team.projectTitle}
                        </span>
                      )}
                      {team.mentorName && (
                        <span className="inline-flex items-center gap-1.5">
                          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                          Mentor: {team.mentorName}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                  {team.projectTitle && <ProjectBriefDownload teamId={team.id} accountEmail={accountEmail} readOnlyPreview={readOnlyPreview} />}
                  <div className="rounded-xl bg-neutral-50 border border-neutral-200/70 px-4 py-2.5 text-center shrink-0">
                    <span className="text-[10px] font-mono uppercase text-neutral-400 block">
                      Squad Size
                    </span>
                    <span className="text-lg font-bold text-neutral-900">
                      {team.members.length} {team.members.length === 1 ? "Member" : "Members"}
                    </span>
                  </div>
                  {readOnlyPreview && team.members.some((member) => member.email.trim().toLowerCase() === myEmailLower) && (
                    <div className="flex flex-col items-start gap-1">
                      <button type="button" disabled className="cursor-default rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-800 opacity-70">
                        Accept Team
                      </button>
                      <span className="text-[11px] text-neutral-500">Only the intern can accept.</span>
                    </div>
                  )}
                  {!readOnlyPreview && team.members.some((member) => member.email.trim().toLowerCase() === myEmailLower) && (
                    <AcceptTeamButton key={JSON.stringify([myEmailLower, teamRosterKey(team)])} teamId={team.id} rosterKey={teamRosterKey(team)} />
                  )}
                  </div>
                </div>

                {/* Teammate Cards */}
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-3">
                    Team Members ({team.members.length})
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {team.members.map((member) => {
                      const offer = offerById.get(member.offerId);
                      const snap = offer?.acceptedInternSnapshot;
                      const isMe =
                        myEmailLower && member.email.trim().toLowerCase() === myEmailLower;
                      const isMemberLead =
                        team.leadEmail?.trim().toLowerCase() === member.email.trim().toLowerCase();
                      const photos = teamPhotos?.scope === photoScope && teamPhotos?.owner === inviteOwner
                        ? teamPhotos.byTeam[team.id] : undefined;
                      const hasLivePhoto = !!photos && Object.hasOwn(photos, member.offerId);
                      const livePhoto = hasLivePhoto ? photos?.[member.offerId] : undefined;
                      const sources = [...new Set([
                        isMe ? profile.avatarUrl : undefined,
                        livePhoto,
                        livePhoto !== null ? snap?.avatarUrl : undefined,
                      ].filter((src): src is string => !!src))];
                      const phone = snap?.phone || offer?.candidatePhone || (isMe ? profile.phone : undefined);
                      const college = snap?.college || offer?.collegeName || (isMe ? profile.college : undefined);
                      const initials = (member.name || "IN")
                        .split(" ")
                        .filter(Boolean)
                        .map((n) => n[0])
                        .join("")
                        .slice(0, 2)
                        .toUpperCase();

                      return (
                        <div
                          key={member.offerId}
                          className={`rounded-xl border p-4 flex items-start gap-3.5 ${
                            isMe
                              ? "border-indigo-200 bg-indigo-50/25"
                              : "border-neutral-200 bg-neutral-50/40"
                          }`}
                        >
                          <TeamMemberPhoto name={member.name} initials={initials} sources={sources} />

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-bold text-neutral-900 truncate">
                                {member.name}
                              </span>
                              {isMe && (
                                <span className="rounded-full bg-neutral-900 px-2 py-0.5 text-[9.5px] font-semibold text-white">
                                  You
                                </span>
                              )}
                              {isMemberLead && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 border border-indigo-200 px-2 py-0.5 text-[9.5px] font-bold text-indigo-800">
                                  <UserCheck className="h-2.5 w-2.5" />
                                  Team Lead
                                </span>
                              )}
                            </div>

                            <p className="text-xs font-medium text-neutral-700 truncate">
                              {member.roleTitle} · {member.domain}
                            </p>

                            <div className="space-y-0.5 text-[11px] text-neutral-500 pt-0.5">
                              <p className="flex items-center gap-1.5 truncate">
                                <Mail className="h-3 w-3 text-neutral-400 shrink-0" />
                                <span className="truncate">{member.email}</span>
                              </p>
                              {phone && phone !== "—" && (
                                <p className="flex items-center gap-1.5 truncate">
                                  <Phone className="h-3 w-3 text-neutral-400 shrink-0" />
                                  <span>{phone}</span>
                                </p>
                              )}
                              {college && college !== "—" && (
                                <p className="flex items-center gap-1.5 truncate">
                                  <GraduationCap className="h-3 w-3 text-neutral-400 shrink-0" />
                                  <span className="truncate">{college}</span>
                                </p>
                              )}
                            </div>

                            {(snap?.githubUrl || snap?.linkedinUrl || snap?.portfolioUrl) && (
                              <div className="flex flex-wrap items-center gap-2.5 pt-1 text-[11px]">
                                {sanitizeExternalUrl(snap.githubUrl) && (
                                  <a
                                    href={sanitizeExternalUrl(snap.githubUrl)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-neutral-700 underline hover:text-neutral-900"
                                  >
                                    GitHub
                                  </a>
                                )}
                                {sanitizeExternalUrl(snap.linkedinUrl) && (
                                  <a
                                    href={sanitizeExternalUrl(snap.linkedinUrl)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-blue-700 underline hover:text-blue-900"
                                  >
                                    LinkedIn
                                  </a>
                                )}
                                {sanitizeExternalUrl(snap.portfolioUrl) && (
                                  <a
                                    href={sanitizeExternalUrl(snap.portfolioUrl)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-emerald-700 underline hover:text-emerald-900"
                                  >
                                    Portfolio
                                  </a>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
