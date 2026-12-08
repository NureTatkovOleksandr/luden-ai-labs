import type { ReactNode } from 'react';

export function LanguageProvider({ children }: { children: ReactNode }) {
  // Logic is moved to Redux, this provider might just initialize or sync if needed
  // Current implementation in slice reads from localStorage on init.
  return <>{children}</>;
}
