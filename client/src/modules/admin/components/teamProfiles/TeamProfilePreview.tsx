"use client";

import TeamMemberCard from "@/components/team/TeamMemberCard";
import type { PublicTeamMember } from "@/lib/team-public";
import type { AdminTeamProfile, TeamProfilePayload } from "./team-profiles.api";
import styles from "./team-profiles.module.css";

interface TeamProfilePreviewProps {
  values: TeamProfilePayload;
  profile?: AdminTeamProfile | null;
  imagePreviewUrl?: string | null;
}

export default function TeamProfilePreview({
  values,
  profile,
  imagePreviewUrl,
}: TeamProfilePreviewProps) {
  const previewMember: PublicTeamMember = {
    id: profile?.id ?? "team-profile-preview",
    name: values.name,
    slug: profile?.slug ?? "preview",
    designation: values.designation,
    department: values.department,
    shortBio: values.shortBio,
    about: values.about,
    professionalIntroduction: values.professionalIntroduction,
    experienceSummary: values.experienceSummary,
    achievements: values.achievements,
    skills: values.skills,
    responsibilities: values.responsibilities,
    memberNumber: values.memberNumber,
    recognitionLabel: values.recognitionLabel,
    profileImage: {
      url: profile?.profileImage.url || undefined,
      altText: values.profileImage.altText || values.name || "Team member portrait",
      width: profile?.profileImage.width,
      height: profile?.profileImage.height,
      focalPosition: values.profileImage.focalPosition,
    },
    socialLinks: values.socialLinks,
    isFeatured: values.isFeatured,
    displayOrder: values.displayOrder,
    cardStyle: values.cardStyle,
    cardAccentTheme: values.cardAccentTheme,
  };

  return (
    <section className={styles.previewPanel} aria-labelledby="team-profile-preview-heading">
      <div className={styles.previewHeader}>
        <div>
          <p className={styles.formEyebrow}>LIVE PREVIEW</p>
          <h2 id="team-profile-preview-heading">Public card</h2>
        </div>
        <span className={styles.previewStatus}>Live updates</span>
      </div>
      <p className={styles.previewHint}>Updates as you edit. Flip the card to review its details side; save when you are ready.</p>
      <ul className={styles.previewStage}>
        <TeamMemberCard
          member={previewMember}
          index={0}
          profileHref={null}
          imageOverride={imagePreviewUrl || undefined}
        />
      </ul>
    </section>
  );
}
