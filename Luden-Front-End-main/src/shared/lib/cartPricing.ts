export type PricedGame = { price?: string; priceValue?: number };
export type PricedCartItem = { game: PricedGame; quantity: number };

// Convert the decimal spelling of a price to integer cents, rounding each unit
// half away from zero. This also handles products saved before prices were canonicalized.
export function priceInCents(price: number): number {
    if (!Number.isFinite(price) || price <= 0) return 0;
    const [whole, fraction = ''] = price.toString().split('.');
    if (!/^\d+$/.test(whole) || !/^\d*$/.test(fraction)) return 0;
    const cents = Number(whole) * 100 + Number((fraction + '00').slice(0, 2)) + (Number(fraction[2] ?? 0) >= 5 ? 1 : 0);
    return Number.isSafeInteger(cents) ? cents : 0;
}

export function getUnitPrice(game: PricedGame): number {
    if (typeof game.priceValue === 'number' && Number.isFinite(game.priceValue)) return game.priceValue;
    const match = game.price?.match(/\d+(?:[.,]\d+)?/);
    return match ? Number(match[0].replace(',', '.')) : 0;
}

export function getCartTotal(items: PricedCartItem[]): number {
    const cents = items.reduce((sum, item) => sum + priceInCents(getUnitPrice(item.game)) * item.quantity, 0);
    return cents / 100;
}

export function canCheckout(items: PricedCartItem[]): boolean {
    return items.length > 0 && items.every(item =>
        Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity <= 100 && priceInCents(getUnitPrice(item.game)) > 0
    );
}
