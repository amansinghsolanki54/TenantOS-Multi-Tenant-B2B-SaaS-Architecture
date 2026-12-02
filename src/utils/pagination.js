/**
 * Escapes special RegExp characters to prevent regex injection / ReDoS.
 */
export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Extracts and clamps pagination & search query parameters safely.
 */
export function parsePagination(query = {}, { defaultLimit = 8, maxLimit = 50 } = {}) {
  const parsedPage = Number.parseInt(query.page, 10);
  const parsedLimit = Number.parseInt(query.limit, 10);

  const page = Number.isNaN(parsedPage) || parsedPage < 1 ? 1 : parsedPage;
  const limit =
    Number.isNaN(parsedLimit) || parsedLimit < 1
      ? defaultLimit
      : Math.min(parsedLimit, maxLimit);

  const skip = (page - 1) * limit;
  const search = typeof query.search === 'string' ? query.search.trim().slice(0, 80) : '';

  return { page, limit, skip, search };
}

/**
 * Builds consistent pagination metadata for list responses.
 */
export function buildPaginationMeta(total, page, limit) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return {
    total,
    page,
    limit,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
  };
}
