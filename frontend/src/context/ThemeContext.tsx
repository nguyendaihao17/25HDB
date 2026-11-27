import React, { createContext, useContext, useState, useEffect } from 'react';
import { Theme as AstryxTheme } from '@astryxdesign/core/theme';
import { neutralTheme } from '@astryxdesign/theme-neutral/built';
import '@astryxdesign/theme-neutral/theme.css';
import '@fontsource/figtree/latin-400.css';
import '@fontsource/figtree/latin-500.css';
import '@fontsource/figtree/latin-600.css';
import '@fontsource/figtree/latin-700.css';
import '@fontsource/figtree/latin-ext-400.css';
import '@fontsource/figtree/latin-ext-500.css';
import '@fontsource/figtree/latin-ext-600.css';
import '@fontsource/figtree/latin-ext-700.css';

type Theme = 'dark' | 'light';

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: 'light',
  toggleTheme: () => {},
});

// Helper per better-ui to suppress color transition smearing during theme switch
function disableTransitionsDuringThemeChange(callback: () => void) {
  const css = document.createElement('style');
  css.appendChild(
    document.createTextNode('*, *::before, *::after { transition: none !important; }')
  );
  document.head.appendChild(css);
  
  callback();
  
  // Force style flush
  window.getComputedStyle(document.body).opacity;
  
  // Re-enable after next paint frame
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      document.head.removeChild(css);
    });
  });
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem('vietbiz_theme');
    return (saved === 'light' || saved === 'dark') ? saved : 'light';
  });

  useEffect(() => {
    localStorage.setItem('vietbiz_theme', theme);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
    }
  }, [theme]);

  const toggleTheme = () => {
    disableTransitionsDuringThemeChange(() => {
      setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
    });
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      <AstryxTheme theme={neutralTheme} mode={theme}>{children}</AstryxTheme>
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
