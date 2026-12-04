import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Award,
  BriefcaseBusiness,
} from "lucide-react";
import { FaGithub, FaGlobe, FaInstagram, FaLinkedinIn } from "react-icons/fa6";
import Container from "@/components/common/Container";
import TeamPortrait from "@/components/team/TeamPortrait";
import type { PublicTeamMember } from "@/lib/team-public";
import styles from "./team-profile.module.css";

const socialItems = [
  { key: "linkedin", label: "LinkedIn", Icon: FaLinkedinIn },
  { key: "instagram", label: "Instagram", Icon: FaInstagram },
  { key: "github", label: "GitHub", Icon: FaGithub },
  { key: "portfolio", label: "Website", Icon: FaGlobe },
] as const;

export default function TeamProfileView({ member }: { member: PublicTeamMember }) {
  const intro = member.professionalIntroduction || member.shortBio;
  const socialLinks = socialItems.filter(({ key }) => member.socialLinks[key]);
  const hasStory = Boolean(member.about || member.experienceSummary);
  const hasOtherDetails = Boolean(
    member.skills.length || member.responsibilities.length || member.achievements
  );

  return (
    <div className={styles.page}>
      <section className={styles.profileSection}>
        <Container>
          <nav className={styles.breadcrumbs} aria-label="Breadcrumb">
            <Link href="/our-team" className={styles.backLink}>
              <ArrowLeft aria-hidden="true" />
              Our Team
            </Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{member.name}</span>
          </nav>

          <div className={styles.profileGrid}>
            <div className={styles.portraitPanel} data-style={member.cardStyle}>
              {member.isFeatured && <span className={styles.featuredBadge}>FEATURED MEMBER</span>}
              <TeamPortrait
                member={member}
                className={styles.profilePortrait}
                sizes="(max-width: 767px) 88vw, (max-width: 1199px) 42vw, 520px"
              />
              {member.memberNumber && <span className={styles.memberNumber}>{member.memberNumber}</span>}
            </div>

            <div className={styles.profileCopy}>
              <p className={styles.eyebrow}>{member.recognitionLabel || "THE PEOPLE BEHIND I-VANTAGE"}</p>
              <h1>{member.name}</h1>
              {(member.designation || member.department) && (
                <p className={styles.designation}>{member.designation || member.department}</p>
              )}
              {intro && <p className={styles.intro}>{intro}</p>}

              {socialLinks.length > 0 && (
                <div className={styles.socialBlock} role="group" aria-label={`${member.name}'s social profiles`}>
                  {socialLinks.map(({ key, label, Icon }) => {
                    const href = member.socialLinks[key];
                    if (!href) return null;
                    return (
                      <a key={key} href={href} target="_blank" rel="noopener noreferrer">
                        <Icon aria-hidden="true" />
                        <span>{label}</span>
                        <ArrowUpRight aria-hidden="true" className={styles.externalIcon} />
                      </a>
                    );
                  })}
                </div>
              )}

              <Link href="/contact" className={styles.contactLink}>
                Contact i-VANTAGE <ArrowRight aria-hidden="true" />
              </Link>
            </div>
          </div>
        </Container>
      </section>

      {(hasStory || hasOtherDetails) && (
        <section className={styles.detailsSection}>
          <Container className={`${styles.detailsGrid} ${!hasStory ? styles.detailsGridSingle : ""}`}>
            {hasStory && (
              <div className={styles.detailsIntro}>
                <p className={styles.sectionEyebrow}>PROFILE</p>
                <h2>About {member.name.split(/\s+/)[0]}</h2>
                {member.about ? (
                  <p className={styles.longBio}>{member.about}</p>
                ) : intro ? (
                  <p className={styles.longBio}>{intro}</p>
                ) : null}
                {member.experienceSummary && (
                  <div className={styles.experienceCard}>
                    <BriefcaseBusiness aria-hidden="true" />
                    <p>{member.experienceSummary}</p>
                  </div>
                )}
              </div>
            )}

            {hasOtherDetails && (
              <div className={styles.detailsSide}>
                {member.skills.length > 0 && (
                  <section className={styles.detailCard} aria-labelledby="team-expertise-heading">
                    <h3 id="team-expertise-heading">Areas of expertise</h3>
                    <ul className={styles.skillList}>
                      {member.skills.map((skill) => <li key={skill}>{skill}</li>)}
                    </ul>
                  </section>
                )}

                {member.responsibilities.length > 0 && (
                  <section className={styles.detailCard} aria-labelledby="team-responsibilities-heading">
                    <h3 id="team-responsibilities-heading">Responsibilities</h3>
                    <ul className={styles.responsibilityList}>
                      {member.responsibilities.map((responsibility) => (
                        <li key={responsibility}>{responsibility}</li>
                      ))}
                    </ul>
                  </section>
                )}

                {member.achievements && (
                  <section className={styles.achievementCard} aria-labelledby="team-achievements-heading">
                    <span className={styles.achievementIcon} aria-hidden="true"><Award /></span>
                    <div>
                      <h3 id="team-achievements-heading">Highlights</h3>
                      <p>{member.achievements}</p>
                    </div>
                  </section>
                )}
              </div>
            )}
          </Container>
        </section>
      )}

      <section className={styles.closingSection}>
        <Container className={styles.closingLayout}>
          <div>
            <p className={styles.sectionEyebrow}>MEET THE TEAM</p>
            <h2>Get to know the people behind i-VANTAGE.</h2>
          </div>
          <Link href="/our-team" className={styles.directoryLink}>
            Back to Our Team <ArrowRight aria-hidden="true" />
          </Link>
        </Container>
      </section>
    </div>
  );
}
