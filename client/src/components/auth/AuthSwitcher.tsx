'use client';

import React, { type ReactNode, useEffect, useRef, useState } from 'react';
import { ShieldCheck, ArrowLeft, User, Building2, Award } from 'lucide-react';
import {
  motion,
  AnimatePresence,
  LayoutGroup,
  useReducedMotion,
} from 'framer-motion';
import { soundEngine } from '@/lib/soundEngine';
import './AuthSwitcher.css';

export type AuthMode = 'signin' | 'signup';
export type Audience = 'client' | 'professional' | 'consultant' | 'admin';

export interface AuthSwitcherProps {
  audience: Audience;
  mode: AuthMode;
  onModeChange: (next: AuthMode) => void;
  onAudienceChange?: (next: Audience) => void;
  signInForm: ReactNode;
  signUpForm?: ReactNode;
  brandName?: string;
}

const PORTAL_TABS: Array<{
  id: Audience;
  label: string;
  ariaLabel: string;
  consoleTitle: string;
  mobileBadge: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'client',
    label: 'Client Portal',
    ariaLabel: 'Client Portal',
    consoleTitle: 'CLIENT INTELLIGENCE HUB',
    mobileBadge: 'CLIENT HUB',
    icon: User,
  },
  {
    id: 'professional',
    label: 'Professionals',
    ariaLabel: 'Professionals Portal',
    consoleTitle: 'PROFESSIONAL PRACTICE CONSOLE',
    mobileBadge: 'PRACTICE CONSOLE',
    icon: Award,
  },
  {
    id: 'admin',
    label: 'Admin Console',
    ariaLabel: 'Admin Console',
    consoleTitle: 'ADMIN MANAGEMENT CONSOLE',
    mobileBadge: 'ADMIN CONSOLE',
    icon: ShieldCheck,
  },
  {
    id: 'consultant',
    label: 'Consultant',
    ariaLabel: 'i-VC Consultant Portal',
    consoleTitle: 'i-VC CONSULTANT CONSOLE',
    mobileBadge: 'i-VC CONSULTANT',
    icon: Building2,
  },
];

const BLADE_COPY: Record<
  Audience,
  Record<AuthMode, { heading: string; sub: string }>
> = {
  client: {
    signin: {
      heading: 'Welcome back.',
      sub: 'Your account, your workspace, all in one place.',
    },
    signup: {
      heading: 'Start the first page.',
      sub: 'One account for every board, every draft and every device you own.',
    },
  },
  professional: {
    signin: {
      heading: 'Welcome back.',
      sub: 'Direct access to corporate clients, briefs, and retainers.',
    },
    signup: {
      heading: 'Verified Practice.',
      sub: "Join India's premier CA, legal, and compliance network.",
    },
  },
  admin: {
    signin: {
      heading: 'Admin Console.',
      sub: 'Secure access for authorized enterprise administrators.',
    },
    signup: {
      heading: 'Invitation Only.',
      sub: 'Administrative roles are provisioned directly by system security.',
    },
  },
  consultant: {
    signin: {
      heading: 'Consultant Console.',
      sub: 'Manage properties, listings, leads, and client assignments.',
    },
    signup: {
      heading: 'Join i-VC.',
      sub: 'Apply for the independent i-VC consultant network.',
    },
  },
};

const PANE_TRANSITION_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const CURTAIN_SEGMENT_EASES: Array<[number, number, number, number] | 'linear'> = [
  [0.22, 1, 0.36, 1],
  'linear',
  [0.65, 0, 0.35, 1],
];
const FORWARD_CURTAIN_X = ['106%', '0%', '0%', '-106%'];
const REVERSE_CURTAIN_X = ['-106%', '0%', '0%', '106%'];
const CURTAIN_TIMES = [0, 0.38, 0.56, 1];
const MOBILE_CURTAIN_DURATION_S = 0.88;
const MOBILE_CURTAIN_FAILSAFE_MS = 1080;

interface MobileCurtainProps {
  dir: 1 | -1;
  brandName: string;
  heading: string;
  sub: string;
  onComplete: () => void;
}

const MobileSweepingCurtain = React.memo(function MobileSweepingCurtain({
  dir,
  brandName,
  heading,
  sub,
  onComplete,
}: MobileCurtainProps) {
  return (
    <motion.div
      aria-hidden="true"
      className={`auth-mobile-curtain ${dir === -1 ? 'is-reverse' : ''}`}
      initial={{ x: dir === 1 ? '106%' : '-106%' }}
      animate={{ x: dir === 1 ? FORWARD_CURTAIN_X : REVERSE_CURTAIN_X }}
      transition={{
        duration: MOBILE_CURTAIN_DURATION_S,
        times: CURTAIN_TIMES,
        ease: CURTAIN_SEGMENT_EASES,
      }}
      onAnimationComplete={onComplete}
    >
      <div className="auth-mobile-curtain__grid" />
      <div className="auth-mobile-curtain__inner">
        <span className="auth-blade__brand">{brandName}</span>
        <h3>{heading}</h3>
        <p>{sub}</p>
      </div>
    </motion.div>
  );
});

export function AuthSwitcher({
  audience,
  mode,
  onModeChange,
  onAudienceChange,
  signInForm,
  signUpForm,
  brandName = 'i-VANTAGE',
}: AuthSwitcherProps) {
  const isAdmin = audience === 'admin';
  const signupAllowed = !isAdmin && Boolean(signUpForm);
  const prefersReducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLElement>(null);

  const [direction, setDirection] = useState<number>(1);
  const [curtainState, setCurtainState] = useState<{
    seq: number;
    dir: 1 | -1;
    active: boolean;
  }>({ seq: 0, dir: 1, active: false });
  const [mobileModeDir, setMobileModeDir] = useState<1 | -1>(1);
  const prevRef = useRef<{ mode: AuthMode; audience: Audience }>({ mode, audience });

  useEffect(() => {
    const prev = prevRef.current;
    if (prev.mode === mode && prev.audience === audience) return;

    let nextDir: 1 | -1 = 1;
    if (prev.audience !== audience) {
      const prevIdx = PORTAL_TABS.findIndex((t) => t.id === prev.audience);
      const nextIdx = PORTAL_TABS.findIndex((t) => t.id === audience);
      nextDir = nextIdx >= prevIdx ? 1 : -1;
    } else {
      nextDir = mode === 'signup' ? 1 : -1;
    }

    prevRef.current = { mode, audience };
    setMobileModeDir(nextDir);

    if (prefersReducedMotion) return;

    setCurtainState((curr) => ({
      seq: curr.seq + 1,
      dir: nextDir,
      active: true,
    }));

    const failsafeTimer = setTimeout(() => {
      setCurtainState((curr) => (curr.active ? { ...curr, active: false } : curr));
    }, MOBILE_CURTAIN_FAILSAFE_MS);

    return () => clearTimeout(failsafeTimer);
  }, [mode, audience, prefersReducedMotion]);

  const activeMeta =
    PORTAL_TABS.find((t) => t.id === audience) || PORTAL_TABS[0];
  const bladeCopy = BLADE_COPY[audience][mode];
  const showMobileCurtain = !prefersReducedMotion && curtainState.active;

  useEffect(() => {
    if (!containerRef.current) return;
    // Keep desktop pane focus accessible without popping virtual mobile keyboards during sweep
    if (typeof window !== 'undefined' && window.innerWidth <= 900) return;
    const activePane = containerRef.current.querySelector<HTMLElement>(
      mode === 'signin' ? '.auth-pane--signin' : '.auth-pane--signup'
    );
    if (activePane) {
      const heading = activePane.querySelector<HTMLElement>('h1, h2, input');
      const activeEl = document.activeElement;
      if (
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.getAttribute('role') === 'tab')
      ) {
        return;
      }
      heading?.focus?.();
    }
  }, [mode]);

  const handleSelectPortal = (nextAudience: Audience) => {
    if (!onAudienceChange) return;
    const prevIdx = PORTAL_TABS.findIndex((t) => t.id === audience);
    const nextIdx = PORTAL_TABS.findIndex((t) => t.id === nextAudience);
    if (nextAudience !== audience) {
      const portalDir = nextIdx >= prevIdx ? 1 : -1;
      setDirection(portalDir);
      setMobileModeDir(portalDir as 1 | -1);
      soundEngine.playToggle();
    }
    onAudienceChange(nextAudience);
  };

  const handleTabKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number
  ) => {
    if (!onAudienceChange) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const delta = e.key === 'ArrowRight' ? 1 : -1;
      const nextIdx = (idx + delta + PORTAL_TABS.length) % PORTAL_TABS.length;
      const nextTab = PORTAL_TABS[nextIdx];
      handleSelectPortal(nextTab.id);
      const sibling = e.currentTarget.parentElement?.querySelector<HTMLButtonElement>(
        `[data-portal="${nextTab.id}"]`
      );
      sibling?.focus();
    }
  };

  const secondaryModeLabel =
    audience === 'admin'
      ? 'Invitation Policy'
      : audience === 'professional'
      ? 'Join Network'
      : audience === 'consultant'
      ? 'Apply to i-VC'
      : 'Create Account';

  const mobileMotionOffset = prefersReducedMotion ? 0 : mobileModeDir * 32;

  return (
    <div className="auth-wrapper">
      {onAudienceChange && (
        <div
          className="auth-portal-selector"
          role="tablist"
          aria-label="Select Portal"
        >
          <LayoutGroup id="portal-dock">
            <div className="auth-portal-tabs">
              {PORTAL_TABS.map((tab, idx) => {
                const Icon = tab.icon;
                const isActive = audience === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    tabIndex={isActive ? 0 : -1}
                    aria-selected={isActive}
                    aria-label={tab.ariaLabel}
                    title={tab.label}
                    data-portal={tab.id}
                    className={`auth-portal-tab ${isActive ? 'is-active' : ''}`}
                    onClick={() => handleSelectPortal(tab.id)}
                    onKeyDown={(e) => handleTabKeyDown(e, idx)}
                    onMouseEnter={() => soundEngine.playHover()}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="authPortalActivePill"
                        className="auth-portal-tab-pill"
                        transition={{
                          type: 'spring',
                          stiffness: 320,
                          damping: 30,
                          mass: 0.88,
                        }}
                      />
                    )}
                    <span className="auth-portal-tab__content">
                      <Icon className="auth-portal-tab__icon" />
                      <span className="auth-portal-tab__label">{tab.label}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </LayoutGroup>
        </div>
      )}

      <section
        ref={containerRef}
        className={`auth-card ${mode === 'signup' ? 'is-signup' : ''}`}
        aria-label={`${activeMeta.label} authentication`}
        data-audience={audience}
      >
        <div className="auth-card__header">
          <div className="auth-card__dots">
            <span className="auth-card__dot auth-card__dot--close" />
            <span className="auth-card__dot auth-card__dot--minimize" />
            <span className="auth-card__dot auth-card__dot--maximize" />
          </div>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={audience}
              initial={{ opacity: 0, y: -3 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 3 }}
              transition={{ duration: 0.16, ease: PANE_TRANSITION_EASE }}
              className="auth-card__title"
            >
              {brandName} &bull; {activeMeta.consoleTitle}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Mobile / Compact Tablet View — Matches Desktop Sweeping Diagonal Blade Motion */}
        <div className="auth-mobile-container">
          <div className="auth-mobile-blade">
            <div className="auth-mobile-blade__glow" />
            <div className="auth-mobile-blade__top">
              <span className="auth-mobile-blade__brand">{brandName}</span>
              <span className="auth-mobile-blade__badge">{activeMeta.mobileBadge}</span>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`m-blade-${audience}-${mode}`}
                initial={{ opacity: 0, x: mobileMotionOffset * 0.55 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{
                  opacity: 0,
                  x: mobileMotionOffset * -0.55,
                  transition: { duration: 0.22, ease: PANE_TRANSITION_EASE },
                }}
                transition={{ duration: 0.34, ease: PANE_TRANSITION_EASE }}
                className="auth-mobile-blade__content"
              >
                <h2 className="auth-mobile-blade__heading">{bladeCopy.heading}</h2>
                <p className="auth-mobile-blade__sub">{bladeCopy.sub}</p>
              </motion.div>
            </AnimatePresence>
          </div>

          <LayoutGroup id="mobile-mode-dock">
            <div className="auth-mobile-tabs" role="tablist" aria-label="Authentication Mode">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                onClick={() => {
                  if (mode !== 'signin') {
                    soundEngine.triggerHaptic('toggle');
                    onModeChange('signin');
                  }
                }}
                className={`auth-mobile-tab ${mode === 'signin' ? 'is-active' : ''}`}
              >
                <span className="relative z-10">Sign In</span>
                {mode === 'signin' && (
                  <motion.div
                    layoutId="authMobileActivePill"
                    className="auth-mobile-tab-pill"
                    transition={{ type: 'spring', stiffness: 280, damping: 28, mass: 0.9 }}
                  />
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                onClick={() => {
                  if (mode !== 'signup') {
                    soundEngine.triggerHaptic('toggle');
                    onModeChange('signup');
                  }
                }}
                className={`auth-mobile-tab ${mode === 'signup' ? 'is-active' : ''}`}
              >
                <span className="relative z-10">{secondaryModeLabel}</span>
                {mode === 'signup' && (
                  <motion.div
                    layoutId="authMobileActivePill"
                    className="auth-mobile-tab-pill"
                    transition={{ type: 'spring', stiffness: 280, damping: 28, mass: 0.9 }}
                  />
                )}
              </button>
            </div>
          </LayoutGroup>

          <div className="auth-mobile-stage">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`m-pane-${audience}-${mode}`}
                initial={{ opacity: 0, x: mobileMotionOffset, scale: 0.985 }}
                animate={{
                  opacity: 1,
                  x: 0,
                  scale: 1,
                  transition: {
                    duration: curtainState.seq > 0 ? 0.44 : 0.3,
                    delay: showMobileCurtain ? 0.08 : 0,
                    ease: PANE_TRANSITION_EASE,
                  },
                }}
                exit={{
                  opacity: 0,
                  x: -mobileMotionOffset,
                  scale: 0.985,
                  transition: {
                    duration: 0.24,
                    ease: PANE_TRANSITION_EASE,
                  },
                }}
                className={`auth-mobile-pane ${
                  mode === 'signup' ? 'auth-mobile-pane--signup' : ''
                }`}
              >
                {mode === 'signin' ? (
                  signInForm
                ) : signupAllowed ? (
                  signUpForm
                ) : (
                  <AdminInvitationNotice onReturnToSignIn={() => onModeChange('signin')} />
                )}
              </motion.div>
            </AnimatePresence>

            {/* Signature Travelling Diagonal Branded Blade Curtain (Mobile Stage) */}
            <AnimatePresence>
              {showMobileCurtain && (
                <MobileSweepingCurtain
                  key={`m-curtain-${curtainState.seq}`}
                  dir={curtainState.dir}
                  brandName={brandName}
                  heading={bladeCopy.heading}
                  sub={bladeCopy.sub}
                  onComplete={() => {
                    const completedSeq = curtainState.seq;
                    setCurtainState((curr) =>
                      curr.seq === completedSeq ? { ...curr, active: false } : curr
                    );
                  }}
                />
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Desktop / Wide Two-Column Fixed-Size Stage & Travelling Blade */}
        <div className="auth-stage auth-stage--desktop">
          <div
            className={`auth-pane auth-pane--signin ${mode === 'signin' ? 'is-active' : ''}`}
            aria-hidden={mode !== 'signin'}
            {...(mode !== 'signin' ? { inert: true } : {})}
          >
            <div className="auth-pane-inner">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={`d-in-${audience}`}
                  initial={{ opacity: 0, x: direction * 20, scale: 0.988 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: direction * -20, scale: 0.988 }}
                  transition={{ duration: 0.2, ease: PANE_TRANSITION_EASE }}
                >
                  {signInForm}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          <div
            className={`auth-pane auth-pane--signup ${mode === 'signup' ? 'is-active' : ''}`}
            aria-hidden={mode !== 'signup'}
            {...(mode !== 'signup' ? { inert: true } : {})}
          >
            <div className="auth-pane-inner">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={`d-up-${audience}`}
                  initial={{ opacity: 0, x: direction * 20, scale: 0.988 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: direction * -20, scale: 0.988 }}
                  transition={{ duration: 0.2, ease: PANE_TRANSITION_EASE }}
                >
                  {signupAllowed ? (
                    signUpForm
                  ) : (
                    <AdminInvitationNotice onReturnToSignIn={() => onModeChange('signin')} />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          <aside className="auth-blade" aria-hidden="true">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`blade-${audience}-${mode}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2, ease: PANE_TRANSITION_EASE }}
                className="auth-blade__inner"
              >
                <span className="auth-blade__brand">{brandName}</span>
                <h2>{bladeCopy.heading}</h2>
                <p>{bladeCopy.sub}</p>
              </motion.div>
            </AnimatePresence>
          </aside>
        </div>
      </section>
    </div>
  );
}

interface AdminInvitationNoticeProps {
  onReturnToSignIn: () => void;
}

export function AdminInvitationNotice({ onReturnToSignIn }: AdminInvitationNoticeProps) {
  return (
    <div className="auth-invitation">
      <div className="auth-invitation__icon">
        <ShieldCheck className="size-6" />
      </div>
      <h1>Admin access is invitation-only</h1>
      <p>
        Administrative roles are provisioned directly by system security. Public registration is not permitted.
      </p>
      <button
        type="button"
        onClick={() => {
          soundEngine.playBack();
          onReturnToSignIn();
        }}
        onMouseEnter={() => soundEngine.playHover()}
        className="auth-invitation__btn"
      >
        <ArrowLeft className="size-4" />
        <span>Return to Admin Sign In</span>
      </button>
    </div>
  );
}
