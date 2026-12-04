import TeamProfilesManagement from "@/modules/admin/components/teamProfiles/TeamProfilesManagement";

export const metadata = {
  title: "Our Team Profiles | i-VANTAGE Admin",
  description: "Manage the public i-VANTAGE team profiles and card presentation.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminTeamProfilesPage() {
  return <TeamProfilesManagement />;
}
