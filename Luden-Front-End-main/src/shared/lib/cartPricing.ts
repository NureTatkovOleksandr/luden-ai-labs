export type PricedGame = { price?: string; priceValue?: number };
export type PricedCartItem = { game: PricedGame; quantity: number };

export function getUnitPrice(game: PricedGame): number {
    if (typeof game.priceValue === 'number' && Number.isFinite(game.priceValue)) return game.priceValue;
    const match = game.price?.match(/\d+(?:[.,]\d+)?/);
    return match ? Number(match[0].replace(',', '.')) : 0;
}

export function getCartTotal(items: PricedCartItem[]): number {
    const cents = items.reduce((sum, item) => sum + Math.round(getUnitPrice(item.game) * 100) * item.quantity, 0);
    return cents / 100;
}

export function canCheckout(items: PricedCartItem[]): boolean {
    return items.length > 0 && items.every(item =>
        Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity <= 100 && getUnitPrice(item.game) > 0
    );
}
