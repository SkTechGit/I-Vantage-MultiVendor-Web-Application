import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { getPublishedTeamMember } from "@/lib/team-public";
import TeamProfileView from "../TeamProfileView";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ slug: string }>;
}

const loadPublishedProfile = cache(getPublishedTeamMember);

function profileDescription(member: Awaited<ReturnType<typeof getPublishedTeamMember>>): string {
  if (!member) return "Meet the people behind i-VANTAGE Business Hub.";
  return (
    member.shortBio ||
    member.professionalIntroduction ||
    member.about ||
    `Meet ${member.name}, part of the i-VANTAGE team.`
  ).slice(0, 160);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const member = await loadPublishedProfile(slug);
  if (!member) {
    return {
      title: "Team Profile Not Found",
      robots: { index: false, follow: true },
    };
  }

  const title = `${member.name}${member.designation ? ` — ${member.designation}` : ""}`;
  const description = profileDescription(member);
  const canonical = `https://i-vantage.in/our-team/${member.slug}`;

  return {
    title,
    description,
    alternates: { canonical },
    robots: { index: true, follow: true },
    openGraph: {
      title,
      description,
      url: canonical,
      type: "profile",
      images: member.profileImage.url
        ? [{ url: member.profileImage.url, alt: member.profileImage.altText || member.name }]
        : [],
    },
    twitter: {
      card: member.profileImage.url ? "summary_large_image" : "summary",
      title,
      description,
      ...(member.profileImage.url ? { images: [member.profileImage.url] } : {}),
    },
  };
}

export default async function TeamMemberProfilePage({ params }: Props) {
  const { slug } = await params;
  const member = await loadPublishedProfile(slug);
  if (!member) notFound();

  const personJsonLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: member.name,
    url: `https://i-vantage.in/our-team/${member.slug}`,
    ...(member.designation ? { jobTitle: member.designation } : {}),
    ...(member.profileImage.url ? { image: member.profileImage.url } : {}),
    ...(member.socialLinks.linkedin || member.socialLinks.instagram || member.socialLinks.github || member.socialLinks.portfolio
      ? {
          sameAs: [
            member.socialLinks.linkedin,
            member.socialLinks.instagram,
            member.socialLinks.github,
            member.socialLinks.portfolio,
          ].filter((link): link is string => Boolean(link)),
        }
      : {}),
    worksFor: {
      "@type": "Organization",
      name: "i-VANTAGE Business Hub",
      url: "https://i-vantage.in",
    },
  };
  const safeJsonLd = JSON.stringify(personJsonLd).replace(/</g, "\\u003c");

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd }} />
      <TeamProfileView member={member} />
    </>
  );
}
