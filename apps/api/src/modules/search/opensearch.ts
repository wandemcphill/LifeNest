export async function searchOpenSearch(baseUrl: string, query: string, limit: number) {
  const fetchImpl = (globalThis as { fetch?: typeof fetch }).fetch;
  if (typeof fetchImpl !== 'function') {
    throw new Error('OpenSearch is configured but no HTTP client is available.');
  }
  const index = `${process.env.OPENSEARCH_INDEX || 'lifenest'}`.trim();
  const response = await fetchImpl(`${baseUrl.replace(/\/+$/, '')}/${encodeURIComponent(index)}/_search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      size: limit,
      query: query.trim()
        ? { simple_query_string: { query, fields: ['title', 'body', 'district'] } }
        : { match_all: {} },
    }),
  });
  if (!response.ok) {
    throw new Error(`OpenSearch query failed (${response.status}).`);
  }
  const body = await response.json() as {
    hits?: { hits?: Array<{ _id?: string; _source?: Record<string, unknown> }> };
  };
  return (body.hits?.hits || []).map((hit) => ({
    id: `${hit._id || hit._source?.id || ''}`,
    ...(hit._source || {}),
    engine: 'opensearch',
  }));
}
