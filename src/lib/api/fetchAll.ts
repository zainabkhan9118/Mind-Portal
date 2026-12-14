type Page<T> = { results?: T[]; count?: number; pages_count?: number; next?: string | null } | T[];

/**
 * Fetch every page of a paginated list and return all items.
 *
 * Use this whenever the UI filters, searches, hides or re-paginates items on the client:
 * doing that on a single capped page (size: 20 / 100 / 500) silently drops whatever sits
 * on later pages — e.g. Content Management → Visuals showed empty pages because the newest
 * items were all filtered out. Stops at `maxPages` as a safety net.
 */
export async function fetchAllPages<T>(
    fetchPage: (page: number, size: number) => Promise<Page<T>>,
    { pageSize = 100, maxPages = 50 }: { pageSize?: number; maxPages?: number } = {},
): Promise<T[]> {
    const all: T[] = [];
    for (let page = 1; page <= maxPages; page++) {
        const res = await fetchPage(page, pageSize);
        if (Array.isArray(res)) { all.push(...res); break; } // unpaginated endpoint
        const items = res.results ?? [];
        all.push(...items);
        const pages = res.pages_count ?? (res.count != null ? Math.ceil(res.count / pageSize) : page);
        const hasMore = res.next != null ? !!res.next : page < pages;
        if (!hasMore || items.length === 0) break;
    }
    return all;
}

/** Every goal (explore/goals/), across all pages. */
export function fetchAllGoals<T = { id: number; name: string }>(): Promise<T[]> {
    // Imported lazily to keep this helper free of a hard dependency cycle with the API client
    return import("./axiosInstance").then(({ default: apiClient }) =>
        fetchAllPages<T>((page, size) =>
            apiClient.get<{ results?: T[]; count?: number; pages_count?: number; next?: string | null } | T[]>("explore/goals/", { params: { page, size } })
                .then(res => res.data)));
}
