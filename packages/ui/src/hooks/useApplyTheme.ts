import { useEffect } from 'react';

export function useApplyTheme(theme: 'light' | 'dark') {
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
}
