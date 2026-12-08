import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { COUNTRIES, type Country } from '@shared/const/countries';

interface CurrencyState {
    selectedCountry: Country;
}

const getInitialCountry = (): Country => {
    try {
        const saved = localStorage.getItem('selectedCountry');
        if (saved) {
            const parsed: unknown = JSON.parse(saved);
            if (parsed && typeof parsed === 'object' && 'nameKey' in parsed) {
                const supported = COUNTRIES.find(country => country.nameKey === parsed.nameKey);
                if (supported) return supported;
            }
        }
    } catch (e) {
        console.error('Failed to load currency from storage', e);
    }
    return COUNTRIES[0]; // The checkout currently supports EUR only.
};

const initialState: CurrencyState = {
    selectedCountry: getInitialCountry(),
};

export const currencySlice = createSlice({
    name: 'currency',
    initialState,
    reducers: {
        setCurrency: (state, action: PayloadAction<Country>) => {
            const supported = COUNTRIES.find(country => country.nameKey === action.payload.nameKey) ?? COUNTRIES[0];
            state.selectedCountry = supported;
            localStorage.setItem('selectedCountry', JSON.stringify(supported));
        },
    },
});

export const { setCurrency } = currencySlice.actions;
export default currencySlice.reducer;

