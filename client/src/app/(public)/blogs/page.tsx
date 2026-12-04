import { Metadata } from "next";
import Container from "@/components/common/Container";
import BlogHero from "@/modules/blog/components/BlogHero";
import BlogsLiveSection from "@/modules/blog/components/BlogsLiveSection";
import BlogCTA from "@/modules/blog/components/BlogCTA";
import {
  getPublicBlogs,
  getFeaturedBlog,
  getBlogCategories,
} from "@/modules/blog/blog.api";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Business Insights & Workspace Intelligence | i-VANTAGE",
  description:
    "Explore authoritative insights on virtual offices, business setup, company registration, coworking spaces, and regulatory compliance in Gurgaon and India.",
  alternates: {
    canonical: "https://i-vantage.in/blogs",
  },
  openGraph: {
    title: "Business Insights & Workspace Intelligence | i-VANTAGE",
    description:
      "Explore authoritative insights on virtual offices, business setup, company registration, coworking spaces, and regulatory compliance in Gurgaon and India.",
    url: "https://i-vantage.in/blogs",
    siteName: "i-VANTAGE Business Hub",
    locale: "en_US",
    type: "website",
  },
};

export default async function BlogsPage() {
  // Fetch initial data concurrently on server
  const [blogsData, featuredBlog, categories] = await Promise.all([
    getPublicBlogs({ page: 1, limit: 12 }).catch(() => ({
      blogs: [],
      total: 0,
      page: 1,
      totalPages: 1,
    })),
    getFeaturedBlog().catch(() => null),
    getBlogCategories().catch(() => []),
  ]);

  return (
    <div className="bg-slate-50/50 pb-20">
      {/* Editorial Hero */}
      <BlogHero />

      <Container className="mt-12 space-y-16">
        {/* Live-Synchronized Featured Article & Dynamic Blog Grid */}
        <BlogsLiveSection
          initialBlogsData={blogsData}
          initialFeaturedBlog={featuredBlog}
          initialCategories={categories}
        />

        {/* Conversion CTA Block */}
        <BlogCTA />
      </Container>
    </div>
  );
}
