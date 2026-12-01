'use client';

import React, { type ReactNode, useEffect, useRef, useState } from 'react';
import { ShieldCheck, ArrowLeft, User, Building2, Award } from 'lucide-react';
import { motion, AnimatePresence, LayoutGroup } from 'framer-motion';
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
  const containerRef = useRef<HTMLElement>(null);
  const [direction, setDirection] = useState<number>(1);

  const activeMeta =
    PORTAL_TABS.find((t) => t.id === audience) || PORTAL_TABS[0];
  const bladeCopy = BLADE_COPY[audience][mode];

  useEffect(() => {
    if (!containerRef.current) return;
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
      setDirection(nextIdx >= prevIdx ? 1 : -1);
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
                    onTouchStart={() => soundEngine.triggerHaptic('toggle')}
                    onMouseEnter={() => soundEngine.playHover()}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="authPortalActivePill"
                        className="auth-portal-tab-pill"
                        transition={{
                          type: 'spring',
                          stiffness: 520,
                          damping: 36,
                          mass: 0.72,
                        }}
                      />
                    )}
                    <span className="auth-portal-tab__content">
                      <Icon className="auth-portal-tab__icon" />
                      <span>{tab.label}</span>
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

        {/* Mobile / Compact Tablet View */}
        <div className="auth-mobile-container">
          <div className="auth-mobile-blade">
            <div className="auth-mobile-blade__glow" />
            <div className="auth-mobile-blade__top">
              <span className="auth-mobile-blade__brand">{brandName}</span>
              <span className="auth-mobile-blade__badge">{activeMeta.mobileBadge}</span>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${audience}-${mode}`}
                initial={{ opacity: 0, x: direction * 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction * -14 }}
                transition={{ duration: 0.2, ease: PANE_TRANSITION_EASE }}
                className="auth-mobile-blade__content"
              >
                <h2 className="auth-mobile-blade__heading">{bladeCopy.heading}</h2>
                <p className="auth-mobile-blade__sub">{bladeCopy.sub}</p>
              </motion.div>
            </AnimatePresence>
          </div>

          {signupAllowed && (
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
                    transition={{ type: 'spring', stiffness: 500, damping: 38 }}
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
                <span className="relative z-10">
                  {audience === 'professional'
                    ? 'Join Network'
                    : audience === 'consultant'
                    ? 'Apply to i-VC'
                    : 'Create Account'}
                </span>
                {mode === 'signup' && (
                  <motion.div
                    layoutId="authMobileActivePill"
                    className="auth-mobile-tab-pill"
                    transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                  />
                )}
              </button>
            </div>
          )}

          <div className="auth-mobile-slider-viewport">
            <motion.div
              className="auth-mobile-slider-track"
              initial={false}
              animate={{ x: mode === 'signin' ? '0%' : '-50%' }}
              transition={{
                type: 'spring',
                stiffness: 340,
                damping: 32,
                mass: 0.8,
              }}
            >
              <div
                className="auth-mobile-slide"
                aria-hidden={mode !== 'signin'}
                {...(mode !== 'signin' ? { inert: true } : {})}
              >
                <div className="auth-mobile-pane">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={`m-in-${audience}`}
                      initial={{ opacity: 0, x: direction * 18 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: direction * -18 }}
                      transition={{ duration: 0.18, ease: PANE_TRANSITION_EASE }}
                    >
                      {signInForm}
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>

              <div
                className="auth-mobile-slide"
                aria-hidden={mode !== 'signup'}
                {...(mode !== 'signup' ? { inert: true } : {})}
              >
                <div className="auth-mobile-pane">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={`m-up-${audience}`}
                      initial={{ opacity: 0, x: direction * 18 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: direction * -18 }}
                      transition={{ duration: 0.18, ease: PANE_TRANSITION_EASE }}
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
            </motion.div>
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
