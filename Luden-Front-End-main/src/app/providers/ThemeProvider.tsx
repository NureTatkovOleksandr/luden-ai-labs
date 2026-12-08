import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { useAppSelector } from '@shared/store/hooks';

export const ThemeProvider = ({ children }: { children: ReactNode }) => {
    const isDarkMode = useAppSelector((state) => state.theme.isDarkMode);

    useEffect(() => {
        // Добавляем/удаляем класс на body
        if (isDarkMode) {
            document.body.classList.add('dark');
        } else {
            document.body.classList.remove('dark');
        }
    }, [isDarkMode]);

    return <>{children}</>;
};
