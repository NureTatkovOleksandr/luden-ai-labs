import { useAppSelector, useAppDispatch } from '@shared/store/hooks';
import { toggleTheme } from '@features/Theme/model/themeSlice';

export function useTheme() {
    const dispatch = useAppDispatch();
    const isDarkMode = useAppSelector(state => state.theme.isDarkMode);
    return { isDarkMode, toggleDarkMode: () => dispatch(toggleTheme()) };
}
