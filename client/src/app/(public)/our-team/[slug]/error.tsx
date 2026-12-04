"use client";

import { RotateCcw, Users } from "lucide-react";
import styles from "../team-profile.module.css";

export default function TeamProfileError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section className={styles.errorPage}>
      <div className={styles.errorCard} role="alert">
        <span className={styles.errorIcon} aria-hidden="true"><Users /></span>
        <h1>This profile is temporarily unavailable</h1>
        <p>We couldn’t load this team profile. Please try again in a moment.</p>
        <button className={styles.retryButton} type="button" onClick={() => reset()}>
          <RotateCcw aria-hidden="true" /> Try again
        </button>
      </div>
    </section>
  );
}
