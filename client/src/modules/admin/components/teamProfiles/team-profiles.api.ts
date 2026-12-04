import axiosInstance from "@/lib/axios";
import type { PublicTeamMember, TeamAccentTheme, TeamCardStyle } from "@/lib/team-public";

export type TeamProfileStatus = "draft" | "published" | "archived";

export interface AdminTeamProfile extends PublicTeamMember {
  professionalEmail: string;
  status: TeamProfileStatus;
  publishedAt: string | null;
  createdAt?: string;
  updatedAt?: string;
  profileImage: PublicTeamMember["profileImage"] & {
    publicId: string;
    format?: string;
  };
}

export interface TeamProfileStats {
  total: number;
  drafts: number;
  published: number;
  archived: number;
  featured: number;
}

export interface TeamProfileListResult {
  members: AdminTeamProfile[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  stats: TeamProfileStats;
}

export interface TeamProfilePayload {
  name: string;
  designation: string;
  department: string;
  shortBio: string;
  about: string;
  professionalIntroduction: string;
  experienceSummary: string;
  achievements: string;
  skills: string[];
  responsibilities: string[];
  memberNumber: string;
  recognitionLabel: string;
  professionalEmail: string;
  socialLinks: {
    linkedin: string;
    instagram: string;
    github: string;
    portfolio: string;
  };
  profileImage: {
    altText: string;
    focalPosition: { x: number; y: number };
  };
  isFeatured: boolean;
  displayOrder: number;
  cardStyle: TeamCardStyle;
  cardAccentTheme: TeamAccentTheme;
}

interface ApiEnvelope<T> {
  success: boolean;
  message?: string;
  data: T;
}

export async function getTeamProfiles(params: {
  q?: string;
  status?: TeamProfileStatus | "all";
  page?: number;
  limit?: number;
} = {}): Promise<TeamProfileListResult> {
  const response = await axiosInstance.get<ApiEnvelope<TeamProfileListResult>>("/admin/team", {
    params: { status: "all", page: 1, limit: 50, ...params },
  });
  return response.data.data;
}

export async function getTeamProfile(id: string): Promise<AdminTeamProfile> {
  const response = await axiosInstance.get<ApiEnvelope<AdminTeamProfile>>(`/admin/team/${id}`);
  return response.data.data;
}

export async function createTeamProfile(payload: TeamProfilePayload): Promise<AdminTeamProfile> {
  const response = await axiosInstance.post<ApiEnvelope<AdminTeamProfile>>("/admin/team", payload);
  return response.data.data;
}

export async function updateTeamProfile(
  id: string,
  payload: TeamProfilePayload
): Promise<AdminTeamProfile> {
  const response = await axiosInstance.patch<ApiEnvelope<AdminTeamProfile>>(
    `/admin/team/${id}`,
    payload
  );
  return response.data.data;
}

export async function uploadTeamProfileImage(
  id: string,
  file: File,
  altText: string
): Promise<AdminTeamProfile> {
  const formData = new FormData();
  formData.append("photo", file);
  formData.append("altText", altText);
  const response = await axiosInstance.post<ApiEnvelope<AdminTeamProfile>>(
    `/admin/team/${id}/image`,
    formData,
    { headers: { "Content-Type": "multipart/form-data" } }
  );
  return response.data.data;
}

export async function changeTeamProfileStatus(
  id: string,
  action: "publish" | "unpublish" | "archive" | "restore"
): Promise<AdminTeamProfile> {
  const response = await axiosInstance.post<ApiEnvelope<AdminTeamProfile>>(
    `/admin/team/${id}/${action}`
  );
  return response.data.data;
}

export async function reorderTeamProfiles(ids: string[]): Promise<AdminTeamProfile[]> {
  const response = await axiosInstance.patch<ApiEnvelope<AdminTeamProfile[]>>(
    "/admin/team/reorder",
    { ids }
  );
  return response.data.data;
}

export async function deleteTeamProfile(id: string): Promise<void> {
  await axiosInstance.delete<ApiEnvelope<null>>(`/admin/team/${id}`);
}
