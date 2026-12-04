"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import axios from "axios";
import { toast } from "sonner";
import {
  Archive,
  ArrowDown,
  ArrowUp,
  CircleCheck,
  FileText,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import TeamProfileEditor from "./TeamProfileEditor";
import TeamProfilePreview from "./TeamProfilePreview";
import {
  changeTeamProfileStatus,
  createTeamProfile,
  deleteTeamProfile,
  getTeamProfiles,
  reorderTeamProfiles,
  updateTeamProfile,
  uploadTeamProfileImage,
  type AdminTeamProfile,
  type TeamProfilePayload,
  type TeamProfileStats,
  type TeamProfileStatus,
} from "./team-profiles.api";
import styles from "./team-profiles.module.css";

const PAGE_SIZE = 100;

const EMPTY_STATS: TeamProfileStats = {
  total: 0,
  drafts: 0,
  published: 0,
  archived: 0,
  featured: 0,
};

function emptyPayload(): TeamProfilePayload {
  return {
    name: "",
    designation: "",
    department: "",
    shortBio: "",
    about: "",
    professionalIntroduction: "",
    experienceSummary: "",
    achievements: "",
    skills: [],
    responsibilities: [],
    memberNumber: "",
    recognitionLabel: "",
    professionalEmail: "",
    socialLinks: { linkedin: "", instagram: "", github: "", portfolio: "" },
    profileImage: { altText: "", focalPosition: { x: 50, y: 50 } },
    isFeatured: false,
    displayOrder: 0,
    cardStyle: "hanging-3d",
    cardAccentTheme: "blue",
  };
}

function toPayload(profile: AdminTeamProfile): TeamProfilePayload {
  return {
    name: profile.name || "",
    designation: profile.designation || "",
    department: profile.department || "",
    shortBio: profile.shortBio || "",
    about: profile.about || "",
    professionalIntroduction: profile.professionalIntroduction || "",
    experienceSummary: profile.experienceSummary || "",
    achievements: profile.achievements || "",
    skills: profile.skills || [],
    responsibilities: profile.responsibilities || [],
    memberNumber: profile.memberNumber || "",
    recognitionLabel: profile.recognitionLabel || "",
    professionalEmail: profile.professionalEmail || "",
    socialLinks: {
      linkedin: profile.socialLinks.linkedin || "",
      instagram: profile.socialLinks.instagram || "",
      github: profile.socialLinks.github || "",
      portfolio: profile.socialLinks.portfolio || "",
    },
    profileImage: {
      altText: profile.profileImage.altText || "",
      focalPosition: {
        x: profile.profileImage.focalPosition?.x ?? 50,
        y: profile.profileImage.focalPosition?.y ?? 50,
      },
    },
    isFeatured: profile.isFeatured,
    displayOrder: profile.displayOrder,
    cardStyle: profile.cardStyle,
    cardAccentTheme: profile.cardAccentTheme,
  };
}

function errorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message;
    return typeof message === "string" ? message : fallback;
  }
  return error instanceof Error ? error.message : fallback;
}

function statusLabel(status: TeamProfileStatus): string {
  return status[0].toUpperCase() + status.slice(1);
}

type Confirmation =
  | { kind: "archive"; profile: AdminTeamProfile }
  | { kind: "delete"; profile: AdminTeamProfile }
  | { kind: "discard"; nextProfile: AdminTeamProfile | null }
  | null;

export default function TeamProfilesManagement() {
  const { user, loading: authLoading } = useAuth();
  const isSuperAdmin = user?.role === "super_admin" || user?.role === "superadmin";
  const [profiles, setProfiles] = useState<AdminTeamProfile[]>([]);
  const [stats, setStats] = useState<TeamProfileStats>(EMPTY_STATS);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<TeamProfileStatus | "all">("all");
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshCount, setRefreshCount] = useState(0);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [selectedProfileSnapshot, setSelectedProfileSnapshot] = useState<AdminTeamProfile | null>(null);
  const [creating, setCreating] = useState(false);
  const [values, setValues] = useState<TeamProfilePayload>(emptyPayload);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busyProfileId, setBusyProfileId] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation>(null);
  const [confirming, setConfirming] = useState(false);
  const imagePreviewRef = useRef<string | null>(null);

  const selectedProfile = useMemo(
    () => profiles.find((profile) => profile.id === selectedProfileId) ?? selectedProfileSnapshot,
    [profiles, selectedProfileId, selectedProfileSnapshot]
  );
  const isDirty = Boolean(selectedFile) || JSON.stringify(values) !== JSON.stringify(
    selectedProfile ? toPayload(selectedProfile) : emptyPayload()
  );
  const canReorder =
    statusFilter === "all" && !searchQuery && page === 1 && total <= PAGE_SIZE && profiles.length === total;

  useEffect(() => {
    if (authLoading || !isSuperAdmin) return;
    let active = true;
    getTeamProfiles({
      q: searchQuery || undefined,
      status: statusFilter,
      page,
      limit: PAGE_SIZE,
    })
      .then((result) => {
        if (!active) return;
        setProfiles(result.members);
        setStats(result.stats);
        setTotal(result.total);
        setTotalPages(result.totalPages);
        setLoadError(null);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setLoadError(errorMessage(error, "Team profiles could not be loaded."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [authLoading, isSuperAdmin, page, refreshCount, searchQuery, statusFilter]);

  useEffect(() => () => {
    if (imagePreviewRef.current) URL.revokeObjectURL(imagePreviewRef.current);
  }, []);

  function clearImagePreview() {
    if (imagePreviewRef.current) URL.revokeObjectURL(imagePreviewRef.current);
    imagePreviewRef.current = null;
    setImagePreviewUrl(null);
    setSelectedFile(null);
  }

  function selectProfileNow(profile: AdminTeamProfile) {
    clearImagePreview();
    setSelectedProfileId(profile.id);
    setSelectedProfileSnapshot(profile);
    setCreating(false);
    setValues(toPayload(profile));
  }

  function startNewProfileNow() {
    clearImagePreview();
    setSelectedProfileId(null);
    setSelectedProfileSnapshot(null);
    setCreating(true);
    setValues(emptyPayload());
  }

  function selectProfile(profile: AdminTeamProfile) {
    if (profile.id === selectedProfileId) return;
    if (isDirty) {
      setConfirmation({ kind: "discard", nextProfile: profile });
      return;
    }
    selectProfileNow(profile);
  }

  function startNewProfile() {
    if (isDirty) {
      setConfirmation({ kind: "discard", nextProfile: null });
      return;
    }
    startNewProfileNow();
  }

  function handlePhotoSelect(file: File | null) {
    if (!file) {
      clearImagePreview();
      return;
    }

    const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
    if (!allowedTypes.has(file.type)) {
      toast.error("Choose a JPG, PNG, or WebP photograph.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Profile photographs must be 5 MB or smaller.");
      return;
    }

    if (imagePreviewRef.current) URL.revokeObjectURL(imagePreviewRef.current);
    const nextPreviewUrl = URL.createObjectURL(file);
    imagePreviewRef.current = nextPreviewUrl;
    setImagePreviewUrl(nextPreviewUrl);
    setSelectedFile(file);
  }

  function changeField<K extends keyof TeamProfilePayload>(field: K, value: TeamProfilePayload[K]) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  function changeSocial(field: keyof TeamProfilePayload["socialLinks"], value: string) {
    setValues((current) => ({
      ...current,
      socialLinks: { ...current.socialLinks, [field]: value },
    }));
  }

  function changeImage(
    field: keyof TeamProfilePayload["profileImage"],
    value: string | { x: number; y: number }
  ) {
    setValues((current) => ({
      ...current,
      profileImage: {
        ...current.profileImage,
        [field]: value,
      } as TeamProfilePayload["profileImage"],
    }));
  }

  function upsertProfile(profile: AdminTeamProfile) {
    setProfiles((current) => {
      const exists = current.some((item) => item.id === profile.id);
      const next = exists
        ? current.map((item) => (item.id === profile.id ? profile : item))
        : [profile, ...current];
      return next.sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));
    });
    setSelectedProfileId(profile.id);
    setSelectedProfileSnapshot(profile);
    setCreating(false);
  }

  async function handleSave() {
    setSaving(true);
    try {
      const payload: TeamProfilePayload = {
        ...values,
        name: values.name.trim(),
        skills: values.skills.map((item) => item.trim()).filter(Boolean),
        responsibilities: values.responsibilities.map((item) => item.trim()).filter(Boolean),
        socialLinks: Object.fromEntries(
          Object.entries(values.socialLinks).map(([key, value]) => [key, value.trim()])
        ) as TeamProfilePayload["socialLinks"],
      };
      let saved = selectedProfileId
        ? await updateTeamProfile(selectedProfileId, payload)
        : await createTeamProfile(payload);

      upsertProfile(saved);
      setValues(toPayload(saved));

      if (selectedFile) {
        setUploading(true);
        try {
          saved = await uploadTeamProfileImage(saved.id, selectedFile, payload.profileImage.altText);
          upsertProfile(saved);
          setValues(toPayload(saved));
          clearImagePreview();
        } catch (uploadError) {
          setRefreshCount((value) => value + 1);
          toast.error(`Profile details were saved, but the photograph failed to upload: ${errorMessage(uploadError, "Try again.")}`);
          return;
        } finally {
          setUploading(false);
        }
      }

      setRefreshCount((value) => value + 1);
      toast.success(selectedProfileId ? "Team profile saved." : "Draft profile created.");
    } catch (error) {
      toast.error(errorMessage(error, "Profile changes could not be saved."));
    } finally {
      setSaving(false);
    }
  }

  async function performStatusAction(
    profile: AdminTeamProfile,
    action: "publish" | "unpublish" | "restore"
  ) {
    setBusyProfileId(profile.id);
    try {
      const updated = await changeTeamProfileStatus(profile.id, action);
      upsertProfile(updated);
      setStats((current) => {
        const next = { ...current };
        if (action === "publish") {
          next.drafts = Math.max(0, next.drafts - 1);
          next.published += 1;
        } else if (action === "unpublish") {
          next.published = Math.max(0, next.published - 1);
          next.drafts += 1;
        } else if (action === "restore") {
          next.archived = Math.max(0, next.archived - 1);
          next.drafts += 1;
        }
        return next;
      });
      toast.success(
        action === "publish"
          ? "Profile published. It is now visible on the public team page."
          : action === "unpublish"
            ? "Profile moved back to drafts."
            : "Profile restored as a draft."
      );
      setRefreshCount((value) => value + 1);
    } catch (error) {
      toast.error(errorMessage(error, "The profile status could not be changed."));
    } finally {
      setBusyProfileId(null);
    }
  }

  async function executeConfirmation() {
    if (!confirmation) return;
    if (confirmation.kind === "discard") {
      if (confirmation.nextProfile) selectProfileNow(confirmation.nextProfile);
      else startNewProfileNow();
      setConfirmation(null);
      return;
    }
    setConfirming(true);
    const { kind, profile } = confirmation;
    try {
      if (kind === "archive") {
        const updated = await changeTeamProfileStatus(profile.id, "archive");
        upsertProfile(updated);
        setStats((current) => ({
          ...current,
          archived: current.archived + 1,
          drafts: profile.status === "draft" ? Math.max(0, current.drafts - 1) : current.drafts,
          published: profile.status === "published" ? Math.max(0, current.published - 1) : current.published,
        }));
        toast.success("Profile archived. You can restore it later.");
      } else {
        await deleteTeamProfile(profile.id);
        setProfiles((current) => current.filter((item) => item.id !== profile.id));
        setStats((current) => ({
          ...current,
          total: Math.max(0, current.total - 1),
          archived: profile.status === "archived" ? Math.max(0, current.archived - 1) : current.archived,
          drafts: profile.status === "draft" ? Math.max(0, current.drafts - 1) : current.drafts,
          published: profile.status === "published" ? Math.max(0, current.published - 1) : current.published,
          featured: profile.isFeatured ? Math.max(0, current.featured - 1) : current.featured,
        }));
        if (selectedProfileId === profile.id) {
          setSelectedProfileId(null);
          setSelectedProfileSnapshot(null);
          setCreating(false);
          setValues(emptyPayload());
          clearImagePreview();
        }
        toast.success("Profile permanently deleted.");
      }
      setConfirmation(null);
      setRefreshCount((value) => value + 1);
    } catch (error) {
      toast.error(errorMessage(error, "The profile could not be changed."));
    } finally {
      setConfirming(false);
    }
  }

  async function moveProfile(profileId: string, direction: -1 | 1) {
    if (!canReorder || busyProfileId) return;
    const active = profiles.filter((profile) => profile.status !== "archived");
    const from = active.findIndex((profile) => profile.id === profileId);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= active.length) return;

    const nextActive = [...active];
    [nextActive[from], nextActive[to]] = [nextActive[to], nextActive[from]];
    setBusyProfileId(profileId);
    try {
      await reorderTeamProfiles(nextActive.map((profile) => profile.id));
      setRefreshCount((value) => value + 1);
      toast.success("Team display order updated.");
    } catch (error) {
      toast.error(errorMessage(error, "The display order could not be updated."));
    } finally {
      setBusyProfileId(null);
    }
  }

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoadError(null);
    setLoading(true);
    setPage(1);
    setSearchQuery(searchInput.trim());
  }

  function refreshProfilesList() {
    setLoadError(null);
    setLoading(true);
    setRefreshCount((value) => value + 1);
  }

  if (authLoading) {
    return <div className={styles.pageLoading} role="status">Loading Our Team Profiles…</div>;
  }

  if (!isSuperAdmin) {
    return (
      <section className={styles.accessDenied} role="alert">
        <ShieldAlert aria-hidden="true" />
        <h1>Super admin access required</h1>
        <p>This profile CMS is available to super administrators only.</p>
      </section>
    );
  }

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <div>
          <p className={styles.pageEyebrow}>CONTENT MANAGEMENT</p>
          <h1>Our Team Profiles</h1>
          <p>Manage the published team experience and preview each hanging profile card before it goes live.</p>
        </div>
        <button className={styles.createButton} type="button" onClick={startNewProfile}>
          <Plus aria-hidden="true" /> New profile
        </button>
      </header>

      <section className={styles.metricsGrid} aria-label="Team profile metrics">
        <MetricCard label="Total profiles" value={stats.total} icon={Users} tone="blue" />
        <MetricCard label="Published" value={stats.published} icon={CircleCheck} tone="green" />
        <MetricCard label="Drafts" value={stats.drafts} icon={FileText} tone="amber" />
        <MetricCard label="Archived" value={stats.archived} icon={Archive} tone="slate" />
        <MetricCard label="Featured" value={stats.featured} icon={Sparkles} tone="gold" />
      </section>

      <div className={styles.workspaceGrid}>
        <section className={styles.listPanel} aria-labelledby="team-profiles-list-heading">
          <div className={styles.panelHeading}>
            <div>
              <h2 id="team-profiles-list-heading">Profiles</h2>
              <p>{total} {total === 1 ? "record" : "records"}</p>
            </div>
            <button
              className={styles.iconButton}
              type="button"
              aria-label="Refresh profiles"
              onClick={refreshProfilesList}
              disabled={loading}
            >
              <RefreshCw aria-hidden="true" className={loading ? styles.spinning : ""} />
            </button>
          </div>

          <form className={styles.listFilters} onSubmit={handleSearch}>
            <label className={styles.searchField}>
              <Search aria-hidden="true" />
              <input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search name or designation"
                aria-label="Search profiles"
              />
            </label>
            <select
              value={statusFilter}
              onChange={(event) => {
                setLoadError(null);
                setLoading(true);
                setStatusFilter(event.target.value as TeamProfileStatus | "all");
                setPage(1);
              }}
              aria-label="Filter profile status"
            >
              <option value="all">All statuses</option>
              <option value="draft">Drafts</option>
              <option value="published">Published</option>
              <option value="archived">Archived</option>
            </select>
            <button className={styles.searchSubmit} type="submit" aria-label="Apply profile search">
              Search
            </button>
          </form>

          {loadError ? (
            <div className={styles.listState} role="alert">
              <p>{loadError}</p>
              <button type="button" onClick={refreshProfilesList}>Try again</button>
            </div>
          ) : loading ? (
            <div className={styles.listSkeleton} role="status" aria-label="Loading profiles">
              {[0, 1, 2].map((item) => <span key={item} />)}
            </div>
          ) : profiles.length === 0 ? (
            <div className={styles.listState}>
              <Users aria-hidden="true" />
              <h3>No profiles found</h3>
              <p>{searchQuery || statusFilter !== "all" ? "Try another search or status filter." : "Create the first team profile draft to get started."}</p>
              {!searchQuery && statusFilter === "all" && (
                <button type="button" onClick={startNewProfile}>Create profile</button>
              )}
            </div>
          ) : (
            <>
              <ul className={styles.profileList}>
                {profiles.map((profile) => {
                  const activeIndex = profiles.filter((item) => item.status !== "archived").findIndex((item) => item.id === profile.id);
                  const activeCount = profiles.filter((item) => item.status !== "archived").length;
                  return (
                    <li className={styles.profileListItem} key={profile.id}>
                      <button
                        type="button"
                        className={`${styles.profileSelect} ${selectedProfileId === profile.id ? styles.profileSelected : ""}`}
                        onClick={() => selectProfile(profile)}
                      >
                        <span className={styles.profileOrder}>{String(profile.displayOrder + 1).padStart(2, "0")}</span>
                        <span className={styles.profileIdentity}>
                          <strong>{profile.name || "Untitled draft"}</strong>
                          <small>{profile.designation || profile.department || "No designation added"}</small>
                        </span>
                        <span className={`${styles.statusPill} ${styles[`status_${profile.status}`]}`}>
                          {statusLabel(profile.status)}
                        </span>
                      </button>
                      <div className={styles.rowActions}>
                        {canReorder && profile.status !== "archived" && (
                          <>
                            <button
                              type="button"
                              aria-label={`Move ${profile.name || "profile"} up`}
                              title="Move up"
                              disabled={busyProfileId !== null || activeIndex <= 0}
                              onClick={() => void moveProfile(profile.id, -1)}
                            >
                              <ArrowUp aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Move ${profile.name || "profile"} down`}
                              title="Move down"
                              disabled={busyProfileId !== null || activeIndex >= activeCount - 1}
                              onClick={() => void moveProfile(profile.id, 1)}
                            >
                              <ArrowDown aria-hidden="true" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          className={styles.rowEdit}
                          onClick={() => selectProfile(profile)}
                          aria-label={`Edit ${profile.name || "profile"}`}
                        >
                          Edit
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {totalPages > 1 && (
                <div className={styles.pagination}>
                  <button type="button" disabled={page <= 1} onClick={() => { setLoading(true); setPage((value) => value - 1); }}>Previous</button>
                  <span>Page {page} of {totalPages}</span>
                  <button type="button" disabled={page >= totalPages} onClick={() => { setLoading(true); setPage((value) => value + 1); }}>Next</button>
                </div>
              )}
              {statusFilter === "all" && !searchQuery && total > PAGE_SIZE && (
                <p className={styles.orderNote}>Reordering is available when all profiles fit on one page.</p>
              )}
            </>
          )}
        </section>

        <section className={styles.editorPanel} aria-labelledby="team-profile-editor-heading">
          {selectedProfile || creating ? (
            <>
              <div className={styles.editorHeader}>
                <div>
                  <p className={styles.formEyebrow}>{creating ? "NEW PROFILE" : "EDIT PROFILE"}</p>
                  <h2 id="team-profile-editor-heading">
                    {values.name.trim() || (creating ? "Create a profile" : "Edit profile")}
                  </h2>
                  {selectedProfile && (
                    <p className={styles.editorSlug}>
                      {selectedProfile.status === "published" ? "Public profile" : "Not visible on public site"}
                      {selectedProfile.slug && <span> · /our-team/{selectedProfile.slug}</span>}
                    </p>
                  )}
                </div>
                {selectedProfile && (
                  <span className={`${styles.statusPill} ${styles[`status_${selectedProfile.status}`]}`}>
                    {statusLabel(selectedProfile.status)}
                  </span>
                )}
              </div>

              <div className={styles.editorLayout}>
                <TeamProfileEditor
                  values={values}
                  profile={selectedProfile}
                  selectedFile={selectedFile}
                  imagePreviewUrl={imagePreviewUrl}
                  saving={saving || uploading}
                  onChange={changeField}
                  onSocialChange={changeSocial}
                  onImageChange={changeImage}
                  onPhotoSelect={handlePhotoSelect}
                  onSave={() => void handleSave()}
                />
                <TeamProfilePreview
                  values={values}
                  profile={selectedProfile}
                  imagePreviewUrl={imagePreviewUrl}
                />
              </div>

              {selectedProfile && (
                <div className={styles.lifecycleBar}>
                  <div className={styles.lifecycleActions}>
                    {selectedProfile.status === "draft" && (
                      <button
                        type="button"
                        className={styles.publishButton}
                        disabled={saving || uploading || isDirty}
                        title={isDirty ? "Save your changes before publishing." : undefined}
                        onClick={() => void performStatusAction(selectedProfile, "publish")}
                      >
                        <CircleCheck aria-hidden="true" /> Publish
                      </button>
                    )}
                    {selectedProfile.status === "published" && (
                      <button
                        type="button"
                        className={styles.secondaryAction}
                        disabled={Boolean(busyProfileId) || isDirty}
                        onClick={() => void performStatusAction(selectedProfile, "unpublish")}
                      >
                        Move to draft
                      </button>
                    )}
                    {selectedProfile.status === "archived" ? (
                      <button
                        type="button"
                        className={styles.secondaryAction}
                        disabled={Boolean(busyProfileId) || isDirty}
                        onClick={() => void performStatusAction(selectedProfile, "restore")}
                      >
                        Restore draft
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={styles.archiveAction}
                        disabled={Boolean(busyProfileId) || isDirty}
                        onClick={() => setConfirmation({ kind: "archive", profile: selectedProfile })}
                      >
                        <Archive aria-hidden="true" /> Archive
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    className={styles.deleteAction}
                    disabled={Boolean(busyProfileId) || isDirty}
                    onClick={() => setConfirmation({ kind: "delete", profile: selectedProfile })}
                  >
                    <Trash2 aria-hidden="true" /> Delete permanently
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className={styles.editorEmpty}>
              <span><Users aria-hidden="true" /></span>
              <h2 id="team-profile-editor-heading">Choose a profile to edit</h2>
              <p>Select someone from the list, or create a new draft profile.</p>
              <button className={styles.createButton} type="button" onClick={startNewProfile}>
                <Plus aria-hidden="true" /> New profile
              </button>
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(confirmation)}
        title={confirmation?.kind === "discard"
          ? "Discard unsaved changes?"
          : confirmation?.kind === "archive"
            ? "Archive this profile?"
            : "Delete this profile permanently?"}
        description={confirmation?.kind === "discard"
          ? "Your unsaved profile edits and selected photograph will be discarded."
          : confirmation?.kind === "archive"
          ? `${confirmation.profile.name || "This profile"} will be hidden from the public page. You can restore it as a draft later.`
          : `${confirmation?.profile.name || "This profile"} and its profile record will be permanently removed. This action cannot be undone.`}
        confirmLabel={confirmation?.kind === "discard"
          ? "Discard changes"
          : confirmation?.kind === "archive"
            ? "Archive profile"
            : "Delete permanently"}
        variant={confirmation?.kind === "delete" ? "danger" : "warning"}
        loading={confirming}
        onConfirm={() => void executeConfirmation()}
        onCancel={() => setConfirmation(null)}
      />
    </div>
  );
}

function MetricCard({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number;
  icon: typeof Users;
  tone: "blue" | "green" | "amber" | "slate" | "gold";
}) {
  return (
    <article className={styles.metricCard} data-tone={tone}>
      <span><Icon aria-hidden="true" /></span>
      <div>
        <p>{label}</p>
        <strong>{value}</strong>
      </div>
    </article>
  );
}
