import type { LucideIcon } from "lucide-react";
import {
  BookOpen,
  Briefcase,
  Building2,
  CheckCircle2,
  ClipboardList,
  FileCheck2,
  FileDiff,
  FileText,
  FolderOpen,
  Handshake,
  Images,
  Kanban,
  Layers,
  LayoutDashboard,
  Mail,
  MapPinned,
  Newspaper,
  PhoneCall,
  ShieldCheck,
  Sparkles,
  Store,
  UserCheck,
  UserCog,
  Users,
} from "lucide-react";

export interface AdminNavItem {
  title: string;
  href: string;
  icon: LucideIcon;
  subtitle?: string;
  keywords?: string[];
}

export interface AdminNavCategory {
  id: string;
  label: string;
  shortLabel?: string;
  icon: LucideIcon;
  items: AdminNavItem[];
}

export const ADMIN_DASHBOARD_ITEM: AdminNavItem = {
  title: "Dashboard",
  href: "/admin/dashboard",
  icon: LayoutDashboard,
  subtitle: "High-level metrics, enquiries, and platform activity",
  keywords: ["home", "overview", "stats", "kpi"],
};

export const ADMIN_NAV_CATEGORIES: AdminNavCategory[] = [
  {
    id: "marketplace",
    label: "Marketplace",
    icon: Store,
    items: [
      {
        title: "Approvals Queue",
        href: "/admin/approvals",
        icon: CheckCircle2,
        subtitle: "Review newly submitted coworking listings",
        keywords: ["approve", "pending", "coworking", "listings"],
      },
      {
        title: "Listing Revisions",
        href: "/admin/listings/revisions",
        icon: FileDiff,
        subtitle: "Compare and approve pending listing updates",
        keywords: ["diffs", "changes", "edits", "listings"],
      },
      {
        title: "Marketplace Listings",
        href: "/admin/listings",
        icon: Building2,
        subtitle: "Browse and manage all published space listings",
        keywords: ["all properties", "spaces", "coworking", "inventory"],
      },
    ],
  },
  {
    id: "content",
    label: "Content & Catalog",
    icon: Newspaper,
    items: [
      {
        title: "Blogs & CMS",
        href: "/admin/blogs",
        icon: Newspaper,
        subtitle: "Manage editorial articles, drafts, and SEO",
        keywords: ["articles", "cms", "posts", "write"],
      },
      {
        title: "Media Assets",
        href: "/admin/media",
        icon: Images,
        subtitle: "Browse and upload Cloudinary image assets",
        keywords: ["images", "photos", "gallery", "upload"],
      },
      {
        title: "Categories",
        href: "/admin/categories",
        icon: FolderOpen,
        subtitle: "Organize taxonomy and workspace categories",
        keywords: ["taxonomy", "groups", "sectors"],
      },
      {
        title: "Amenities",
        href: "/admin/amenities",
        icon: Sparkles,
        subtitle: "Configure workspace amenities and badges",
        keywords: ["facilities", "features", "perks"],
      },
      {
        title: "Services",
        href: "/admin/services",
        icon: Briefcase,
        subtitle: "Configure business services, pricing, and descriptions",
        keywords: ["products", "catalog", "offerings"],
      },
    ],
  },
  {
    id: "leads",
    label: "Leads & CRM",
    icon: Users,
    items: [
      {
        title: "Leads",
        href: "/admin/leads",
        icon: Users,
        subtitle: "Review incoming client enquiries and assignments",
        keywords: ["inquiries", "enquiries", "contacts", "clients"],
      },
      {
        title: "CRM Pipeline",
        href: "/admin/crm",
        icon: Kanban,
        subtitle: "Track CRM sync, follow-ups, and lead pipeline stages",
        keywords: ["pipeline", "sales", "deals", "stages"],
      },
    ],
  },
  {
    id: "professionals",
    label: "Professionals",
    icon: UserCheck,
    items: [
      {
        title: "All Professionals",
        href: "/admin/professionals",
        icon: UserCheck,
        subtitle: "Manage verified professional profiles and directories",
        keywords: ["experts", "consultants", "directory"],
      },
      {
        title: "Review Queue & Diffs",
        href: "/admin/professionals/revisions",
        icon: FileCheck2,
        subtitle: "Approve profile edits from verified professionals",
        keywords: ["diffs", "revisions", "verification"],
      },
      {
        title: "Client Enquiries",
        href: "/admin/professionals/enquiries",
        icon: Mail,
        subtitle: "Monitor client enquiries sent to professionals",
        keywords: ["messages", "requests", "leads"],
      },
    ],
  },
  {
    id: "ivc",
    label: "i-VC Network",
    icon: Handshake,
    items: [
      {
        title: "Applications",
        href: "/admin/consultants/applications",
        icon: ClipboardList,
        subtitle: "Review Join-as-Consultant onboarding applications",
        keywords: ["consultants", "onboarding", "applicants"],
      },
      {
        title: "Consultant Directory",
        href: "/admin/consultants/directory",
        icon: UserCog,
        subtitle: "Manage active and suspended i-VC consultants",
        keywords: ["consultants", "roster", "status"],
      },
      {
        title: "Official Contacts",
        href: "/admin/consultants/contacts",
        icon: PhoneCall,
        subtitle: "Assign official company phones and emails",
        keywords: ["phone", "email", "contact resolver"],
      },
      {
        title: "Partner Pipeline",
        href: "/admin/consultants/partners",
        icon: Handshake,
        subtitle: "Track consultant-referred property suggestions",
        keywords: ["partners", "referrals", "pipeline"],
      },
      {
        title: "Consultant Resources",
        href: "/admin/consultants/resources",
        icon: BookOpen,
        subtitle: "Publish private PDFs and playbooks for consultants",
        keywords: ["resources", "documents", "playbooks"],
      },
    ],
  },
  {
    id: "properties",
    label: "Property Ops",
    icon: MapPinned,
    items: [
      {
        title: "Properties Registry",
        href: "/admin/properties",
        icon: Building2,
        subtitle: "Master properties ledger and consultant assignments",
        keywords: ["all properties", "registry", "assignments"],
      },
      {
        title: "Allocation Matrix",
        href: "/admin/consultants/allocation",
        icon: Layers,
        subtitle: "View portfolio load balance across consultants",
        keywords: ["matrix", "capacity", "portfolio"],
      },
    ],
  },
  {
    id: "administration",
    label: "Administration",
    icon: ShieldCheck,
    items: [
      {
        title: "Team & Access",
        href: "/admin/team",
        icon: ShieldCheck,
        subtitle: "Manage administrators, invitations, and role access",
        keywords: ["users", "security", "invites", "superadmin"],
      },
      {
        title: "Our Team Profiles",
        href: "/admin/team-profiles",
        icon: Users,
        subtitle: "Edit published team profiles and their public card presentation",
        keywords: ["team", "profiles", "people", "bios", "photos"],
      },
      {
        title: "Document Generation",
        href: "/admin/document-generation",
        icon: FileText,
        subtitle: "Generate legal agreements, undertakings, and NOCs",
        keywords: ["documents", "legal", "noc", "leave license", "n8n"],
      },
    ],
  },
];

export const ALL_ADMIN_NAV_ITEMS: Array<
  AdminNavItem & { categoryId: string; categoryLabel: string }
> = [
  {
    ...ADMIN_DASHBOARD_ITEM,
    categoryId: "overview",
    categoryLabel: "Overview",
  },
  ...ADMIN_NAV_CATEGORIES.flatMap((category) =>
    category.items.map((item) => ({
      ...item,
      categoryId: category.id,
      categoryLabel: category.label,
    }))
  ),
];

export function isAdminHrefActive(pathname: string, href: string): boolean {
  if (!pathname) return false;
  if (pathname === href) return true;
  if (href === ADMIN_DASHBOARD_ITEM.href) return false;
  if (!pathname.startsWith(`${href}/`)) return false;

  const hasMoreSpecificMatch = ALL_ADMIN_NAV_ITEMS.some(
    (other) =>
      other.href !== href &&
      other.href.length > href.length &&
      (pathname === other.href || pathname.startsWith(`${other.href}/`))
  );

  return !hasMoreSpecificMatch;
}

export function findActiveAdminCategoryId(pathname: string): string | null {
  for (const category of ADMIN_NAV_CATEGORIES) {
    if (category.items.some((item) => isAdminHrefActive(pathname, item.href))) {
      return category.id;
    }
  }
  return null;
}

export function resolveAdminBreadcrumb(pathname: string): {
  label: string;
  group: string;
} {
  const matched = ALL_ADMIN_NAV_ITEMS.find((item) =>
    isAdminHrefActive(pathname, item.href)
  );
  if (matched) {
    return {
      label: matched.title,
      group: matched.categoryLabel,
    };
  }
  return {
    label: "Admin Console",
    group: "Workspace",
  };
}
