export const INVITATION_ROLE_OPTIONS = Object.freeze([
  {
    value: "super_admin",
    label: "Super Administrator",
    description: "Full administration and platform access.",
    portal: "admin",
    destination: "/admin/dashboard",
    requiredFields: ["fullName", "password"],
  },
  {
    value: "vendor",
    label: "Coworking Partner",
    description: "Manage workspace listings and partner enquiries.",
    portal: "vendor",
    destination: "/vendor",
    requiredFields: ["fullName", "phone", "businessName", "password"],
  },
  {
    value: "user",
    label: "Member / Client",
    description: "Access member services and workspace enquiries.",
    portal: "all",
    destination: "/",
    requiredFields: ["fullName", "password"],
  },
  {
    value: "professional",
    label: "Verified Professional",
    description: "Access the professional partner portal.",
    portal: "professional",
    destination: "/dashboard/professional",
    requiredFields: ["fullName", "phone", "password"],
  },
]);

const invitationRolesByValue = new Map(
  INVITATION_ROLE_OPTIONS.map((option) => [option.value, option])
);

export function getInvitationRole(role) {
  if (role === "superadmin") return invitationRolesByValue.get("super_admin");
  return invitationRolesByValue.get(role);
}

export function invitationRoleDestination(role) {
  return getInvitationRole(role)?.destination || "/";
}
