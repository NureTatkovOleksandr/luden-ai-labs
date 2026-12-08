export interface Game {
    id: number;
    title: string;
    image: string;
    price?: string;
    priceValue?: number;
    genre?: string;
    isFavorite?: boolean;
    discountPercent: number | null;
}
