import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Mail, Phone } from 'lucide-react';
import { GlobalPageBackground, SectionReveal } from '../components/common';
import { Navigation, Footer } from '../components/layout';
import {
  organizingGroups,
  getInitials,
  getAvatarColor,
  roleRemainder,
  formatRoleSegments,
} from '../data/organizingTeam';

/**
 * Shared component for rendering an individual organizing team member card
 * with consistently formatted designation & affiliation segments across all viewports.
 */
export function OrganizingMemberCard({
  member,
  groupTitle,
  groupIdx,
  memberIdx,
  isFiveAcrossRow,
  failedPhotos,
  onPhotoError,
}) {
  const detail = roleRemainder(member.role);
  const segments = formatRoleSegments(member.role, { targeted: true });

  return (
    <motion.article
      key={`${groupTitle}-${member.name}`}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.4,
        delay: Math.min(groupIdx * 0.04 + memberIdx * 0.04, 0.4),
        ease: 'easeOut',
      }}
      className={`group relative flex-none flex flex-col rounded-3xl p-6 bg-gradient-to-b from-white/[0.06] via-white/[0.03] to-white/[0.01] border border-white/10 shadow-[0_10px_30px_-18px_rgba(0,0,0,0.85)] backdrop-blur-xl transition-all duration-300 ease-out hover:-translate-y-1 hover:border-amber-400/60 hover:shadow-[0_18px_40px_-16px_rgba(251,191,36,0.35)] overflow-hidden ${
        isFiveAcrossRow
          ? 'w-full sm:w-[calc((100%_-_1.5rem)/2)] md:w-[calc((100%_-_3rem)/3)] lg:w-[calc((100%_-_6rem)/5)] xl:w-[calc((100%_-_6rem)/5)]'
          : 'w-full sm:w-[calc((100%_-_1.5rem)/2)] lg:w-[calc((100%_-_3rem)/3)] xl:w-[calc((100%_-_4.5rem)/4)]'
      }`}
    >
      {/* Subtle gold glow on hover */}
      <div
        className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-bl from-amber-400/20 via-amber-400/10 to-transparent rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
      />

      <div className="relative z-10 flex flex-col items-center text-center space-y-4 w-full">
        {/* Avatar — photo or initials */}
        <div
          className={`relative shrink-0 ${
            isFiveAcrossRow
              ? 'w-28 h-28 sm:w-32 sm:h-32 lg:w-28 lg:h-28 xl:w-32 xl:h-32'
              : 'w-28 h-28 sm:w-32 sm:h-32'
          }`}
        >
          {member.photo && !failedPhotos.has(member.photo) ? (
            <img
              src={member.photo}
              alt={`${member.name} — ${detail}`}
              className="w-full h-full rounded-2xl object-cover border-2 border-white/15 ring-1 ring-white/10 shadow-md shadow-black/30 group-hover:border-amber-400/50 transition-colors duration-300"
              loading="lazy"
              onError={() => onPhotoError(member.photo)}
            />
          ) : (
            <div
              className={`w-full h-full rounded-2xl flex items-center justify-center font-mono font-bold text-xl sm:text-2xl border-2 ring-1 ring-white/10 ${getAvatarColor(member.name)} group-hover:scale-105 transition-transform duration-300`}
            >
              {getInitials(member.name)}
            </div>
          )}
        </div>

        {/* Name & role segments */}
        <div className="space-y-1.5 w-full">
          <h3 className="font-sans text-lg font-bold text-white tracking-tight leading-snug group-hover:text-amber-400 transition-colors duration-200">
            {member.name}
          </h3>
          {segments.length > 0 && (
            <p className="font-mono text-xs sm:text-sm text-accent-secondary/80 font-medium leading-relaxed text-center break-words">
              {segments.map((segment, index) => (
                <span key={`${segment}-${index}`} className="block">
                  {segment}
                </span>
              ))}
            </p>
          )}
        </div>

        {/* Contact Links */}
        {(member.linkedin || member.email || member.phone) && (
          <div className="flex items-center justify-center space-x-3 pt-2 w-full">
            {member.linkedin && (
              <a
                href={member.linkedin}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 rounded-xl bg-surface-1/80 border border-border-subtle hover:border-accent-primary/60 hover:bg-surface-2 text-text-secondary hover:text-white transition-all duration-200 group"
                aria-label={`${member.name} on LinkedIn`}
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z"/>
                </svg>
              </a>
            )}
            {member.email && (
              <a
                href={`mailto:${member.email}`}
                className="p-2 rounded-xl bg-surface-1/80 border border-border-subtle hover:border-emerald-400/60 hover:bg-surface-2 text-text-secondary hover:text-white transition-all duration-200 group"
                aria-label={`Email ${member.name}`}
              >
                <Mail className="w-4 h-4" />
              </a>
            )}
            {member.phone && (
              <a
                href={`tel:${member.phone.replace(/\s+/g, '')}`}
                className="p-2 rounded-xl bg-surface-1/80 border border-border-subtle hover:border-accent-secondary/60 hover:bg-surface-2 text-text-secondary hover:text-white transition-all duration-200 group"
                aria-label={`Call ${member.name}`}
              >
                <Phone className="w-4 h-4" />
              </a>
            )}
          </div>
        )}
      </div>
    </motion.article>
  );
}

export default function OrganizingTeamPage() {
  const [failedPhotos, setFailedPhotos] = useState(() => new Set());

  return (
    <div className="min-h-screen bg-bg-base text-text-primary selection:bg-accent-primary/30 selection:text-white flex flex-col justify-between relative overflow-x-hidden">
      {/* Persistent Background */}
      <GlobalPageBackground />

      {/* Navigation — same as homepage, ABOUT links back to home #about */}
      <Navigation />

      {/* Hero / Header */}
      <section id="organizing-team-hero" className="relative pt-28 sm:pt-32 pb-10 sm:pb-14 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
            className="text-center"
          >
            <h1 className="font-display text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-bold tracking-tight text-text-primary leading-[1.1] uppercase">
              Organizing Team
            </h1>
          </motion.div>
        </div>
      </section>

      {/* Designation sections — one title + one centered row each */}
      <main className="w-full relative z-10 flex-1 px-4 sm:px-6 lg:px-8 pb-20 sm:pb-24">
        <div className="max-w-7xl mx-auto space-y-14 sm:space-y-16">
          {organizingGroups.map((group, groupIdx) => {
            const isFiveAcrossRow = group.members.length === 5;

            return (
              <SectionReveal key={group.title} delay={Math.min(groupIdx * 0.05, 0.3)}>
                <section
                  id={group.title.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '')}
                  className="scroll-mt-28"
                >
                  {/* Section title — shown once, above its row */}
                  <div className="text-center space-y-3">
                    <h2 className="font-sans text-2xl sm:text-3xl font-semibold tracking-tight text-white text-balance">
                      {group.title}
                    </h2>
                    <div className="w-24 h-[2px] rounded-full bg-gradient-to-r from-accent-primary via-accent-secondary to-accent-primary mx-auto" />
                  </div>

                  {/* Member cards row */}
                  <div className="mt-8 sm:mt-10 flex flex-wrap justify-center gap-6">
                    {group.members.map((member, memberIdx) => (
                      <OrganizingMemberCard
                        key={`${group.title}-${member.name}`}
                        member={member}
                        groupTitle={group.title}
                        groupIdx={groupIdx}
                        memberIdx={memberIdx}
                        isFiveAcrossRow={isFiveAcrossRow}
                        failedPhotos={failedPhotos}
                        onPhotoError={(photo) => setFailedPhotos((prev) => new Set(prev).add(photo))}
                      />
                    ))}
                  </div>
                </section>
              </SectionReveal>
            );
          })}
        </div>
      </main>

      {/* Footer */}
      <Footer />
    </div>
  );
}
