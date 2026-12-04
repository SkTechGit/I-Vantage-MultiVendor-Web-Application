import Link from "next/link";
import { ArrowLeft, UserRoundX } from "lucide-react";
import styles from "../team-profile.module.css";

export default function TeamProfileNotFound() {
  return (
    <section className={styles.notFoundPage}>
      <div className={styles.notFoundCard}>
        <span className={styles.notFoundIcon} aria-hidden="true"><UserRoundX /></span>
        <h1>Team profile not found</h1>
        <p>This profile may no longer be published, or the link may be out of date.</p>
        <Link href="/our-team">
          <ArrowLeft aria-hidden="true" /> Back to Our Team
        </Link>
      </div>
    </section>
  );
}
