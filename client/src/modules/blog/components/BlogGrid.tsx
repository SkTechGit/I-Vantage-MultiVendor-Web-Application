"use client";

import clsx from "clsx";
import { Blog, BlogCategory } from "../blog.types";
import BlogCard from "./BlogCard";
import BlogCategoryFilter from "./BlogCategoryFilter";
import BlogSearch from "./BlogSearch";
import { FileQuestion, ChevronLeft, ChevronRight } from "lucide-react";

interface Props {
  blogs: Blog[];
  total: number;
  allTotal: number;
  page: number;
  totalPages: number;
  categories: BlogCategory[];
  selectedCategory: string;
  searchQuery: string;
  isSyncing?: boolean;
  onCategoryChange: (slug: string) => void;
  onSearchChange: (query: string) => void;
  onPageChange: (page: number) => void;
  onReset: () => void;
}

export default function BlogGrid({
  blogs,
  total,
  allTotal,
  page,
  totalPages,
  categories,
  selectedCategory,
  searchQuery,
  isSyncing = false,
  onCategoryChange,
  onSearchChange,
  onPageChange,
  onReset,
}: Props) {
  return (
    <div className="space-y-8">
      {/* Controls Bar: Search & Category Filter */}
      <div className="space-y-4 rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-6">
        <BlogSearch value={searchQuery} onChange={onSearchChange} />

        <div className="border-t border-slate-100 pt-4">
          <BlogCategoryFilter
            categories={categories}
            selectedCategory={selectedCategory}
            onSelectCategory={onCategoryChange}
            totalAllCount={allTotal}
          />
        </div>
      </div>

      {/* Grid Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#0A1F66] sm:text-2xl">
            Latest Insights
          </h2>
          <p className="text-xs text-slate-500 sm:text-sm">
            Showing {blogs.length} of {total} articles
          </p>
        </div>

        {(selectedCategory !== "all" || searchQuery) && (
          <button
            type="button"
            onClick={onReset}
            className="text-xs font-semibold text-[#1E5BFF] hover:underline"
          >
            Reset Filters
          </button>
        )}
      </div>

      {/* Blog Cards Grid */}
      {blogs.length > 0 ? (
        <div
          className={clsx(
            "grid grid-cols-1 gap-6 transition-opacity duration-200 sm:grid-cols-2 lg:grid-cols-3 sm:gap-8",
            isSyncing && "opacity-70"
          )}
        >
          {blogs.map((blog) => (
            <BlogCard key={blog._id} blog={blog} />
          ))}
        </div>
      ) : (
        /* Empty State */
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-200 bg-white py-16 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-[#1E5BFF]">
            <FileQuestion size={28} />
          </div>
          <h3 className="mt-4 text-lg font-bold text-[#0A1F66]">
            No insights found
          </h3>
          <p className="mt-2 max-w-sm text-sm text-slate-500">
            {searchQuery
              ? `No articles matched your search "${searchQuery}". Try another keyword or clear the search.`
              : "No articles found in this category yet. Check back soon for new publications."}
          </p>
          <button
            type="button"
            onClick={onReset}
            className="mt-6 inline-flex items-center rounded-xl bg-[#0A1F66] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#1E5BFF]"
          >
            Browse All Insights
          </button>
        </div>
      )}

      {/* Server-Backed Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-6">
          <button
            type="button"
            disabled={page <= 1 || isSyncing}
            onClick={() => onPageChange(Math.max(1, page - 1))}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronLeft size={16} />
          </button>

          <span className="px-4 text-xs font-semibold text-slate-600">
            Page {page} of {totalPages}
          </span>

          <button
            type="button"
            disabled={page >= totalPages || isSyncing}
            onClick={() => onPageChange(Math.min(totalPages, page + 1))}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
