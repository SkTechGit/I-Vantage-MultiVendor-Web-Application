"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, RotateCcw } from "lucide-react";
import { FaGithub, FaGlobe, FaInstagram, FaLinkedinIn } from "react-icons/fa6";
import type { PublicTeamMember } from "@/lib/team-public";
import TeamPortrait from "./TeamPortrait";
import styles from "./team-member-card.module.css";

const socialItems = [
  { key: "linkedin", label: "LinkedIn", Icon: FaLinkedinIn },
  { key: "instagram", label: "Instagram", Icon: FaInstagram },
  { key: "github", label: "GitHub", Icon: FaGithub },
  { key: "portfolio", label: "Website", Icon: FaGlobe },
] as const;

interface TeamMemberCardProps {
  member: PublicTeamMember;
  index: number;
  profileHref?: string | null;
  imageOverride?: string;
}

export default function TeamMemberCard({
  member,
  index,
  profileHref,
  imageOverride,
}: TeamMemberCardProps) {
  const [flipped, setFlipped] = useState(false);
  const cardRef = useRef<HTMLElement>(null);
  const frontActionRef = useRef<HTMLButtonElement>(null);
  const backActionRef = useRef<HTMLButtonElement>(null);
  const previousFlipped = useRef(false);
  const detailsId = `team-profile-details-${member.id}`;
  const style = { animationDelay: `${(index % 6) * -0.45}s` } as CSSProperties;
  const displayName = member.name || "Team member";
  const intro = member.professionalIntroduction || member.shortBio || member.about;
  const availableSocialLinks = socialItems.filter(({ key }) => member.socialLinks[key]);
  const resolvedProfileHref = profileHref === undefined
    ? `/our-team/${encodeURIComponent(member.slug)}`
    : profileHref;

  useEffect(() => {
    if (previousFlipped.current === flipped) return;
    previousFlipped.current = flipped;
    const nextAction = flipped ? backActionRef.current : frontActionRef.current;
    nextAction?.focus({ preventScroll: true });
  }, [flipped]);

  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;

    if (typeof IntersectionObserver === "undefined") {
      card.dataset.inView = "true";
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        card.dataset.inView = String(entry.isIntersecting);
      },
      { rootMargin: "80px 0px", threshold: 0.01 }
    );

    observer.observe(card);
    return () => observer.disconnect();
  }, []);

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape" && flipped) {
      event.preventDefault();
      setFlipped(false);
    }
  }

  return (
    <li className={styles.cardSlot}>
      <article
        ref={cardRef}
        className={styles.suspension}
        data-in-view="false"
        data-accent={member.cardAccentTheme}
        data-style={member.cardStyle}
        onKeyDown={handleKeyDown}
        style={style}
      >
        <div className={styles.flipScene}>
          <div className={`${styles.flipInner} ${flipped ? styles.isFlipped : ""}`}>
            <div
              className={`${styles.cardFace} ${styles.cardFront}`}
              aria-hidden={flipped}
              inert={flipped}
            >
              <div className={styles.photoFrame}>
                <TeamPortrait
                  member={member}
                  sizes="(max-width: 639px) 88vw, (max-width: 1023px) 42vw, 300px"
                  className={styles.portrait}
                  imageOverride={imageOverride}
                />
                {member.isFeatured && <span className={styles.featuredBadge}>FEATURED</span>}
                <span className={styles.memberNumber}>
                  {member.memberNumber || String(index + 1).padStart(2, "0")}
                </span>
              </div>

              <div className={styles.cardIdentity}>
                {member.recognitionLabel && <p className={styles.recognition}>{member.recognitionLabel}</p>}
                <h3>{displayName}</h3>
                {(member.designation || member.department) && (
                  <p className={styles.designation}>{member.designation || member.department}</p>
                )}
                {member.shortBio && <p className={styles.cardSummary}>{member.shortBio}</p>}
                <button
                  ref={frontActionRef}
                  type="button"
                  className={styles.textButton}
                  aria-controls={detailsId}
                  aria-expanded={flipped}
                  onClick={() => setFlipped(true)}
                >
                  View profile <ArrowRight aria-hidden="true" />
                </button>
              </div>
            </div>

            <div
              className={`${styles.cardFace} ${styles.cardBack}`}
              id={detailsId}
              aria-hidden={!flipped}
              inert={!flipped}
            >
              <div className={styles.backHeading}>
                <div>
                  {member.recognitionLabel && <p className={styles.recognition}>{member.recognitionLabel}</p>}
                  <h3>{displayName}</h3>
                  {(member.designation || member.department) && (
                    <p className={styles.backDesignation}>{member.designation || member.department}</p>
                  )}
                </div>
                <button
                  ref={backActionRef}
                  type="button"
                  className={styles.flipBackButton}
                  aria-label={`Show ${displayName}'s photo`}
                  aria-controls={detailsId}
                  onClick={() => setFlipped(false)}
                >
                  <RotateCcw aria-hidden="true" />
                </button>
              </div>

              <div className={styles.backContent}>
                {intro && <p className={styles.backIntro}>{intro}</p>}
                {member.experienceSummary && (
                  <p className={styles.backDetail}>{member.experienceSummary}</p>
                )}
                {member.skills.length > 0 && (
                  <div className={styles.backGroup}>
                    <h4>EXPERTISE</h4>
                    <ul className={styles.skillList}>
                      {member.skills.map((skill) => <li key={skill}>{skill}</li>)}
                    </ul>
                  </div>
                )}
                {member.responsibilities.length > 0 && (
                  <div className={styles.backGroup}>
                    <h4>RESPONSIBILITIES</h4>
                    <ul className={styles.responsibilityList}>
                      {member.responsibilities.slice(0, 4).map((responsibility) => (
                        <li key={responsibility}>{responsibility}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div className={styles.backFooter}>
                {availableSocialLinks.length > 0 && (
                  <div className={styles.socialLinks} role="group" aria-label={`${displayName}'s social profiles`}>
                    {availableSocialLinks.map(({ key, label, Icon }) => {
                      const href = member.socialLinks[key];
                      if (!href) return null;
                      return (
                        <a
                          key={key}
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${displayName} on ${label}`}
                        >
                          <Icon aria-hidden="true" />
                        </a>
                      );
                    })}
                  </div>
                )}
                {resolvedProfileHref ? (
                  <Link href={resolvedProfileHref} className={styles.profileLink}>
                    Full profile <ArrowUpRight aria-hidden="true" />
                  </Link>
                ) : (
                  <span className={styles.profileLink} aria-disabled="true">
                    Full profile <ArrowUpRight aria-hidden="true" />
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </article>
    </li>
  );
}
