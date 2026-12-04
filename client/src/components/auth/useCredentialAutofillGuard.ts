"use client";

import { useId, useState, type Dispatch, type SetStateAction } from 'react';

type AuthPortal = 'client' | 'vendor' | 'professional' | 'admin' | 'consultant';

/**
 * Keep saved credentials out of login inputs until a person focuses each field.
 * Browsers and password managers can ignore autocomplete="off", so the fields
 * start read-only and use portal-specific names as additional autofill signals.
 */
export function useCredentialAutofillGuard(
  portal: AuthPortal,
  clearEmail: Dispatch<SetStateAction<string>>,
  clearPassword: Dispatch<SetStateAction<string>>,
) {
  const instanceId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const fieldPrefix = `iv-${portal}-${instanceId}`;
  const [emailUnlocked, setEmailUnlocked] = useState(false);
  const [passwordUnlocked, setPasswordUnlocked] = useState(false);

  const unlockEmail = () => {
    if (!emailUnlocked) {
      clearEmail('');
      setEmailUnlocked(true);
    }
  };

  const unlockPassword = () => {
    if (!passwordUnlocked) {
      clearPassword('');
      setPasswordUnlocked(true);
    }
  };

  const managerIgnoreProps = {
    'data-lpignore': 'true',
    'data-1p-ignore': 'true',
    'data-bwignore': 'true',
  } as const;

  return {
    formAutoComplete: 'off' as const,
    emailInputProps: {
      name: `${fieldPrefix}-login-email`,
      autoComplete: 'off' as const,
      readOnly: !emailUnlocked,
      onFocus: unlockEmail,
      ...managerIgnoreProps,
    },
    passwordInputProps: {
      name: `${fieldPrefix}-login-password`,
      autoComplete: 'off' as const,
      readOnly: !passwordUnlocked,
      onFocus: unlockPassword,
      ...managerIgnoreProps,
    },
  };
}
