/**
 * A YouTube SEARCH link built in the browser from a search query. The app never stores or shows
 * a video link the model made up: the server returns queries only, and this is the one place a URL is built.
 */
export function youtubeSearchUrl(query: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query.trim())}`;
}
