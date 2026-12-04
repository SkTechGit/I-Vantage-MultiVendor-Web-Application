import Container from "@/components/common/Container";
import styles from "../team-profile.module.css";

export default function TeamProfileLoading() {
  return (
    <div className={styles.loadingPage} aria-busy="true">
      <Container>
        <div className={styles.loadingPanel} role="status" aria-label="Loading team profile">
          <span className={styles.loadingImage} aria-hidden="true" />
          <div className={styles.loadingText} aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </div>
          <span className={styles.visuallyHidden}>Loading team profile.</span>
        </div>
      </Container>
    </div>
  );
}
