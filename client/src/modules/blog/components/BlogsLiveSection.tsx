"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Blog, BlogCategory, BlogListResponse } from "../blog.types";
import {
  getBlogCategories,
  getFeaturedBlog,
  getPublicBlogs,
} from "../blog.api";
import { useRealtimeEvent } from "@/context/RealtimeContext";
import FeaturedBlogCard from "./FeaturedBlogCard";
import BlogGrid from "./BlogGrid";

const PUBLIC_BLOG_PAGE_SIZE = 12;

interface Props {
  initialBlogsData: BlogListResponse;
  initialFeaturedBlog: Blog | null;
  initialCategories: BlogCategory[];
}

/**
 * Synchronizes the public blog showcase (featured article, category counts, and grid)
 * with backend mutations via immediate mount reconciliation, focus refresh, and real-time events.
 */
export default function BlogsLiveSection({
  initialBlogsData,
  initialFeaturedBlog,
  initialCategories,
}: Props) {
  const router = useRouter();

  const [blogsData, setBlogsData] = useState<BlogListResponse>(initialBlogsData);
  const [featuredBlog, setFeaturedBlog] = useState<Blog | null>(initialFeaturedBlog);
  const [categories, setCategories] = useState<BlogCategory[]>(initialCategories);
  const [allPublishedTotal, setAllPublishedTotal] = useState<number>(initialBlogsData.total);

  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [debouncedSearch, setDebouncedSearch] = useState<string>("");
  const [currentPage, setCurrentPage] = useState<number>(initialBlogsData.page || 1);
  const [isFetching, setIsFetching] = useState<boolean>(false);

  const requestSeqRef = useRef(0);
  const gridAnchorRef = useRef<HTMLElement | null>(null);
  const realtimeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const filterStateRef = useRef({
    category: "all",
    search: "",
    page: 1,
  });

  useEffect(() => {
    filterStateRef.current = {
      category: selectedCategory,
      search: debouncedSearch,
      page: currentPage,
    };
  }, [selectedCategory, debouncedSearch, currentPage]);

  // Debounce search input before hitting the backend list endpoint
  useEffect(() => {
    const trimmed = searchQuery.trim();
    const timer = setTimeout(() => {
      setDebouncedSearch((prev) => {
        if (prev === trimmed) return prev;
        setCurrentPage(1);
        return trimmed;
      });
    }, 250);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchLiveBlogs = useCallback(
    async ({
      page,
      category,
      search,
      includeMeta = false,
      silent = false,
    }: {
      page: number;
      category: string;
      search: string;
      includeMeta?: boolean;
      silent?: boolean;
    }) => {
      const seq = ++requestSeqRef.current;
      if (!silent) {
        setIsFetching(true);
      }

      try {
        const listPromise = getPublicBlogs({
          page,
          limit: PUBLIC_BLOG_PAGE_SIZE,
          category: category !== "all" ? category : undefined,
          search: search || undefined,
        });

        if (includeMeta) {
          const [nextBlogsData, nextFeatured, nextCategories] = await Promise.all([
            listPromise,
            getFeaturedBlog().catch(() => null),
            getBlogCategories().catch(() => null),
          ]);

          if (seq !== requestSeqRef.current) return;

          setBlogsData(nextBlogsData);
          if (nextBlogsData.blogs.length === 0 && page > 1 && nextBlogsData.total > 0) {
            setCurrentPage(Math.max(1, nextBlogsData.totalPages));
          }
          setFeaturedBlog(nextFeatured);
          if (nextCategories) {
            setCategories(nextCategories);
            if (category === "all" && !search) {
              setAllPublishedTotal(nextBlogsData.total);
            } else {
              const catSum = nextCategories.reduce(
                (sum, item) => sum + (item.postCount || 0),
                0
              );
              setAllPublishedTotal(catSum);
            }
          } else if (category === "all" && !search) {
            setAllPublishedTotal(nextBlogsData.total);
          }
        } else {
          const nextBlogsData = await listPromise;
          if (seq !== requestSeqRef.current) return;

          setBlogsData(nextBlogsData);
          if (category === "all" && !search) {
            setAllPublishedTotal(nextBlogsData.total);
          }
        }
      } catch (err) {
        console.error("Failed to synchronize public blogs:", err);
      } finally {
        if (seq === requestSeqRef.current && !silent) {
          setIsFetching(false);
        }
      }
    },
    []
  );

  // Sync filtered/paginated list whenever query parameters change, and reconcile immediately on mount
  const isInitialMountRef = useRef(true);
  useEffect(() => {
    const isInitial = isInitialMountRef.current;
    isInitialMountRef.current = false;

    fetchLiveBlogs({
      page: currentPage,
      category: selectedCategory,
      search: debouncedSearch,
      includeMeta: isInitial,
      silent: isInitial,
    });
  }, [currentPage, selectedCategory, debouncedSearch, fetchLiveBlogs]);

  // Reconcile when browser tab regains focus or visibility
  useEffect(() => {
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState && document.visibilityState !== "visible") return;
      const { page, category, search } = filterStateRef.current;
      fetchLiveBlogs({ page, category, search, includeMeta: true, silent: true });
    };

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [fetchLiveBlogs]);

  // Real-time synchronization from Admin/Professional CMS via SSE/Poll & same-browser BroadcastChannel
  const handleRealtimeSync = useCallback(() => {
    if (realtimeTimerRef.current) {
      clearTimeout(realtimeTimerRef.current);
    }
    realtimeTimerRef.current = setTimeout(() => {
      const { page, category, search } = filterStateRef.current;
      fetchLiveBlogs({ page, category, search, includeMeta: true, silent: true });
      router.refresh();
    }, 200);
  }, [fetchLiveBlogs, router]);

  useEffect(() => {
    return () => {
      if (realtimeTimerRef.current) {
        clearTimeout(realtimeTimerRef.current);
      }
    };
  }, []);

  useRealtimeEvent("public_blogs", handleRealtimeSync);
  useRealtimeEvent("blogs", handleRealtimeSync);

  const handleCategoryChange = (slug: string) => {
    setSelectedCategory(slug);
    setCurrentPage(1);
  };

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
  };

  const handlePageChange = (nextPage: number) => {
    setCurrentPage(nextPage);
    gridAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleResetFilters = () => {
    setSelectedCategory("all");
    setSearchQuery("");
    setDebouncedSearch("");
    setCurrentPage(1);
  };

  return (
    <>
      {featuredBlog && (
        <section aria-label="Featured Article">
          <FeaturedBlogCard blog={featuredBlog} />
        </section>
      )}

      <section ref={gridAnchorRef} aria-label="Latest Insights">
        <BlogGrid
          blogs={blogsData.blogs}
          total={blogsData.total}
          allTotal={allPublishedTotal}
          page={blogsData.page}
          totalPages={blogsData.totalPages}
          categories={categories}
          selectedCategory={selectedCategory}
          searchQuery={searchQuery}
          isSyncing={isFetching}
          onCategoryChange={handleCategoryChange}
          onSearchChange={handleSearchChange}
          onPageChange={handlePageChange}
          onReset={handleResetFilters}
        />
      </section>
    </>
  );
}
