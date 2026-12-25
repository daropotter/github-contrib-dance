import { browser } from 'wxt/browser';
import { GITHUB_ORIGIN } from '@/src/sites';

const FILES = { js: ['/content-scripts/github.js' as const], css: ['/content-scripts/github.css' as const] };
const SCRIPT_ID = 'gitlab';

/**
 * Runs the content script on the GitLab sites the user allowed from the popup. The browser's own list of granted
 * permissions is the only record of those sites, so nothing about them is stored and revoking access is enough.
 */
async function register() {
  const { origins = [] } = await browser.permissions.getAll();
  const matches = origins.filter(o => o !== GITHUB_ORIGIN);
  const old = await browser.scripting.getRegisteredContentScripts({ ids: [SCRIPT_ID] });
  if (old.length) await browser.scripting.unregisterContentScripts({ ids: [SCRIPT_ID] });
  if (!matches.length) return;
  await browser.scripting.registerContentScripts([
    { id: SCRIPT_ID, matches, excludeMatches: [GITHUB_ORIGIN], runAt: 'document_idle', ...FILES },
  ]);
}

/** Registration only affects later page loads, so tabs that are already open get the script right away. */
async function injectOpenTabs(origins: string[]) {
  const url = origins.filter(o => o !== GITHUB_ORIGIN);
  if (!url.length) return;
  for (const { id } of await browser.tabs.query({ url })) {
    if (id === undefined) continue;
    const target = { tabId: id };
    await browser.scripting.insertCSS({ target, files: FILES.css })
      .then(() => browser.scripting.executeScript({ target, files: FILES.js }))
      .catch(() => {});                               // e.g. an error page
  }
}

export default defineBackground(() => {
  // One at a time: overlapping runs would register the same id twice.
  let queue: Promise<void> = Promise.resolve();
  const sync = () => (queue = queue.then(register).catch(console.error));

  browser.runtime.onInstalled.addListener(sync);      // an update drops registered scripts
  browser.runtime.onStartup.addListener(sync);
  browser.permissions.onRemoved.addListener(sync);
  browser.permissions.onAdded.addListener(async ({ origins = [] }) => {
    await sync();
    await injectOpenTabs(origins);
  });
});
