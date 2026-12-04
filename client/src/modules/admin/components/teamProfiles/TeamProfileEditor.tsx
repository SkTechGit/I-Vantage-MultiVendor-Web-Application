"use client";

import { useId } from "react";
import { ChevronDown, ImagePlus, Link2, Sparkles, UserRound } from "lucide-react";
import type { AdminTeamProfile, TeamProfilePayload } from "./team-profiles.api";
import styles from "./team-profiles.module.css";

type SocialField = keyof TeamProfilePayload["socialLinks"];
type ImageField = keyof TeamProfilePayload["profileImage"];

interface TeamProfileEditorProps {
  values: TeamProfilePayload;
  profile: AdminTeamProfile | null;
  selectedFile: File | null;
  imagePreviewUrl: string | null;
  saving: boolean;
  onChange: <K extends keyof TeamProfilePayload>(field: K, value: TeamProfilePayload[K]) => void;
  onSocialChange: (field: SocialField, value: string) => void;
  onImageChange: (field: ImageField, value: string | { x: number; y: number }) => void;
  onPhotoSelect: (file: File | null) => void;
  onSave: () => void;
}

function parseLines(value: string): string[] {
  return value
    .split(/[\n,]/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 20);
}

export default function TeamProfileEditor({
  values,
  profile,
  selectedFile,
  imagePreviewUrl,
  saving,
  onChange,
  onSocialChange,
  onImageChange,
  onPhotoSelect,
  onSave,
}: TeamProfileEditorProps) {
  const prefix = useId();
  const hasPhoto = Boolean(selectedFile || profile?.profileImage.url);
  const listText = (items: string[]) => items.join("\n");

  return (
    <form
      id="team-profile-editor-form"
      className={styles.editorForm}
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <details className={styles.formSection} aria-labelledby={`${prefix}-identity`} open>
        <summary className={styles.formSectionHeading}>
          <span className={styles.formSectionIcon}><UserRound aria-hidden="true" /></span>
          <div>
            <h3 id={`${prefix}-identity`}>Profile identity</h3>
            <p>Core details visitors see first.</p>
          </div>
          <ChevronDown className={styles.sectionChevron} aria-hidden="true" />
        </summary>

        <div className={styles.formGrid}>
          <label className={styles.field}>
            <span>Full name</span>
            <input
              value={values.name}
              maxLength={120}
              onChange={(event) => onChange("name", event.target.value)}
              placeholder="Enter a team member name"
              autoComplete="name"
            />
          </label>
          <label className={styles.field}>
            <span>Designation</span>
            <input
              value={values.designation}
              maxLength={120}
              onChange={(event) => onChange("designation", event.target.value)}
              placeholder="e.g. Operations Lead"
            />
          </label>
          <label className={styles.field}>
            <span>Department</span>
            <input
              value={values.department}
              maxLength={100}
              onChange={(event) => onChange("department", event.target.value)}
              placeholder="Optional"
            />
          </label>
          <label className={styles.field}>
            <span>Member number</span>
            <input
              value={values.memberNumber}
              maxLength={30}
              onChange={(event) => onChange("memberNumber", event.target.value)}
              placeholder="Leave blank to show display order"
            />
          </label>
          <label className={`${styles.field} ${styles.fieldFull}`}>
            <span>Recognition label</span>
            <input
              value={values.recognitionLabel}
              maxLength={90}
              onChange={(event) => onChange("recognitionLabel", event.target.value)}
              placeholder="Optional attribution line"
            />
          </label>
          <label className={`${styles.field} ${styles.fieldFull}`}>
            <span>Short bio</span>
            <textarea
              value={values.shortBio}
              maxLength={420}
              rows={3}
              onChange={(event) => onChange("shortBio", event.target.value)}
              placeholder="A concise introduction for the front of the card"
            />
            <small>{values.shortBio.length}/420</small>
          </label>
        </div>
      </details>

      <details className={styles.formSection} aria-labelledby={`${prefix}-story`}>
        <summary className={styles.formSectionHeading}>
          <span className={styles.formSectionIcon}><Sparkles aria-hidden="true" /></span>
          <div>
            <h3 id={`${prefix}-story`}>Story and expertise</h3>
            <p>Optional profile details for the reverse side and full profile page.</p>
          </div>
          <ChevronDown className={styles.sectionChevron} aria-hidden="true" />
        </summary>

        <div className={styles.formGrid}>
          <label className={`${styles.field} ${styles.fieldFull}`}>
            <span>Professional introduction</span>
            <textarea
              value={values.professionalIntroduction}
              maxLength={1200}
              rows={3}
              onChange={(event) => onChange("professionalIntroduction", event.target.value)}
              placeholder="A short introduction in the member's own professional context"
            />
            <small>{values.professionalIntroduction.length}/1200</small>
          </label>
          <label className={`${styles.field} ${styles.fieldFull}`}>
            <span>About</span>
            <textarea
              value={values.about}
              maxLength={8000}
              rows={6}
              onChange={(event) => onChange("about", event.target.value)}
              placeholder="Longer biography for the individual profile page"
            />
            <small>{values.about.length}/8000</small>
          </label>
          <label className={styles.field}>
            <span>Experience summary</span>
            <textarea
              value={values.experienceSummary}
              maxLength={500}
              rows={4}
              onChange={(event) => onChange("experienceSummary", event.target.value)}
              placeholder="Optional, factual experience summary"
            />
            <small>{values.experienceSummary.length}/500</small>
          </label>
          <label className={styles.field}>
            <span>Highlights</span>
            <textarea
              value={values.achievements}
              maxLength={1200}
              rows={4}
              onChange={(event) => onChange("achievements", event.target.value)}
              placeholder="Optional achievements or highlights"
            />
            <small>{values.achievements.length}/1200</small>
          </label>
          <label className={styles.field}>
            <span>Skills and expertise</span>
            <textarea
              value={listText(values.skills)}
              rows={4}
              onChange={(event) => onChange("skills", parseLines(event.target.value))}
              placeholder="One item per line"
            />
            <small>Up to 20 items, one per line</small>
          </label>
          <label className={styles.field}>
            <span>Responsibilities</span>
            <textarea
              value={listText(values.responsibilities)}
              rows={4}
              onChange={(event) => onChange("responsibilities", parseLines(event.target.value))}
              placeholder="One item per line"
            />
            <small>Up to 20 items, one per line</small>
          </label>
        </div>
      </details>

      <details className={styles.formSection} aria-labelledby={`${prefix}-photo`}>
        <summary className={styles.formSectionHeading}>
          <span className={styles.formSectionIcon}><ImagePlus aria-hidden="true" /></span>
          <div>
            <h3 id={`${prefix}-photo`}>Profile photograph</h3>
            <p>JPG, PNG, or WebP. Maximum file size: 5 MB.</p>
          </div>
          <ChevronDown className={styles.sectionChevron} aria-hidden="true" />
        </summary>

        <label className={styles.uploadControl}>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(event) => onPhotoSelect(event.target.files?.[0] ?? null)}
          />
          <ImagePlus aria-hidden="true" />
          <span>{selectedFile ? "Choose a different photograph" : profile?.profileImage.url ? "Replace photograph" : "Choose photograph"}</span>
        </label>
        {selectedFile && (
          <div className={styles.selectedFile}>
            <span>{selectedFile.name}</span>
            <button type="button" onClick={() => onPhotoSelect(null)}>Remove</button>
          </div>
        )}
        {!selectedFile && profile?.profileImage.url && (
          <p className={styles.currentPhoto}>Current photograph is stored securely in Cloudinary.</p>
        )}

        {hasPhoto && (
          <div className={styles.cropFields}>
            <label className={styles.field}>
              <span>Image alt text</span>
              <input
                value={values.profileImage.altText}
                maxLength={180}
                onChange={(event) => onImageChange("altText", event.target.value)}
                placeholder={values.name || "Describe the photograph"}
              />
            </label>
            <div className={styles.focalControl}>
              <p>Crop position</p>
              <label>
                <span>Horizontal {values.profileImage.focalPosition.x}%</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={values.profileImage.focalPosition.x}
                  onChange={(event) => onImageChange("focalPosition", {
                    ...values.profileImage.focalPosition,
                    x: Number(event.target.value),
                  })}
                  aria-label="Horizontal image focal point"
                />
              </label>
              <label>
                <span>Vertical {values.profileImage.focalPosition.y}%</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={values.profileImage.focalPosition.y}
                  onChange={(event) => onImageChange("focalPosition", {
                    ...values.profileImage.focalPosition,
                    y: Number(event.target.value),
                  })}
                  aria-label="Vertical image focal point"
                />
              </label>
            </div>
          </div>
        )}
        {imagePreviewUrl && <p className={styles.previewNote}>The preview uses the selected image. It uploads when you save.</p>}
      </details>

      <details className={styles.formSection} aria-labelledby={`${prefix}-style`}>
        <summary className={styles.formSectionHeading}>
          <span className={styles.formSectionIcon}><Sparkles aria-hidden="true" /></span>
          <div>
            <h3 id={`${prefix}-style`}>Card presentation</h3>
            <p>Choose a supported layout and a brand-aligned accent.</p>
          </div>
          <ChevronDown className={styles.sectionChevron} aria-hidden="true" />
        </summary>

        <div className={styles.formGrid}>
          <label className={styles.field}>
            <span>Card style</span>
            <select value={values.cardStyle} onChange={(event) => onChange("cardStyle", event.target.value as TeamProfilePayload["cardStyle"])}>
              <option value="hanging-3d">Hanging 3D</option>
              <option value="circular">Circular portrait</option>
              <option value="arch">Arch portrait</option>
              <option value="minimal">Minimal card</option>
            </select>
          </label>
          <label className={styles.field}>
            <span>Accent theme</span>
            <select value={values.cardAccentTheme} onChange={(event) => onChange("cardAccentTheme", event.target.value as TeamProfilePayload["cardAccentTheme"])}>
              <option value="blue">i-VANTAGE blue</option>
              <option value="navy">Navy</option>
              <option value="gold">Gold</option>
              <option value="sky">Sky</option>
            </select>
          </label>
          <label className={styles.field}>
            <span>Display order</span>
            <input
              type="number"
              min={0}
              max={10000}
              step={1}
              value={values.displayOrder}
              onChange={(event) => onChange("displayOrder", Number(event.target.value))}
            />
          </label>
          <label className={styles.featuredControl}>
            <input
              type="checkbox"
              checked={values.isFeatured}
              onChange={(event) => onChange("isFeatured", event.target.checked)}
            />
            <span>
              <strong>Featured profile</strong>
              <small>Show a featured badge on this card.</small>
            </span>
          </label>
        </div>
      </details>

      <details className={styles.formSection} aria-labelledby={`${prefix}-social`}>
        <summary className={styles.formSectionHeading}>
          <span className={styles.formSectionIcon}><Link2 aria-hidden="true" /></span>
          <div>
            <h3 id={`${prefix}-social`}>Social links and contact</h3>
            <p>Only provided HTTPS social links appear publicly. Email stays private to administrators.</p>
          </div>
          <ChevronDown className={styles.sectionChevron} aria-hidden="true" />
        </summary>

        <div className={styles.formGrid}>
          <label className={styles.field}>
            <span>Professional email (private)</span>
            <input
              type="email"
              value={values.professionalEmail}
              maxLength={254}
              onChange={(event) => onChange("professionalEmail", event.target.value)}
              placeholder="Optional"
              autoComplete="email"
            />
          </label>
          {(["linkedin", "instagram", "github", "portfolio"] as const).map((field) => (
            <label className={styles.field} key={field}>
              <span>{field === "portfolio" ? "Website" : field[0].toUpperCase() + field.slice(1)}</span>
              <input
                type="url"
                value={values.socialLinks[field]}
                onChange={(event) => onSocialChange(field, event.target.value)}
                placeholder="https://"
              />
            </label>
          ))}
        </div>
      </details>

      <div className={styles.editorActions}>
        {profile?.status === "draft" && <span className={styles.draftNote}>Saved as a draft until you publish it.</span>}
        <button className={styles.saveButton} type="submit" disabled={saving}>
          {saving ? "Saving profile…" : profile ? "Save changes" : "Create draft"}
        </button>
      </div>
    </form>
  );
}
