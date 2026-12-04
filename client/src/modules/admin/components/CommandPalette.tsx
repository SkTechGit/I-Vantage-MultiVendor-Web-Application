"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import {
  Search,
  LayoutDashboard,
  PlusCircle,
  ArrowRight,
  Sparkles,
} from "lucide-react";
import { ALL_ADMIN_NAV_ITEMS } from "../navigation.config";

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

interface CommandItem {
  id: string;
  title: string;
  subtitle?: string;
  category: string;
  href: string;
  icon: typeof LayoutDashboard;
  keywords?: string[];
}

const COMMAND_ITEMS: CommandItem[] = [
  ...ALL_ADMIN_NAV_ITEMS.map((item) => ({
    id: `nav-${item.href}`,
    title: item.title,
    subtitle: item.subtitle,
    category: item.categoryLabel,
    href: item.href,
    icon: item.icon,
    keywords: [
      ...(item.keywords || []),
      item.categoryLabel.toLowerCase(),
      item.href,
    ],
  })),
  {
    id: "action-new-blog",
    title: "Write New Blog Article",
    subtitle: "Open the rich text editor to compose an article",
    category: "Quick Actions",
    href: "/admin/blogs/new",
    icon: PlusCircle,
    keywords: ["create", "publish"],
  },
  {
    id: "action-add-service",
    title: "Create New Service",
    subtitle: "Add a new business service listing",
    category: "Quick Actions",
    href: "/admin/services",
    icon: PlusCircle,
    keywords: ["create", "new", "offering"],
  },
  {
    id: "action-invite-admin",
    title: "Invite Team Member",
    subtitle: "Send an invitation link to a colleague",
    category: "Quick Actions",
    href: "/admin/team",
    icon: PlusCircle,
    keywords: ["invite", "colleague", "role"],
  },
  {
    id: "action-doc-gen",
    title: "Generate Client Documents",
    subtitle: "Launch Legal & Operations document generation workflow",
    category: "Quick Actions",
    href: "/admin/document-generation",
    icon: PlusCircle,
    keywords: ["generate", "noc", "leave license", "undertaking"],
  },
];

export default function CommandPalette({ isOpen, onClose }: Props) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        setQuery("");
        setSelectedIndex(0);
        inputRef.current?.focus();
      }, 20);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  const filteredItems = useMemo(() => {
    if (!query.trim()) return COMMAND_ITEMS;
    const q = query.toLowerCase().trim();
    return COMMAND_ITEMS.filter((item) => {
      return (
        item.title.toLowerCase().includes(q) ||
        item.subtitle?.toLowerCase().includes(q) ||
        item.keywords?.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [query]);

  // Handle keyboard navigation
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          prev + 1 >= filteredItems.length ? 0 : prev + 1
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          prev - 1 < 0 ? Math.max(0, filteredItems.length - 1) : prev - 1
        );
      } else if (e.key === "Enter") {
        e.preventDefault();
        const selected = filteredItems[selectedIndex];
        if (selected) {
          router.push(selected.href);
          onClose();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, filteredItems, selectedIndex, router, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    itemRefs.current[selectedIndex]?.scrollIntoView({ block: "nearest" });
  }, [isOpen, selectedIndex]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: "easeOut" }}
          className="fixed inset-0 z-[100] flex items-start justify-center pt-10 sm:pt-24 px-3 sm:px-4 pb-4 bg-slate-950/45 backdrop-blur-xs"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-xl max-h-[85dvh] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
        {/* Search Input Bar */}
        <div className="relative flex shrink-0 items-center border-b border-slate-100 px-4 py-3.5">
          <Search className="h-5 w-5 text-slate-400 shrink-0 mr-3" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Search pages, operations, tools..."
            className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="text-xs text-slate-400 hover:text-slate-600 px-1.5 py-0.5 rounded bg-slate-100 mr-2"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="text-[11px] font-medium tracking-wide text-slate-500 hover:text-slate-800 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded cursor-pointer"
          >
            ESC
          </button>
        </div>

        {/* Results List */}
        <div className="flex-1 min-h-0 max-h-80 overflow-y-auto p-2 scrollbar-thin scrollbar-thumb-slate-200">
          {filteredItems.length === 0 ? (
            <div className="py-12 text-center text-slate-500">
              <Sparkles className="mx-auto h-8 w-8 text-slate-300 mb-2" />
              <p className="text-sm font-medium">No matching commands found</p>
              <p className="text-xs text-slate-400 mt-1">
                Try searching for &quot;leads&quot;, &quot;services&quot;, or &quot;blogs&quot;
              </p>
            </div>
          ) : (
            <LayoutGroup id="admin-cmd-palette">
              <div className="space-y-1">
                {filteredItems.map((item, index) => {
                  const isSelected = index === selectedIndex;
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      ref={(el) => {
                        itemRefs.current[index] = el;
                      }}
                      type="button"
                      onClick={() => {
                        router.push(item.href);
                        onClose();
                      }}
                      onMouseEnter={() => setSelectedIndex(index)}
                      className={`relative w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-left transition-colors duration-100 cursor-pointer ${
                        isSelected
                          ? "text-blue-900"
                          : "text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {isSelected && (
                        <motion.span
                          layoutId="cmdActiveRow"
                          transition={{ type: "spring", stiffness: 450, damping: 35 }}
                          className="pointer-events-none absolute inset-0 rounded-xl bg-blue-50/90 ring-1 ring-blue-200/70"
                        />
                      )}
                      <div className="relative z-10 flex items-center gap-3 min-w-0">
                        <div
                          className={`flex h-8 w-8 items-center justify-center rounded-lg shrink-0 transition-colors ${
                            isSelected
                              ? "bg-[#2563EB] text-white"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          <Icon size={16} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-semibold truncate">
                              {item.title}
                            </p>
                            <span
                              className={`text-[10px] font-medium px-1.5 py-0.5 rounded border ${
                                item.category === "Quick Actions"
                                  ? "bg-amber-50 text-amber-700 border-amber-200"
                                  : "bg-slate-100 text-slate-600 border-slate-200"
                              }`}
                            >
                              {item.category}
                            </span>
                          </div>
                          {item.subtitle && (
                            <p className="text-xs text-slate-500 truncate mt-0.5">
                              {item.subtitle}
                            </p>
                          )}
                        </div>
                      </div>
                      {isSelected && (
                        <ArrowRight className="relative z-10 h-4 w-4 text-[#2563EB] shrink-0 ml-2" />
                      )}
                    </button>
                  );
                })}
              </div>
            </LayoutGroup>
          )}
        </div>

        {/* Footer info bar */}
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/80 px-4 py-2.5 text-[11px] text-slate-500">
          <div className="flex items-center gap-2">
            <span>Navigate:</span>
            <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px] text-slate-600">
              ↑
            </kbd>
            <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px] text-slate-600">
              ↓
            </kbd>
            <span className="ml-2">Select:</span>
            <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px] text-slate-600">
              ↵ Enter
            </kbd>
          </div>
          <span className="text-slate-400">i-VANTAGE Command System</span>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
