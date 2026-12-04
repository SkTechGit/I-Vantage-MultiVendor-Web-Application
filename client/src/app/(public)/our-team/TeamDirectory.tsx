"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, RotateCcw, Users } from "lucide-react";
import Container from "@/components/common/Container";
import TeamMemberCard from "@/components/team/TeamMemberCard";
import { readPublicTeamMembers, type PublicTeamMember } from "@/lib/team-public";
import styles from "./team-directory.module.css";

export default function TeamDirectory() {
  const [members, setMembers] = useState<PublicTeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadMembers() {
      setLoading(true);
      setError(null);

      try {
        const response = await fetch("/api/v1/team", {
          headers: { Accept: "application/json" },
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`Team profiles could not be loaded (HTTP ${response.status}).`);
        }

        setMembers(readPublicTeamMembers(await response.json()));
      } catch (loadError) {
        if (controller.signal.aborted) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Team profiles could not be loaded. Please try again."
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadMembers();
    return () => controller.abort();
  }, [attempt]);

  return (
    <div className={styles.page}>
      <section className={styles.hero}>
        <div className={styles.heroGlowLeft} aria-hidden="true" />
        <div className={styles.heroGlowRight} aria-hidden="true" />
        <Container className={styles.heroContent}>
          <p className={styles.eyebrow}>THE PEOPLE BEHIND I-VANTAGE</p>
          <h1 className={styles.heroTitle}>Meet the people behind the work.</h1>
          <p className={styles.heroSubtitle}>
            Different skills. Shared vision. One team building meaningful business experiences.
          </p>
          <p className={styles.heroSupport}>
            Discover the people, ideas and expertise that help power i-VANTAGE.
          </p>
          {!loading && !error && members.length > 0 && (
            <p className={styles.memberCount} aria-live="polite">
              <Users aria-hidden="true" />
              {members.length} {members.length === 1 ? "published profile" : "published profiles"}
            </p>
          )}
        </Container>
      </section>

      <section
        aria-label="i-VANTAGE team members"
        aria-busy={loading}
        className={styles.directorySection}
      >
        <Container>
          <div className={styles.sectionHeading}>
            <p className={styles.sectionEyebrow}>OUR PEOPLE</p>
            <h2>Different people. A shared purpose.</h2>
            <p>Open a card to learn more about each person and the work they do.</p>
          </div>

          {loading ? (
            <div className={styles.loadingGrid} role="status" aria-label="Loading team profiles">
              {[0, 1, 2].map((item) => (
                <div key={item} className={styles.loadingCard} aria-hidden="true">
                  <span className={styles.loadingPhoto} />
                  <span className={styles.loadingLine} />
                  <span className={styles.loadingShortLine} />
                  <span className={styles.loadingAction} />
                </div>
              ))}
              <span className={styles.visuallyHidden}>Loading published team profiles.</span>
            </div>
          ) : error ? (
            <div className={styles.stateCard} role="alert">
              <span className={styles.stateIcon} aria-hidden="true">
                <Users />
              </span>
              <h2>Team profiles are unavailable</h2>
              <p>{error}</p>
              <button
                type="button"
                onClick={() => setAttempt((value) => value + 1)}
                className={styles.primaryButton}
              >
                <RotateCcw aria-hidden="true" />
                Try again
              </button>
            </div>
          ) : members.length === 0 ? (
            <div className={styles.stateCard}>
              <span className={styles.stateIcon} aria-hidden="true">
                <Users />
              </span>
              <h2>Our team is growing</h2>
              <p>Published team profiles will appear here.</p>
            </div>
          ) : (
            <ul className={styles.teamGrid}>
              {members.map((member, index) => (
                <TeamMemberCard key={member.id} member={member} index={index} />
              ))}
            </ul>
          )}
        </Container>
      </section>

      <section className={styles.introSection}>
        <Container className={styles.introLayout}>
          <p className={styles.sectionEyebrow}>THE PEOPLE BEHIND I-VANTAGE</p>
          <div>
            <h2>One team, bringing thoughtful experiences together.</h2>
            <p>
              Different perspectives and skills shape the way we work. Get to know the people
              behind i-VANTAGE and the care they bring to every detail.
            </p>
          </div>
        </Container>
      </section>

      <section className={styles.closingSection}>
        <Container className={styles.closingLayout}>
          <div>
            <p className={styles.closingEyebrow}>BUILT BY PEOPLE</p>
            <h2>Every great experience is built by people who care about the details.</h2>
          </div>
          <Link href="/contact" className={styles.contactButton}>
            Contact Us
            <ArrowRight aria-hidden="true" />
          </Link>
        </Container>
      </section>
    </div>
  );
}
