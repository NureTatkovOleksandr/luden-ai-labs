export type Country = {
    nameKey: string;
    currency: string;
    symbol: string;
    rate: number;
};

export const COUNTRIES: Country[] = [
    { nameKey: 'spain', currency: 'EUR', symbol: '€', rate: 1 },
    { nameKey: 'germany', currency: 'EUR', symbol: '€', rate: 1 },
    { nameKey: 'france', currency: 'EUR', symbol: '€', rate: 1 },
    { nameKey: 'italy', currency: 'EUR', symbol: '€', rate: 1 },
];

