export type CatalogGame = { title: string; genre?: string };

export function filterCatalog<T extends CatalogGame>(games: T[], query: string, genre: string | null): T[] {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return games.filter(game =>
        (!normalizedQuery || game.title.toLocaleLowerCase().includes(normalizedQuery)) &&
        (!genre || game.genre === genre)
    );
}
