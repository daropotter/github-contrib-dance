import { browser } from 'wxt/browser';

export const GITHUB_ORIGIN = 'https://github.com/*';

/** Runs inside the page, so it must not use anything from this module. */
const looksLikeGitLab = () =>
  !!document.querySelector('meta[property="og:site_name"][content="GitLab"], .contrib-calendar, .user-calendar');

/** Match pattern for the tab's site if it is a GitLab. Reading the tab relies on activeTab, granted by opening the popup. */
export async function gitlabOrigin(tab: { id?: number; url?: string } | undefined): Promise<string | null> {
  if (tab?.id === undefined || !tab.url) return null;
  const { protocol, hostname } = new URL(tab.url);
  if (protocol !== 'https:' && protocol !== 'http:') return null;
  try {
    const [res] = await browser.scripting.executeScript({ target: { tabId: tab.id }, func: looksLikeGitLab });
    return res?.result ? `${protocol}//${hostname}/*` : null;   // match patterns cover every port of a host
  } catch {
    return null;
  }
}
