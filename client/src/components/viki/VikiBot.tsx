
"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  RotateCcw,
  Send,
  X,
  Sparkles,
} from "lucide-react";

import { useVikiChat } from "@/hooks/useVikiChat";
import VikiIcon from "./VikiIcon";
import VikiMessage from "./VikiMessage";
import "./viki-motion.css";

const QUICK_ACTIONS = [
  {
    label: "Virtual Office",
    question:
      "What virtual office services does i-VANTAGE provide?",
  },
  {
    label: "Coworking Seats",
    question:
      "I need a coworking seat. What coworking seating options does i-VANTAGE provide, and what are the available plans and pricing?",
  },
  {
    label: "Private Cabin",
    question:
      "I need a private cabin for my team. What private cabin options does i-VANTAGE provide, how many people can they accommodate, and what are the prices?",
  },
  {
    label: "Meeting Room",
    question:
      "I need a meeting room. What meeting rooms are available at i-VANTAGE, how many people can they accommodate, and what are the pricing and booking options?",
  },
  {
    label: "Dedicated Desk",
    question:
      "What dedicated desk options does i-VANTAGE provide for individuals or teams, and what are the plans and pricing?",
  },
  {
    label: "GST Registration",
    question:
      "How can I register for GST through i-VANTAGE? Please explain the process, documents required, and services provided.",
  },
  {
    label: "Company Registration",
    question:
      "How can I register a company through i-VANTAGE? Please explain the process and requirements.",
  },
  {
    label: "Business Registration",
    question:
      "What business registration services does i-VANTAGE provide?",
  },
  {
    label: "Pricing & Plans",
    question:
      "What are the prices and plans for i-VANTAGE's coworking, virtual office, meeting room, private cabin, and business registration services?",
  },
];

type ChatStatus =
  | "closed"
  | "opening"
  | "open"
  | "closing";

export default function VikiBot() {
  const [input, setInput] = useState("");
  const [chatStatus, setChatStatus] = useState<ChatStatus>("closed");
  const [launcherTapped, setLauncherTapped] = useState(false);
  const launcherRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const dialogWasOpen = useRef(false);

  const {
    messages,
    isLoading,
    sendMessage,
    clearConversation,
  } = useVikiChat();

  /*
   * Coordinated Open & Close Machine
   */
  const openChat = () => {
    if (chatStatus === "open" || chatStatus === "opening") return;
    setLauncherTapped(true);
    setChatStatus("opening");
  };

  const closeChat = useCallback(() => {
    setChatStatus((prev) => (prev === "closed" || prev === "closing" ? prev : "closing"));
  }, []);

  /*
   * Chat Transition Lifecycle Timer
   */
  useEffect(() => {
    if (chatStatus === "opening") {
      const timer = setTimeout(() => {
        setChatStatus("open");
        setLauncherTapped(false);
        textareaRef.current?.focus();
      }, 440);
      return () => clearTimeout(timer);
    }

    if (chatStatus === "closing") {
      const timer = setTimeout(() => {
        setChatStatus("closed");
        setLauncherTapped(false);
      }, 280);
      return () => clearTimeout(timer);
    }
  }, [chatStatus]);

  useEffect(() => {
    if (chatStatus !== "closed") {
      dialogWasOpen.current = true;
      return;
    }

    if (dialogWasOpen.current) {
      dialogWasOpen.current = false;
      launcherRef.current?.focus({ preventScroll: true });
    }
  }, [chatStatus]);

  /*
   * Body Scroll Lock & Escape Key Handler
   */
  useEffect(() => {
    const isChatActive = chatStatus === "opening" || chatStatus === "open";
    if (isChatActive) {
      document.body.classList.add("viki-active");
    } else {
      document.body.classList.remove("viki-active");
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === "Escape" &&
        (chatStatus === "open" || chatStatus === "opening")
      ) {
        closeChat();
        return;
      }

      if (e.key !== "Tab" || chatStatus !== "open") return;
      const panel = panelRef.current;
      if (!panel) return;

      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((element) => element.getClientRects().length > 0);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (!first || !last) return;
      if (e.shiftKey && (active === first || !panel.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !panel.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.classList.remove("viki-active");
    };
  }, [chatStatus, closeChat]);

  /*
   * Auto-scroll to bottom on new messages or loading state
   */
  useEffect(() => {
    if (chatStatus === "open" || chatStatus === "opening") {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isLoading, chatStatus]);


  const handleSubmit = async (
    event?: FormEvent<HTMLFormElement>
  ) => {
    event?.preventDefault();

    const message = input.trim();

    if (!message || isLoading) {
      return;
    }

    setInput("");

    await sendMessage(message);
  };

  /*
   * Used by the normal chat quick actions.
   */
  const handleQuickAction = async (
    question: string
  ) => {
    if (isLoading) {
      return;
    }

    await sendMessage(question);
  };


  return (
    <>


      {/* ================================================== */}
      {/* BACKDROP BLUR OVERLAY                              */}
      {/* ================================================== */}

      {chatStatus !== "closed" && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            if (chatStatus === "open") {
              closeChat();
            }
          }}
          aria-hidden="true"
          className={`
            fixed
            inset-0
            z-[70]
            bg-[rgba(5,15,35,0.26)]
            backdrop-blur-[3px]
            ${chatStatus === "closing" ? "viki-backdrop-exit" : "viki-backdrop-enter"}
          `}
        />
      )}

      {/* ================================================== */}
      {/* FLOATING VIKI BUTTON                              */}
      {/* ================================================== */}

      {chatStatus === "closed" && (
        <button
          ref={launcherRef}
          id="viki-launcher-button"
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            openChat();
          }}
          aria-label="Open VIKI assistant"
          aria-haspopup="dialog"
          aria-controls="viki-chat-panel"
          className={`
            group
            fixed
            bottom-4
            right-4
            z-[45]
            flex
            h-12
            w-12
            items-center
            justify-center
            rounded-full
            bg-gradient-to-br
            from-[#0A1F66]
            to-[#0759D9]
            text-white
            shadow-[0_6px_24px_rgba(7,89,217,0.35)]
            transition-all
            duration-300
            hover:shadow-[0_8px_32px_rgba(7,89,217,0.45)]
            hover:scale-105
            active:scale-95

            sm:bottom-5
            sm:right-5
            sm:h-[52px]
            sm:w-[52px]
            ${launcherTapped ? "viki-launcher-tap" : ""}
          `}
        >
          <VikiIcon size={22} className="relative z-10 text-white sm:h-[24px] sm:w-[24px]" />
        </button>
      )}

      {/* ================================================== */}
      {/* CHAT WINDOW                                       */}
      {/* ================================================== */}

      {chatStatus !== "closed" && (
        <div
          ref={panelRef}
          id="viki-chat-panel"
          role="dialog"
          aria-label="VIKI AI Assistant"
          aria-modal="true"
          onClick={(e) => e.stopPropagation()}
          className={`
            fixed
            z-[75]
            flex
            flex-col
            overflow-hidden
            border
            border-[#DCE6F7]
            bg-[#F7FAFF]
            shadow-[0_20px_70px_rgba(7,31,102,0.22)]

            /* ========================= */
            /* MOBILE — inset panel (never grows above viewport) */
            /* ========================= */

            top-[max(12px,env(safe-area-inset-top))]
            bottom-[max(12px,env(safe-area-inset-bottom))]
            left-[max(12px,env(safe-area-inset-left))]
            right-[max(12px,env(safe-area-inset-right))]
            h-auto
            min-h-0
            max-h-none
            w-auto
            rounded-2xl

            /* ========================= */
            /* TABLET / DESKTOP          */
            /* ========================= */

            sm:top-auto
            sm:bottom-4
            sm:left-auto
            sm:right-4
            sm:h-[min(680px,calc(100dvh-32px))]
            sm:w-[min(400px,calc(100vw-32px))]
            sm:max-h-[min(680px,calc(100dvh-32px))]
            sm:rounded-3xl

            /* ========================= */
            /* LARGE DESKTOP             */
            /* ========================= */

            lg:bottom-5
            lg:right-5
            lg:h-[min(720px,calc(100dvh-32px))]
            lg:w-[420px]

            ${chatStatus === "opening" ? "viki-panel-opening" : ""}
            ${chatStatus === "open" ? "viki-panel-open" : ""}
            ${chatStatus === "closing" ? "viki-panel-closing" : ""}
          `}
        >
          {/* ================================================== */}
          {/* HEADER                                             */}
          {/* ================================================== */}

          <div
            className="
              relative
              shrink-0
              overflow-hidden
              bg-[#071F66]
              px-3.5
              py-3
              text-white

              sm:px-5
              sm:py-4
            "
          >
            {/* Decorative circle */}
            <div className="absolute -right-10 -top-10 h-28 w-28 rounded-full bg-[#2D7CFF]/20" />

            <div className={`relative flex items-center justify-between ${chatStatus === "closing" ? "viki-header-animated" : ""}`}>
              {/* VIKI identity */}
              <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                <div
                  className={`
                    flex
                    h-9
                    w-9
                    shrink-0
                    items-center
                    justify-center
                    rounded-xl
                    bg-white
                    shadow-sm

                    sm:h-11
                    sm:w-11
                    sm:rounded-2xl
                    ${chatStatus === "opening" ? "viki-header-avatar-enter" : ""}
                  `}
                >
                  <VikiIcon
                    size={21}
                    className="text-[#0759D9] sm:h-[25px] sm:w-[25px]"
                  />
                </div>

                <div className={`min-w-0 ${chatStatus === "opening" ? "viki-header-name-enter" : ""}`}>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold sm:text-base">
                      VIKI
                    </h2>

                    <span
                      className={`
                        flex
                        items-center
                        gap-1
                        rounded-full
                        bg-white/10
                        px-1.5
                        py-0.5
                        text-[9px]
                        sm:px-2
                        sm:text-[10px]
                        ${chatStatus === "opening" ? "viki-header-status-enter" : ""}
                      `}
                    >
                      <span className="viki-status-dot h-1.5 w-1.5 rounded-full bg-green-400" />
                      Online
                    </span>
                  </div>

                  <p className="truncate text-[10px] text-blue-100 sm:text-xs">
                    i-VANTAGE Business Assistant
                  </p>
                </div>
              </div>

              {/* Header actions */}
              <div
                className={`
                  flex
                  shrink-0
                  items-center
                  gap-0.5
                  sm:gap-1
                  ${chatStatus === "opening" ? "viki-header-actions-enter" : ""}
                `}
              >
                <button
                  type="button"
                  onClick={clearConversation}
                  className="
                    rounded-lg
                    p-1.5
                    text-blue-100
                    transition
                    hover:bg-white/10
                    hover:text-white

                    sm:p-2
                  "
                  aria-label="Clear conversation"
                  title="New conversation"
                >
                  <RotateCcw size={16} className="sm:h-[17px] sm:w-[17px]" />
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeChat();
                  }}
                  className="
                    rounded-lg
                    p-1.5
                    text-blue-100
                    transition
                    hover:bg-white/10
                    hover:text-white

                    sm:p-2
                  "
                  aria-label="Close VIKI"
                >
                  <X size={18} className="sm:h-[19px] sm:w-[19px]" />
                </button>
              </div>
            </div>
          </div>

          {/* ================================================== */}
          {/* MESSAGES                                           */}
          {/* ================================================== */}

          <div
            className="
              min-h-0
              flex-1
              overflow-y-auto
              overflow-x-hidden
              overscroll-contain
              [-webkit-overflow-scrolling:touch]
              px-3
              py-3

              sm:px-4
              sm:py-5
            "
          >
            {messages.length === 0 ? (
              <div className="flex min-h-0 flex-col justify-start sm:min-h-full sm:justify-center">
                {/* Welcome */}
                <div className={`mb-4 text-center sm:mb-6 ${chatStatus === "closing" ? "viki-welcome-content" : ""}`}>
                  <div
                    className={`
                      mx-auto
                      mb-3
                      flex
                      h-12
                      w-12
                      items-center
                      justify-center
                      rounded-xl
                      bg-white
                      shadow-md

                      sm:mb-4
                      sm:h-16
                      sm:w-16
                      sm:rounded-2xl
                      ${chatStatus === "opening" ? "viki-welcome-avatar-enter" : ""}
                    `}
                  >
                    <VikiIcon
                      size={28}
                      className="text-[#0759D9] sm:h-8 sm:w-8"
                    />
                  </div>

                  <div className={chatStatus === "opening" ? "viki-welcome-greeting-enter" : ""}>
                    <h3 className="text-lg font-bold text-[#071F66] sm:text-xl">
                      Hello! I&apos;m VIKI 👋
                    </h3>

                    <p className="mx-auto mt-1.5 max-w-[280px] text-xs leading-5 text-slate-500 sm:mt-2 sm:max-w-[300px] sm:text-sm sm:leading-6">
                      Your i-VANTAGE Business Assistant.
                      How can I help you today?
                    </p>
                  </div>
                </div>

                {/* Quick Actions */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                      Popular Inquiries
                    </span>
                    <span className="text-[10px] font-semibold text-[#1E5BFF]">
                      1-Tap Answers
                    </span>
                  </div>

                  <div className="space-y-2">
                    {QUICK_ACTIONS.map((action, index) => (
                      <button
                        key={action.label}
                        type="button"
                        onClick={() =>
                          handleQuickAction(action.question)
                        }
                        disabled={isLoading}
                        style={{ "--card-index": index } as React.CSSProperties}
                        className={`
                          group
                          flex
                          min-h-[44px]
                          w-full
                          items-center
                          justify-between
                          rounded-2xl
                          border
                          border-blue-100/90
                          bg-white
                          px-3.5
                          py-2.5
                          text-left
                          text-xs
                          font-semibold
                          text-[#071F66]
                          shadow-[0_2px_8px_rgba(10,31,102,0.03)]
                          transition-all
                          duration-200
                          hover:border-[#1E5BFF]/60
                          hover:bg-gradient-to-r
                          hover:from-blue-50/90
                          hover:via-indigo-50/50
                          hover:to-white
                          hover:shadow-[0_4px_16px_rgba(30,91,255,0.12)]
                          hover:-translate-y-0.5
                          active:translate-y-0
                          active:scale-[0.99]
                          disabled:cursor-not-allowed
                          disabled:opacity-60
                          cursor-pointer
                          ${chatStatus === "opening" ? "viki-card-stagger" : ""}
                        `}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <div className="w-6 h-6 rounded-lg bg-blue-50 border border-blue-100/80 flex items-center justify-center text-[#1E5BFF] shrink-0 group-hover:bg-[#1E5BFF] group-hover:text-white group-hover:border-[#1E5BFF] transition-all duration-200">
                            <span className="text-[10px] font-bold">
                              0{index + 1}
                            </span>
                          </div>
                          <span className="truncate pr-2 font-medium text-slate-700 group-hover:text-[#071F66]">
                            {action.label}
                          </span>
                        </div>

                        <div className="w-6 h-6 rounded-lg bg-slate-50 group-hover:bg-[#1E5BFF] flex items-center justify-center text-slate-400 group-hover:text-white shrink-0 transition-all duration-200">
                          <ChevronDown
                            size={14}
                            className="-rotate-90 group-hover:translate-x-0.5 transition-transform"
                          />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3 sm:space-y-4">
                {messages.map((message, index) => (
                  <VikiMessage
                    key={message.id}
                    message={message}
                    isLatest={index === messages.length - 1}
                    isLoading={isLoading}
                    onSelectSuggestion={handleQuickAction}
                  />
                ))}

                {/* Ultra-Premium AI is Thinking State */}
                {isLoading && (
                  <div className="flex justify-start w-full animate-in fade-in slide-in-from-bottom-2 duration-300">
                    <div className="relative group max-w-[92%] sm:max-w-[85%] rounded-2xl rounded-bl-md border border-blue-200/90 bg-gradient-to-br from-white via-blue-50/50 to-indigo-50/40 p-3 sm:p-3.5 shadow-[0_4px_20px_rgba(7,89,217,0.08)] backdrop-blur-md overflow-hidden">
                      {/* Subtle Ambient Shimmer Overlay */}
                      <div className="viki-thinking-glow absolute inset-0 pointer-events-none" />

                      <div className="relative flex items-center gap-3">
                        {/* Animated VIKI AI Avatar Icon */}
                        <div className="relative flex-shrink-0">
                          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-[#0A1F66] via-[#12319A] to-[#1E5BFF] flex items-center justify-center text-white shadow-xs ring-2 ring-blue-100">
                            <Sparkles className="w-4 h-4 text-amber-300 animate-spin" style={{ animationDuration: "5s" }} />
                          </div>
                          <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                        </div>

                        {/* AI Thinking Copy & Kinetic Audio-Style Pulse Wave */}
                        <div className="flex-1 min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-black tracking-tight text-[#0A1F66] flex items-center gap-1.5">
                              VIKI is Thinking
                              <span className="inline-flex gap-1 items-center">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#1E5BFF] animate-bounce" style={{ animationDelay: "0ms" }} />
                                <span className="w-1.5 h-1.5 rounded-full bg-[#1E5BFF] animate-bounce" style={{ animationDelay: "150ms" }} />
                                <span className="w-1.5 h-1.5 rounded-full bg-[#1E5BFF] animate-bounce" style={{ animationDelay: "300ms" }} />
                              </span>
                            </span>

                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-blue-100/80 text-[9px] font-extrabold uppercase tracking-wider text-[#1E5BFF]">
                              AI Active
                            </span>
                          </div>

                          <p className="text-[11px] text-slate-500 font-medium leading-tight truncate">
                            Analyzing workspace query &amp; synthesizing answer...
                          </p>
                        </div>
                      </div>

                      {/* Kinetic Energy Shimmer Bar */}
                      <div className="mt-2.5 h-1 w-full bg-blue-100/70 rounded-full overflow-hidden">
                        <div className="viki-thinking-bar h-full bg-gradient-to-r from-[#1E5BFF] via-[#00D2FF] to-[#1E5BFF] rounded-full" />
                      </div>
                    </div>
                  </div>
                )}
                {/* Auto-scroll target */}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {/* ================================================== */}
          {/* INPUT                                              */}
          {/* ================================================== */}

          <div
            className={`
              shrink-0
              border-t
              border-[#DCE6F7]
              bg-white
              p-2.5

              sm:p-3
              ${chatStatus === "opening" ? "viki-input-enter" : ""}
              ${chatStatus === "closing" ? "viki-input-animated" : ""}
            `}
          >
            <form
              onSubmit={handleSubmit}
              className="
                flex
                items-end
                gap-1.5
                rounded-2xl
                border
                border-[#DCE6F7]
                bg-[#F7FAFF]
                p-1.5
                focus-within:border-[#0759D9]

                sm:gap-2
              "
            >
              <textarea
                ref={textareaRef}
                value={input}
                onChange={(event) =>
                  setInput(event.target.value)
                }
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    !event.shiftKey
                  ) {
                    event.preventDefault();

                    if (
                      input.trim() &&
                      !isLoading
                    ) {
                      handleSubmit();
                    }
                  }
                }}
                placeholder="Ask VIKI anything..."
                rows={1}
                disabled={isLoading}
                className="
                  min-h-[40px]
                  max-h-20
                  flex-1
                  resize-none
                  bg-transparent
                  px-2.5
                  py-2
                  text-sm
                  text-[#071F66]
                  outline-none
                  placeholder:text-slate-400
                  disabled:opacity-60

                  sm:min-h-[42px]
                  sm:max-h-24
                  sm:px-3
                  sm:py-2.5
                "
              />

              <button
                type="submit"
                disabled={
                  !input.trim() ||
                  isLoading
                }
                className={`
                  flex
                  h-9
                  w-9
                  shrink-0
                  items-center
                  justify-center
                  rounded-xl
                  bg-[#0759D9]
                  text-white
                  transition
                  hover:bg-[#064FBE]
                  disabled:cursor-not-allowed
                  disabled:opacity-40

                  sm:h-10
                  sm:w-10
                  ${chatStatus === "opening" ? "viki-send-btn-enter" : ""}
                `}
                aria-label="Send message"
              >
                <Send size={16} className="sm:h-[17px] sm:w-[17px]" />
              </button>
            </form>

            <p className="mt-1.5 text-center text-[9px] text-slate-400 sm:mt-2 sm:text-[10px]">
              Powered by i-VANTAGE AI
            </p>
          </div>
        </div>
      )}
    </>
  );
}

