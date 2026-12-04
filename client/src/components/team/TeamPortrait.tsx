"use client";

import Image from "next/image";
import { Users } from "lucide-react";
import { useState } from "react";
import type { PublicTeamMember } from "@/lib/team-public";
import styles from "./team-portrait.module.css";

interface TeamPortraitProps {
  member: PublicTeamMember;
  className?: string;
  sizes: string;
  imageOverride?: string;
}

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase() ?? "")
    .join("");
}

export default function TeamPortrait({
  member,
  className = "",
  sizes,
  imageOverride,
}: TeamPortraitProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const imageUrl = imageOverride || member.profileImage.url;
  const showImage = Boolean(imageUrl && failedUrl !== imageUrl);

  return (
    <div className={`${styles.frame} ${className}`}>
      {showImage && imageUrl ? (
        <Image
          src={imageUrl}
          alt={member.profileImage.altText || member.name}
          fill
          sizes={sizes}
          className={styles.image}
          style={{
            objectPosition: `${member.profileImage.focalPosition.x}% ${member.profileImage.focalPosition.y}%`,
          }}
          onError={() => setFailedUrl(imageUrl)}
          unoptimized={Boolean(imageOverride?.startsWith("blob:"))}
        />
      ) : (
        <div
          className={styles.fallback}
          role="img"
          aria-label={`${member.name || "Team member"} profile photo unavailable`}
        >
          {initials(member.name) || <Users aria-hidden="true" className="h-12 w-12" />}
        </div>
      )}
    </div>
  );
}
