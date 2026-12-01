"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import dynamic from "next/dynamic";
import axios from "axios";
import { motion, LayoutGroup } from "framer-motion";
import { toast } from "sonner";
import {
  UserPlus,
  RefreshCw,
  ShieldCheck,
  Building2,
  Award,
  Compass,
  Activity,
  Mail,
  KeyRound,
  Send,
} from "lucide-react";

import Button from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useAuth } from "@/context/AuthContext";
import { useRealtimeEvent } from "@/context/RealtimeContext";
import { consultantsApi } from "@/lib/consultants.api";
import {
  getTeamMembers,
  getInvitationOptions,
  getInvitations,
  getAccessRequests,
  createInvitation,
  revokeInvitation,
  resendInvitation,
  approveAccessRequest,
  rejectAccessRequest,
  updateMemberRole,
  toggleMemberStatus,
  deleteTeamMember,
  getAllPlatformUsers,
  getAuditLogs,
  updateVendorStatus,
  updateVendorRole,
  deleteVendor,
} from "@/modules/auth/auth.api";
import { EMAIL_REGEX } from "@/modules/auth/auth.schema";

import {
  Member,
  Invitation,
  AccessRequest,
  TeamTab,
  PlatformUser,
  SecurityAuditItem,
  InvitationRoleOption,
  TeamInvitationOptions,
  TeamMetricsCards,
  TeamMembersTable,
} from "./team";

const TabPanelSkeleton = () => (
  <div className="h-72 w-full animate-pulse rounded-2xl border border-slate-200 bg-white/80" />
);

const VendorsDirectoryTable = dynamic(() => import("./team/VendorsDirectoryTable"), {
  loading: TabPanelSkeleton,
});
const AuditLogsTable = dynamic(() => import("./team/AuditLogsTable"), {
  loading: TabPanelSkeleton,
});
const TeamInviteForm = dynamic(() => import("./team/TeamInviteForm"), {
  loading: TabPanelSkeleton,
});
const AccessRequestsTable = dynamic(() => import("./team/AccessRequestsTable"), {
  loading: TabPanelSkeleton,
});
const InvitationsHistoryTable = dynamic(() => import("./team/InvitationsHistoryTable"), {
  loading: TabPanelSkeleton,
});

const getErrorMessage = (err: unknown, fallback: string) => {
  if (axios.isAxiosError(err)) {
    return err.response?.data?.message || fallback;
  }
  return fallback;
};

const partitionPlatformUsers = (allUsers: PlatformUser[]) => ({
  vendors: allUsers.filter((u) => u.role === "vendor" || u.role === "user"),
  professionals: allUsers.filter((u) => u.role === "professional"),
  consultants: allUsers.filter((u) => u.role === "consultant"),
});

const patchUserLogin = (
  list: PlatformUser[],
  payload: {
    userId?: string;
    email?: string;
    lastLogin?: string;
    lastLoginIp?: string;
    ipAddress?: string;
    loginCount?: number;
  }
) =>
  list.map((v) => {
    const isMatch =
      v._id === payload.userId ||
      (payload.email && v.email?.toLowerCase() === payload.email.toLowerCase());

    if (!isMatch) return v;

    return {
      ...v,
      lastLogin: payload.lastLogin || new Date().toISOString(),
      lastLoginIp:
        payload.lastLoginIp || payload.ipAddress || v.lastLoginIp || "127.0.0.1",
      loginCount:
        typeof payload.loginCount === "number" ? payload.loginCount : (v.loginCount || 0) + 1,
    };
  });

export default function TeamManagement() {
  const [activeTab, setActiveTab] = useState<TeamTab>("members");
  const [loading, setLoading] = useState(true);
  const [members, setMembers] = useState<Member[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [requests, setRequests] = useState<AccessRequest[]>([]);
  const [vendors, setVendors] = useState<PlatformUser[]>([]);
  const [professionals, setProfessionals] = useState<PlatformUser[]>([]);
  const [consultants, setConsultants] = useState<PlatformUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<SecurityAuditItem[]>([]);

  const superAdmins = useMemo(
    () => members.filter((m) => m.role === "super_admin" || m.role === "superadmin"),
    [members]
  );

  const updateDirectoryLists = useCallback(
    (updater: (prev: PlatformUser[]) => PlatformUser[]) => {
      setVendors(updater);
      setProfessionals(updater);
      setConsultants(updater);
    },
    []
  );

  // Invite form state
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("vendor");
  const [inviteRoleOptions, setInviteRoleOptions] = useState<InvitationRoleOption[]>([]);
  const [inviteExpiresInHours, setInviteExpiresInHours] = useState(72);
  const [submittingInvite, setSubmittingInvite] = useState(false);
  const [generatedInviteUrl, setGeneratedInviteUrl] = useState<string | null>(null);
  const [generatedInviteId, setGeneratedInviteId] = useState<string | null>(null);
  const [generatedInviteDeliveryStatus, setGeneratedInviteDeliveryStatus] = useState<
    "pending_send" | "sent" | "failed" | "cancelled" | null
  >(null);
  const [resendingInviteId, setResendingInviteId] = useState<string | null>(null);
  const [revokingInviteId, setRevokingInviteId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Approval state
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [selectedRoles, setSelectedRoles] = useState<{ [key: string]: string }>({});
  const [confirmAction, setConfirmAction] = useState<{
    type: "reject_request" | "revoke_invite";
    id: string;
  } | null>(null);

  // SuperAdmin role & access management state
  const { user: currentUser, refreshUser } = useAuth();
  const isSuperAdmin =
    currentUser?.role === "super_admin" || currentUser?.role === "superadmin";
  const [updatingRoleId, setUpdatingRoleId] = useState<string | null>(null);

  // Stable refs for zero-thrash SSE listeners & debounced synchronization
  const currentUserRef = useRef(currentUser);
  const refreshUserRef = useRef(refreshUser);
  const generatedInviteIdRef = useRef(generatedInviteId);
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const vendorsFetchInFlightRef = useRef(false);
  const fullFetchInFlightRef = useRef(false);

  useEffect(() => {
    currentUserRef.current = currentUser;
    refreshUserRef.current = refreshUser;
    generatedInviteIdRef.current = generatedInviteId;
  }, [currentUser, refreshUser, generatedInviteId]);

  // Delete team member modal state
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [memberToDelete, setMemberToDelete] = useState<Member | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Vendor CRUD management states
  const [updatingVendorRoleId, setUpdatingVendorRoleId] = useState<string | null>(null);
  const [updatingVendorStatusId, setUpdatingVendorStatusId] = useState<string | null>(null);
  const [deleteVendorModalOpen, setDeleteVendorModalOpen] = useState(false);
  const [vendorToDelete, setVendorToDelete] = useState<PlatformUser | null>(null);
  const [isDeletingVendor, setIsDeletingVendor] = useState(false);

  /* -------------------------------------------------------------------------- */
  /*                       Admin Team Member Actions                            */
  /* -------------------------------------------------------------------------- */
  const handleRoleChange = async (
    memberId: string,
    memberName: string,
    newRole: string
  ) => {
    setUpdatingRoleId(memberId);
    try {
      await updateMemberRole(memberId, newRole);
      const roleLabel =
        newRole === "super_admin" || newRole === "superadmin"
          ? "Super Admin"
          : newRole === "professional"
          ? "Verified Professional"
          : newRole === "vendor"
          ? "Vendor (Partner)"
          : "User";

      if (newRole === "vendor" || newRole === "user") {
        toast.success(
          `Role updated to "${roleLabel}" for ${memberName}. Moved to Coworking Vendors directory.`
        );
      } else if (newRole === "professional") {
        toast.success(
          `Role updated to "${roleLabel}" for ${memberName}. Moved to Verified Professionals directory.`
        );
      } else {
        toast.success(`Role updated to "${roleLabel}" for ${memberName}.`);
      }

      await loadData(true);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, "Failed to update member role."));
      loadData();
    } finally {
      setUpdatingRoleId(null);
    }
  };

  const handleToggleStatus = async (member: Member) => {
    const isSelf = Boolean(
      (currentUser?._id && member._id === currentUser._id) ||
      (currentUser?.id && member._id === currentUser.id) ||
      (currentUser?.email &&
        member.email.toLowerCase() === currentUser.email.toLowerCase())
    );

    if (isSelf) {
      toast.error("You cannot modify your own active status to prevent system lockout.");
      return;
    }

    const currentIsActive = member.isActive !== false && member.status === "active";
    const nextIsActive = !currentIsActive;

    // Optimistic local state update (instant UI flip)
    setMembers((prev) =>
      prev.map((m) =>
        m._id === member._id
          ? {
              ...m,
              isActive: nextIsActive,
              status: nextIsActive ? "active" : "suspended",
            }
          : m
      )
    );

    try {
      await toggleMemberStatus(member._id, nextIsActive);
      if (nextIsActive) {
        toast.success(`Account for ${member.fullName} is now Active.`);
      } else {
        toast.warning(
          `Account for ${member.fullName} is now Inactive & Blocked across all portals.`
        );
      }
    } catch (err: unknown) {
      // Rollback on failure
      setMembers((prev) =>
        prev.map((m) =>
          m._id === member._id
            ? {
                ...m,
                isActive: currentIsActive,
                status: currentIsActive ? "active" : "suspended",
              }
            : m
        )
      );
      toast.error(getErrorMessage(err, "Failed to update member status."));
      loadData(true);
    }
  };

  const handleOpenDeleteModal = (member: Member) => {
    const isSelf = Boolean(
      (currentUser?._id && member._id === currentUser._id) ||
      (currentUser?.id && member._id === currentUser.id) ||
      (currentUser?.email &&
        member.email.toLowerCase() === currentUser.email.toLowerCase())
    );

    if (isSelf) {
      toast.error("You cannot delete your own account to prevent system lockout.");
      return;
    }

    setMemberToDelete(member);
    setDeleteModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!memberToDelete) return;
    setIsDeleting(true);
    try {
      await deleteTeamMember(memberToDelete._id);
      setMembers((prev) => prev.filter((m) => m._id !== memberToDelete._id));
      toast.success(
        `Member ${memberToDelete.fullName} (${memberToDelete.email}) permanently removed.`
      );
      setDeleteModalOpen(false);
      setMemberToDelete(null);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, "Failed to delete team member."));
      loadData();
    } finally {
      setIsDeleting(false);
    }
  };

  /* -------------------------------------------------------------------------- */
  /*                  Marketplace Vendor Actions & Handlers                    */
  /* -------------------------------------------------------------------------- */
  const handleToggleVendorStatus = async (vendor: PlatformUser) => {
    const currentIsActive = vendor.status === "active" && vendor.isActive !== false;
    const nextStatus: "active" | "suspended" = currentIsActive ? "suspended" : "active";
    setUpdatingVendorStatusId(vendor._id);

    // Optimistic UI update across directory lists
    updateDirectoryLists((prev) =>
      prev.map((v) =>
        v._id === vendor._id
          ? {
              ...v,
              status: nextStatus,
              isActive: nextStatus === "active",
              ...(v.role === "consultant"
                ? { consultantStatus: nextStatus === "active" ? "published" : "suspended" }
                : {}),
            }
          : v
      )
    );

    try {
      if (vendor.role === "consultant" && vendor.profileId) {
        if (nextStatus === "suspended") {
          await consultantsApi.adminSuspendConsultant(
            vendor.profileId,
            "Suspended via Admin Team & Access Control"
          );
        } else {
          await consultantsApi.adminActivateConsultant(vendor.profileId);
        }
      } else {
        await updateVendorStatus(vendor._id, nextStatus);
      }
      if (nextStatus === "active") {
        toast.success(
          `Account for ${vendor.businessName || vendor.name} is now Active.`
        );
      } else {
        toast.warning(
          `Account for ${vendor.businessName || vendor.name} is now Suspended & Blocked.`
        );
      }
    } catch (err: unknown) {
      // Rollback on failure
      updateDirectoryLists((prev) =>
        prev.map((v) =>
          v._id === vendor._id
            ? {
                ...v,
                status: vendor.status,
                isActive: vendor.isActive,
                consultantStatus: vendor.consultantStatus,
              }
            : v
        )
      );
      toast.error(getErrorMessage(err, "Failed to update status."));
      loadVendorsAndAudit();
    } finally {
      setUpdatingVendorStatusId(null);
    }
  };

  const handleVendorRoleChange = async (
    vendorId: string,
    vendorName: string,
    newRole: string
  ) => {
    setUpdatingVendorRoleId(vendorId);
    try {
      await updateVendorRole(vendorId, newRole);
      const roleLabel =
        newRole === "superadmin" || newRole === "super_admin"
          ? "Super Admin"
          : newRole === "professional"
          ? "Verified Professional"
          : newRole === "vendor"
          ? "Vendor (Partner)"
          : "Marketplace User";

      if (newRole === "superadmin" || newRole === "super_admin") {
        toast.success(
          `Role updated to "${roleLabel}" for ${vendorName}. User promoted and moved to Active Administrators.`
        );
      } else if (newRole === "professional") {
        toast.success(
          `Role updated to "${roleLabel}" for ${vendorName}. User moved to Verified Professionals directory.`
        );
      } else {
        toast.success(
          `Role updated to "${roleLabel}" for ${vendorName}. User moved to Coworking Vendors directory.`
        );
      }

      await loadData(true);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, "Failed to update role."));
      loadData();
    } finally {
      setUpdatingVendorRoleId(null);
    }
  };

  const handleOpenDeleteVendorModal = (vendor: PlatformUser) => {
    setVendorToDelete(vendor);
    setDeleteVendorModalOpen(true);
  };

  const handleConfirmDeleteVendor = async () => {
    if (!vendorToDelete) return;
    setIsDeletingVendor(true);
    try {
      await deleteVendor(vendorToDelete._id);
      updateDirectoryLists((prev) => prev.filter((v) => v._id !== vendorToDelete._id));
      toast.success(
        `Account for ${vendorToDelete.businessName || vendorToDelete.name} (${vendorToDelete.email}) permanently removed.`
      );
      setDeleteVendorModalOpen(false);
      setVendorToDelete(null);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, "Failed to delete user."));
      loadVendorsAndAudit();
    } finally {
      setIsDeletingVendor(false);
    }
  };

  /* -------------------------------------------------------------------------- */
  /*                    Parallel Data Fetching & Deduplication                  */
  /* -------------------------------------------------------------------------- */
  const loadVendorsAndAudit = useCallback(async () => {
    if (vendorsFetchInFlightRef.current) return;
    vendorsFetchInFlightRef.current = true;
    try {
      const [usersResult, logsResult] = await Promise.allSettled([
        getAllPlatformUsers({ role: "all" }),
        getAuditLogs({ limit: 50 }),
      ]);
      if (usersResult.status === "fulfilled" && usersResult.value?.users) {
        const partitioned = partitionPlatformUsers(usersResult.value.users);
        setVendors(partitioned.vendors);
        setProfessionals(partitioned.professionals);
        setConsultants(partitioned.consultants);
      }
      if (logsResult.status === "fulfilled") {
        setAuditLogs(logsResult.value || []);
      }
    } catch {
      // Silent background sync error
    } finally {
      vendorsFetchInFlightRef.current = false;
    }
  }, []);

  const loadData = useCallback(async (silent = false) => {
    if (silent && fullFetchInFlightRef.current) return;
    fullFetchInFlightRef.current = true;
    if (!silent) setLoading(true);
    try {
      const [membersResult, invitesResult, requestsResult, usersResult, logsResult] =
        await Promise.allSettled([
          getTeamMembers(),
          getInvitations(),
          getAccessRequests(),
          getAllPlatformUsers({ role: "all" }),
          getAuditLogs({ limit: 50 }),
        ]);

      if (membersResult.status === "fulfilled") {
        setMembers(membersResult.value || []);
      }
      if (invitesResult.status === "fulfilled") {
        setInvitations(invitesResult.value || []);
      }
      if (requestsResult.status === "fulfilled") {
        setRequests(requestsResult.value || []);
      }
      if (usersResult.status === "fulfilled" && usersResult.value?.users) {
        const partitioned = partitionPlatformUsers(usersResult.value.users);
        setVendors(partitioned.vendors);
        setProfessionals(partitioned.professionals);
        setConsultants(partitioned.consultants);
      }
      if (logsResult.status === "fulfilled") {
        setAuditLogs(logsResult.value || []);
      }

      if (
        membersResult.status === "rejected" &&
        invitesResult.status === "rejected" &&
        requestsResult.status === "rejected"
      ) {
        toast.error(
          getErrorMessage(membersResult.reason, "Failed to load team management data.")
        );
      }
    } catch (err: unknown) {
      toast.error(
        getErrorMessage(err, "Failed to load team management data.")
      );
    } finally {
      fullFetchInFlightRef.current = false;
      if (!silent) setLoading(false);
    }
  }, []);

  // Coalesce bursty multi-channel SSE broadcasts into a single clean background refresh
  const scheduleDirectorySync = useCallback(() => {
    if (syncTimerRef.current) {
      clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = setTimeout(() => {
      syncTimerRef.current = null;
      loadData(true);
    }, 350);
  }, [loadData]);

  useEffect(() => {
    let isMounted = true;
    getInvitationOptions()
      .then((options: TeamInvitationOptions) => {
        if (!isMounted) return;
        const roles = options?.roles || [];
        setInviteRoleOptions(roles);
        setInviteExpiresInHours(options?.expiresInHours || 72);
        if (roles.length) {
          setInviteRole((current) =>
            roles.some((role) => role.value === current) ? current : roles[0].value
          );
        }
      })
      .catch((error: unknown) => {
        if (isMounted) toast.error(getErrorMessage(error, "Unable to load invitation roles."));
      });

    loadData(false);

    return () => {
      isMounted = false;
      if (syncTimerRef.current) {
        clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
    };
  }, [loadData]);

  /* -------------------------------------------------------------------------- */
  /*          Stable Real-time Live Synchronization Listeners                   */
  /* -------------------------------------------------------------------------- */
  const onTeamMemberStatusChanged = useCallback(
    (payload: { memberId: string; isActive: boolean; status: string; fullName?: string; updatedBy?: string }) => {
      setMembers((prev) =>
        prev.map((m) =>
          m._id === payload.memberId
            ? { ...m, isActive: payload.isActive, status: payload.status }
            : m
        )
      );

      if (payload.updatedBy && payload.updatedBy !== currentUserRef.current?.email) {
        toast.info(
          `Live Update: ${payload.fullName}'s status changed to ${payload.isActive ? "Active" : "Inactive"} by ${payload.updatedBy}`
        );
      }
    },
    []
  );
  useRealtimeEvent("team", "TEAM_MEMBER_STATUS_CHANGED", onTeamMemberStatusChanged);

  const onTeamMemberRoleChanged = useCallback(
    (payload: { memberId: string; email?: string; fullName?: string; newRole: string; updatedBy?: string }) => {
      setMembers((prev) =>
        prev.map((m) =>
          m._id === payload.memberId ? { ...m, role: payload.newRole } : m
        )
      );
      if (payload.updatedBy && payload.updatedBy !== currentUserRef.current?.email) {
        toast.info(
          `Live Update: ${payload.fullName}'s role updated to ${payload.newRole} by ${payload.updatedBy}`
        );
      }

      const activeUser = currentUserRef.current;
      const isCurrentUserTarget = Boolean(
        (activeUser?._id && payload.memberId === activeUser._id) ||
          (activeUser?.id && payload.memberId === activeUser.id) ||
          (activeUser?.email && payload.email?.toLowerCase() === activeUser.email.toLowerCase())
      );

      if (isCurrentUserTarget) {
        if (payload.newRole !== "super_admin" && payload.newRole !== "superadmin") {
          toast.error(
            "Your Super Administrator privileges have been revoked by an administrator. Redirecting to login..."
          );
          try {
            localStorage.removeItem("iv_user");
            sessionStorage.clear();
          } catch {}
          setTimeout(() => {
            window.location.href = "/admin/login?reason=demoted";
          }, 1200);
        } else {
          toast.info("Your account permissions have been updated. Refreshing session...");
          refreshUserRef.current();
        }
      }
    },
    []
  );
  useRealtimeEvent("team", "TEAM_MEMBER_ROLE_CHANGED", onTeamMemberRoleChanged);

  const onTeamMemberDeleted = useCallback(
    (payload: { memberId: string; fullName?: string; email?: string; deletedBy?: string }) => {
      setMembers((prev) => prev.filter((m) => m._id !== payload.memberId));
      if (payload.deletedBy && payload.deletedBy !== currentUserRef.current?.email) {
        toast.info(
          `Live Update: Member ${payload.fullName || payload.email} was removed by ${payload.deletedBy}`
        );
      }
    },
    []
  );
  useRealtimeEvent("team", "TEAM_MEMBER_DELETED", onTeamMemberDeleted);

  const onTeamInvitationUpdated = useCallback(
    (payload: {
      invitationId: string;
      status?: string;
      deliveryStatus?: Invitation["deliveryStatus"];
      deliveryAttempts?: number;
      lastDeliveryAttemptAt?: string | null;
      lastSentAt?: string | null;
      lastDeliveryError?: string | null;
    }) => {
      if (!payload?.invitationId) return;

      if (payload.deliveryStatus && payload.invitationId === generatedInviteIdRef.current) {
        setGeneratedInviteDeliveryStatus(payload.deliveryStatus);
      }

      let foundInList = false;
      setInvitations((prev) => {
        const idx = prev.findIndex((inv) => inv._id === payload.invitationId);
        if (idx === -1) return prev;
        foundInList = true;
        const current = prev[idx];
        const next = [...prev];
        next[idx] = {
          ...current,
          ...(payload.status ? { status: payload.status } : {}),
          ...(payload.deliveryStatus ? { deliveryStatus: payload.deliveryStatus } : {}),
          ...(typeof payload.deliveryAttempts === "number"
            ? { deliveryAttempts: payload.deliveryAttempts }
            : {}),
          ...(payload.lastDeliveryAttemptAt !== undefined
            ? { lastDeliveryAttemptAt: payload.lastDeliveryAttemptAt }
            : {}),
          ...(payload.lastSentAt !== undefined ? { lastSentAt: payload.lastSentAt } : {}),
          ...(payload.lastDeliveryError !== undefined
            ? { lastDeliveryError: payload.lastDeliveryError }
            : {}),
        };
        return next;
      });

      if (!foundInList) {
        getInvitations()
          .then((data: Invitation[]) => {
            setInvitations(data || []);
          })
          .catch(() => {});
      }
    },
    []
  );
  useRealtimeEvent("team", "TEAM_INVITATION_UPDATED", onTeamInvitationUpdated);

  const onTeamRequestUpdated = useCallback(() => {
    Promise.allSettled([getAccessRequests(), getTeamMembers()]).then(
      ([reqRes, memberRes]) => {
        if (reqRes.status === "fulfilled") setRequests(reqRes.value || []);
        if (memberRes.status === "fulfilled") setMembers(memberRes.value || []);
      }
    );
  }, []);
  useRealtimeEvent("team", "TEAM_REQUEST_UPDATED", onTeamRequestUpdated);

  const onVendorStatusChanged = useCallback(
    (payload: { vendorId: string; status: string; isActive: boolean; name?: string; updatedBy?: string }) => {
      updateDirectoryLists((prev) =>
        prev.map((v) =>
          v._id === payload.vendorId
            ? { ...v, status: payload.status, isActive: payload.isActive }
            : v
        )
      );
      if (payload.updatedBy && payload.updatedBy !== currentUserRef.current?.email) {
        toast.info(
          `Live Update: Account ${payload.name}'s status changed to ${payload.isActive ? "Active" : "Suspended"}`
        );
      }
    },
    [updateDirectoryLists]
  );
  useRealtimeEvent("users", "VENDOR_STATUS_CHANGED", onVendorStatusChanged);

  const onVendorRoleChanged = useCallback(
    (payload: { name?: string; newRole?: string; updatedBy?: string }) => {
      scheduleDirectorySync();
      if (payload.updatedBy && payload.updatedBy !== currentUserRef.current?.email) {
        toast.info(
          `Live Update: Account ${payload.name}'s role updated to ${payload.newRole}`
        );
      }
    },
    [scheduleDirectorySync]
  );
  useRealtimeEvent("users", "VENDOR_ROLE_CHANGED", onVendorRoleChanged);

  const onVendorDeleted = useCallback(
    (payload: { vendorId: string; name?: string; email?: string; deletedBy?: string }) => {
      updateDirectoryLists((prev) => prev.filter((v) => v._id !== payload.vendorId));
      if (payload.deletedBy && payload.deletedBy !== currentUserRef.current?.email) {
        toast.info(
          `Live Update: Account ${payload.name || payload.email} was deleted by ${payload.deletedBy}`
        );
      }
    },
    [updateDirectoryLists]
  );
  useRealtimeEvent("users", "VENDOR_DELETED", onVendorDeleted);

  const onUsersLogin = useCallback(
    (payload: {
      userId?: string;
      email?: string;
      lastLogin?: string;
      lastLoginIp?: string;
      ipAddress?: string;
      loginCount?: number;
    }) => {
      if (!payload?.email && !payload?.userId) return;

      updateDirectoryLists((prev) => patchUserLogin(prev, payload));

      setMembers((prev) =>
        prev.map((m) => {
          const isMatch =
            m._id === payload.userId ||
            (payload.email && m.email?.toLowerCase() === payload.email.toLowerCase());

          if (isMatch) {
            return {
              ...m,
              lastLogin: payload.lastLogin || new Date().toISOString(),
            };
          }
          return m;
        })
      );

      loadVendorsAndAudit();
    },
    [updateDirectoryLists, loadVendorsAndAudit]
  );
  useRealtimeEvent("users", "USER_LOGIN", onUsersLogin);

  const onTeamLogin = useCallback(
    (payload: {
      userId?: string;
      email?: string;
      lastLogin?: string;
      lastLoginIp?: string;
      ipAddress?: string;
      loginCount?: number;
    }) => {
      if (!payload?.email && !payload?.userId) return;
      updateDirectoryLists((prev) => patchUserLogin(prev, payload));
    },
    [updateDirectoryLists]
  );
  useRealtimeEvent("team", "USER_LOGIN", onTeamLogin);

  // Coalesced directory updates (no wildcard channel listener that causes reload storms)
  useRealtimeEvent("team", "USER_DIRECTORY_UPDATED", scheduleDirectorySync);
  useRealtimeEvent("users", "USER_DIRECTORY_UPDATED", scheduleDirectorySync);

  const handleGenerateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = inviteEmail.trim().toLowerCase();
    if (!cleanEmail) {
      toast.error("Please enter a valid email address.");
      return;
    }
    if (!EMAIL_REGEX.test(cleanEmail)) {
      toast.error("Please enter a valid email address (e.g. colleague@gmail.com).");
      return;
    }

    setSubmittingInvite(true);
    try {
      const res = await createInvitation({
        email: cleanEmail,
        role: inviteRole,
      });

      const createdInvite: Invitation | undefined = res.data.invitation;
      setGeneratedInviteUrl(res.data.inviteUrl);
      if (createdInvite?._id) {
        setGeneratedInviteId(createdInvite._id);
        setGeneratedInviteDeliveryStatus(createdInvite.deliveryStatus || "pending_send");
        setInvitations((prev) => [
          createdInvite,
          ...prev
            .filter((item) => item._id !== createdInvite._id)
            .map((item): Invitation =>
              item.email === createdInvite.email && item.status === "pending"
                ? {
                    ...item,
                    status: "revoked",
                    deliveryStatus: item.lastSentAt ? "sent" : "cancelled",
                  }
                : item
            ),
        ]);
      } else {
        setGeneratedInviteDeliveryStatus("pending_send");
      }
      setInviteEmail("");
      toast.success(res.message || "Invitation email queued.");
    } catch (err: unknown) {
      toast.error(
        getErrorMessage(err, "Failed to generate invitation.")
      );
    } finally {
      setSubmittingInvite(false);
    }
  };

  const handleResendInvite = useCallback(async (id: string) => {
    setResendingInviteId(id);
    try {
      const response = await resendInvitation(id);
      const updatedInvite: Invitation | undefined = response.data.invitation;
      setGeneratedInviteUrl(response.data.inviteUrl);
      if (updatedInvite?._id) {
        setGeneratedInviteId(updatedInvite._id);
        setGeneratedInviteDeliveryStatus(updatedInvite.deliveryStatus || "pending_send");
        setInvitations((prev) =>
          prev.map((item) => (item._id === updatedInvite._id ? updatedInvite : item))
        );
      } else {
        setGeneratedInviteDeliveryStatus("pending_send");
      }
      setActiveTab("invite");
      toast.success(response.message || "A fresh invitation email has been queued.");
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Unable to resend the invitation."));
    } finally {
      setResendingInviteId(null);
    }
  }, []);

  const handleCopyLink = useCallback(() => {
    if (!generatedInviteUrl) return;
    navigator.clipboard.writeText(generatedInviteUrl);
    setCopied(true);
    toast.success("Invitation link copied to clipboard!");
    setTimeout(() => setCopied(false), 2500);
  }, [generatedInviteUrl]);

  const handleApprove = useCallback(
    async (id: string) => {
      const role = selectedRoles[id] || "vendor";
      setApprovingId(id);
      try {
        const res = await approveAccessRequest(id, role);
        setRequests((prev) => prev.filter((item) => item._id !== id));
        toast.success(res.message || "Access request approved!");
        scheduleDirectorySync();
      } catch (err: unknown) {
        toast.error(getErrorMessage(err, "Failed to approve access request."));
      } finally {
        setApprovingId(null);
      }
    },
    [selectedRoles, scheduleDirectorySync]
  );

  const handleReject = useCallback((id: string) => {
    setConfirmAction({ type: "reject_request", id });
  }, []);

  const handleRevoke = useCallback((id: string) => {
    setConfirmAction({ type: "revoke_invite", id });
  }, []);

  const handleConfirmAction = async () => {
    if (!confirmAction) return;
    const { type, id } = confirmAction;

    if (type === "reject_request") {
      setRejectingId(id);
      try {
        const res = await rejectAccessRequest(id);
        setRequests((prev) => prev.filter((item) => item._id !== id));
        toast.success(res.message || "Access request rejected.");
        setConfirmAction(null);
      } catch (err: unknown) {
        toast.error(getErrorMessage(err, "Failed to reject access request."));
      } finally {
        setRejectingId(null);
      }
      return;
    }

    setRevokingInviteId(id);
    try {
      const response = await revokeInvitation(id);
      const updated = response?.data;
      setInvitations((prev) =>
        prev.map((inv) =>
          inv._id === id
            ? {
                ...inv,
                status: updated?.status || "revoked",
                deliveryStatus:
                  updated?.deliveryStatus ||
                  (inv.lastSentAt ? "sent" : "cancelled"),
                lastDeliveryError: null,
              }
            : inv
        )
      );
      toast.success("Invitation revoked successfully.");
      setConfirmAction(null);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, "Failed to revoke invitation."));
    } finally {
      setRevokingInviteId(null);
    }
  };

  /* -------------------------------------------------------------------------- */
  /*                     Calculated Role-Wise Real-Time Metrics                 */
  /* -------------------------------------------------------------------------- */
  const summarizeDirectory = (list: PlatformUser[]) => ({
    total: list.length,
    active: list.filter((u) => u.status === "active" && u.isActive !== false).length,
    loggedIn: list.filter(
      (u) => Boolean(u.lastLogin) || (u.loginCount && u.loginCount > 0)
    ).length,
  });

  const activeAdminsCount = superAdmins.filter(
    (m) => m.isActive !== false && m.status === "active"
  ).length;
  const vendorMetrics = summarizeDirectory(vendors);
  const professionalMetrics = summarizeDirectory(professionals);
  const consultantMetrics = summarizeDirectory(consultants);

  const roleTabs: Array<{
    id: TeamTab;
    label: string;
    count: number;
    Icon: typeof ShieldCheck;
    activeClass: string;
  }> = [
    {
      id: "members",
      label: "Super Admins",
      count: superAdmins.length,
      Icon: ShieldCheck,
      activeClass: "bg-[#0A1F66]",
    },
    {
      id: "vendors",
      label: "Coworking Vendors",
      count: vendors.length,
      Icon: Building2,
      activeClass: "bg-[#1E5BFF]",
    },
    {
      id: "professionals",
      label: "Verified Professionals",
      count: professionals.length,
      Icon: Award,
      activeClass: "bg-purple-700",
    },
    {
      id: "consultants",
      label: "i-VC Consultants",
      count: consultants.length,
      Icon: Compass,
      activeClass: "bg-amber-700",
    },
  ];

  const opsTabs: Array<{
    id: TeamTab;
    label: string;
    Icon: typeof Activity;
    badge?: number;
    badgeTone?: "amber" | "slate";
  }> = [
    { id: "audit", label: "Activity Stream", Icon: Activity },
    { id: "invite", label: "Invite Member", Icon: Mail },
    {
      id: "requests",
      label: "Access Requests",
      Icon: KeyRound,
      badge: requests.length,
      badgeTone: "amber",
    },
    {
      id: "invitations",
      label: "Invitations",
      Icon: Send,
      badge: invitations.length,
      badgeTone: "slate",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0A1F66]">
            Team &amp; Access Control
          </h1>
          <p className="text-sm text-slate-500">
            Manage Super Admins, Coworking Vendors, Verified Professionals, and i-VC Consultants role-wise with live audit monitoring.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadData(false)}
            disabled={loading}
            className="flex items-center gap-1.5"
          >
            <RefreshCw size={14} className={loading ? "animate-spin text-[#1E5BFF]" : ""} />
            Refresh
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={() => setActiveTab("invite")}
            className="flex items-center gap-1.5"
          >
            <UserPlus size={16} />
            Invite Member
          </Button>
        </div>
      </div>

      {/* Role-Wise Metric Cards (Click any card to switch directly to that role directory) */}
      <TeamMetricsCards
        totalAdminsCount={superAdmins.length}
        activeAdminsCount={activeAdminsCount}
        totalVendorsCount={vendorMetrics.total}
        activeVendorsCount={vendorMetrics.active}
        loggedInVendorsCount={vendorMetrics.loggedIn}
        totalProfessionalsCount={professionalMetrics.total}
        activeProfessionalsCount={professionalMetrics.active}
        loggedInProfessionalsCount={professionalMetrics.loggedIn}
        totalConsultantsCount={consultantMetrics.total}
        activeConsultantsCount={consultantMetrics.active}
        loggedInConsultantsCount={consultantMetrics.loggedIn}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
      />

      {/* Two-Group Non-Scrolling Role Directories & Operations Switcher */}
      <LayoutGroup id="admin-team-tabs">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          {/* Role Directories */}
          <div
            role="tablist"
            aria-label="Role-wise user directories"
            className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-xs"
          >
            {roleTabs.map(({ id, label, count, Icon, activeClass }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(id)}
                  className={`relative flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer sm:text-sm ${
                    isActive ? "text-white" : "text-slate-600 hover:bg-slate-50 hover:text-[#0A1F66]"
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="teamActiveRolePill"
                      transition={{ type: "spring", stiffness: 460, damping: 34 }}
                      className={`absolute inset-0 rounded-xl shadow-xs ${activeClass}`}
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-1.5 whitespace-nowrap">
                    <Icon size={15} />
                    <span>{label}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold leading-none ${
                        isActive
                          ? "bg-white/20 text-white"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {count}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Governance & Operations */}
          <div
            role="tablist"
            aria-label="Team governance and operations"
            className="flex flex-wrap items-center gap-1 rounded-2xl border border-slate-200/80 bg-slate-50/90 p-1.5"
          >
            {opsTabs.map(({ id, label, Icon, badge, badgeTone }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(id)}
                  className={`relative flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? "text-[#0A1F66]"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="teamActiveOpsPill"
                      transition={{ type: "spring", stiffness: 460, damping: 34 }}
                      className="absolute inset-0 rounded-xl bg-white shadow-xs ring-1 ring-slate-200/80"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-1.5">
                    <Icon size={14} className={isActive ? "text-[#1E5BFF]" : ""} />
                    <span>{label}</span>
                    {typeof badge === "number" && badge > 0 && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                          badgeTone === "amber"
                            ? "bg-amber-500 text-white"
                            : "bg-slate-200/80 text-slate-700"
                        }`}
                      >
                        {badge}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </LayoutGroup>

      {/* TAB 1: SUPER ADMINS (Strictly isolated to super_admin / superadmin accounts) */}
      {activeTab === "members" && (
        <TeamMembersTable
          members={superAdmins}
          currentUserId={currentUser?._id || currentUser?.id}
          currentUserEmail={currentUser?.email}
          isSuperAdmin={isSuperAdmin}
          updatingRoleId={updatingRoleId}
          onRoleChange={handleRoleChange}
          onToggleStatus={handleToggleStatus}
          onOpenDeleteModal={handleOpenDeleteModal}
        />
      )}

      {/* TAB 2: VENDORS (Coworking partners & marketplace accounts) */}
      {activeTab === "vendors" && (
        <VendorsDirectoryTable
          vendors={vendors}
          loading={loading}
          isSuperAdmin={isSuperAdmin}
          updatingRoleId={updatingVendorRoleId}
          updatingStatusId={updatingVendorStatusId}
          onRefresh={loadVendorsAndAudit}
          onToggleStatus={handleToggleVendorStatus}
          onRoleChange={handleVendorRoleChange}
          onOpenDeleteModal={handleOpenDeleteVendorModal}
          title="Registered Marketplace Coworking Vendors"
          subtitle="Coworking operators & space owners managing listings on the i-VANTAGE platform."
          badgeLabel="Total Partners"
          entityLabel="partners"
          iconType="vendor"
        />
      )}

      {/* TAB 3: PROFESSIONALS (Empaneled advisors) */}
      {activeTab === "professionals" && (
        <VendorsDirectoryTable
          vendors={professionals}
          loading={loading}
          isSuperAdmin={isSuperAdmin}
          updatingRoleId={updatingVendorRoleId}
          updatingStatusId={updatingVendorStatusId}
          onRefresh={loadVendorsAndAudit}
          onToggleStatus={handleToggleVendorStatus}
          onRoleChange={handleVendorRoleChange}
          onOpenDeleteModal={handleOpenDeleteVendorModal}
          title="Registered Verified Professionals & Advisors"
          subtitle="Empaneled legal, financial, tax, and architectural advisors on the i-VANTAGE platform."
          badgeLabel="Total Professionals"
          entityLabel="professionals"
          iconType="professional"
        />
      )}

      {/* TAB 4: CONSULTANTS (Independent i-VC advisors) */}
      {activeTab === "consultants" && (
        <VendorsDirectoryTable
          vendors={consultants}
          loading={loading}
          isSuperAdmin={isSuperAdmin}
          updatingRoleId={updatingVendorRoleId}
          updatingStatusId={updatingVendorStatusId}
          onRefresh={loadVendorsAndAudit}
          onToggleStatus={handleToggleVendorStatus}
          onRoleChange={handleVendorRoleChange}
          onOpenDeleteModal={handleOpenDeleteVendorModal}
          allowRoleChange={false}
          allowDelete={false}
          title="Registered i-VC Consultants"
          subtitle="Approved independent i-VANTAGE Consultants managing assigned portfolios, listings, and client enquiries."
          badgeLabel="Total Consultants"
          entityLabel="consultants"
          iconType="consultant"
        />
      )}

      {/* TAB 3: AUDIT LOGS */}
      {activeTab === "audit" && (
        <AuditLogsTable
          logs={auditLogs}
          loading={loading}
          onRefresh={loadVendorsAndAudit}
        />
      )}

      {/* TAB 4: INVITE FORM */}
      {activeTab === "invite" && (
        <TeamInviteForm
          inviteEmail={inviteEmail}
          setInviteEmail={setInviteEmail}
          inviteRole={inviteRole}
          setInviteRole={setInviteRole}
          roleOptions={inviteRoleOptions}
          expiresInHours={inviteExpiresInHours}
          submittingInvite={submittingInvite}
          generatedInviteUrl={generatedInviteUrl}
          deliveryStatus={generatedInviteDeliveryStatus}
          copied={copied}
          onSubmit={handleGenerateInvite}
          onCopyLink={handleCopyLink}
        />
      )}

      {/* TAB 5: ACCESS REQUESTS */}
      {activeTab === "requests" && (
        <AccessRequestsTable
          requests={requests}
          selectedRoles={selectedRoles}
          onRoleSelectChange={(id: string, role: string) =>
            setSelectedRoles((prev) => ({ ...prev, [id]: role }))
          }
          approvingId={approvingId}
          rejectingId={rejectingId}
          onApprove={handleApprove}
          onReject={handleReject}
        />
      )}

      {/* TAB 6: INVITATIONS HISTORY */}
      {activeTab === "invitations" && (
        <InvitationsHistoryTable
          invitations={invitations}
          onRevoke={handleRevoke}
          onResend={handleResendInvite}
          resendingId={resendingInviteId}
          revokingId={revokingInviteId}
        />
      )}

      {/* Delete Admin Member Confirmation Accessible Modal */}
      {memberToDelete && (
        <ConfirmDialog
          open={deleteModalOpen}
          title="Delete Team Member"
          variant="danger"
          confirmLabel="Yes, Delete Member"
          cancelLabel="Cancel"
          loading={isDeleting}
          onConfirm={handleConfirmDelete}
          onCancel={() => {
            setDeleteModalOpen(false);
            setMemberToDelete(null);
          }}
          description={
            <div className="space-y-3">
              <p className="text-xs text-slate-500">
                Permanent account deletion &amp; access revocation
              </p>
              <div className="rounded-xl border border-rose-100 bg-rose-50/70 p-3.5 text-xs text-rose-800 space-y-1.5">
                <p className="font-semibold text-rose-900">
                  Warning: This action cannot be undone.
                </p>
                <p>
                  You are about to permanently remove{" "}
                  <strong className="font-bold underline">
                    {memberToDelete.fullName}
                  </strong>{" "}
                  ({memberToDelete.email}).
                </p>
                <p className="text-rose-700/80">
                  This user will be permanently deleted from the database and immediately
                  blocked from accessing the administration console and all APIs.
                </p>
              </div>
            </div>
          }
        />
      )}

      {/* Delete Vendor / Professional Confirmation Accessible Modal */}
      {vendorToDelete && (
        <ConfirmDialog
          open={deleteVendorModalOpen}
          title={
            vendorToDelete.role === "professional"
              ? "Delete Verified Professional"
              : "Delete Marketplace Vendor"
          }
          variant="danger"
          confirmLabel={
            vendorToDelete.role === "professional"
              ? "Yes, Delete Professional"
              : "Yes, Delete Vendor"
          }
          cancelLabel="Cancel"
          loading={isDeletingVendor}
          onConfirm={handleConfirmDeleteVendor}
          onCancel={() => {
            setDeleteVendorModalOpen(false);
            setVendorToDelete(null);
          }}
          description={
            <div className="space-y-3">
              <p className="text-xs text-slate-500">
                {vendorToDelete.role === "professional"
                  ? "Permanent professional deletion & portal access revocation"
                  : "Permanent partner deletion & marketplace revocation"}
              </p>
              <div className="rounded-xl border border-rose-100 bg-rose-50/70 p-3.5 text-xs text-rose-800 space-y-1.5">
                <p className="font-semibold text-rose-900">
                  Warning: This action cannot be undone.
                </p>
                <p>
                  You are about to permanently remove{" "}
                  <strong className="font-bold underline">
                    {vendorToDelete.businessName || vendorToDelete.name}
                  </strong>{" "}
                  ({vendorToDelete.email}).
                </p>
                <p className="text-rose-700/80">
                  {vendorToDelete.role === "professional"
                    ? "This professional will be permanently removed from the directory and blocked from accessing the professional portal and APIs."
                    : "This partner will be permanently deleted from the database and immediately blocked from accessing the partner portal, managing listings, and accessing APIs."}
                </p>
              </div>
            </div>
          }
        />
      )}

      {/* Accessible Confirmation Modal for Revoking Invitations / Rejecting Requests */}
      {confirmAction && (
        <ConfirmDialog
          open={Boolean(confirmAction)}
          title={
            confirmAction.type === "revoke_invite"
              ? "Revoke Pending Invitation"
              : "Reject Access Request"
          }
          variant="danger"
          confirmLabel={
            confirmAction.type === "revoke_invite"
              ? "Yes, Revoke Invitation"
              : "Yes, Reject Request"
          }
          cancelLabel="Cancel"
          loading={Boolean(
            confirmAction.type === "revoke_invite"
              ? revokingInviteId === confirmAction.id
              : rejectingId === confirmAction.id
          )}
          onConfirm={handleConfirmAction}
          onCancel={() => setConfirmAction(null)}
          description={
            confirmAction.type === "revoke_invite" ? (
              <p className="text-xs leading-relaxed text-slate-600">
                Revoking this invitation will immediately invalidate its single-use link and cancel any pending delivery for{" "}
                <strong className="font-semibold text-slate-900">
                  {invitations.find((inv) => inv._id === confirmAction.id)?.email || "this recipient"}
                </strong>
                . You can create a fresh invitation at any time.
              </p>
            ) : (
              <p className="text-xs leading-relaxed text-slate-600">
                Rejecting this access request will prevent{" "}
                <strong className="font-semibold text-slate-900">
                  {requests.find((req) => req._id === confirmAction.id)?.email || "this applicant"}
                </strong>{" "}
                from signing in with this request.
              </p>
            )
          }
        />
      )}
    </div>
  );
}
