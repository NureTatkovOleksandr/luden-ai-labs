// src/context/ThemeContext.tsx
import { useState, useEffect } from 'react';
import type { ReactNode } from 'react';
import { ThemeContext } from './themeState';

export const ThemeProvider = ({ children }: { children: ReactNode }) => {
    const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
        // Читаем из localStorage при инициализации
        const saved = localStorage.getItem('darkMode');
        return saved === 'true';
    });

    useEffect(() => {
        // Сохраняем в localStorage при изменении
        localStorage.setItem('darkMode', String(isDarkMode));
        // Добавляем/удаляем класс на body
        if (isDarkMode) {
            document.body.classList.add('dark');
        } else {
            document.body.classList.remove('dark');
        }
    }, [isDarkMode]);

    const toggleDarkMode = () => {
        setIsDarkMode(prev => !prev);
    };

    return (
        <ThemeContext.Provider value={{ isDarkMode, toggleDarkMode }}>
            {children}
        </ThemeContext.Provider>
    );
};
