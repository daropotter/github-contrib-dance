# Contrib Dance

A Chrome and Firefox extension that restyles the contribution calendar on GitHub and GitLab profiles (gitlab.com and self-hosted):

https://github.com/user-attachments/assets/0a4cb352-2fe5-4811-adfc-0c1ad76ebfc0

- **Highlight**: set your own brightness max (slider 0–1000, log scale, right = brighter) with a smooth gradient and an optional glow.
- **Dance**: contribution tiles dance to a shared beat. The slider sets the percentage of active days that dance (most active first), and each tile's brightness sets how wild its moves are. Days with no contributions never dance and stay behind the dancers.
- **Disco lights**: rainbow, mirror ball and spotlights in any combination, plus a saturation slider and a club mode.

All settings live in the toolbar popup. They apply to every profile and may sync across your devices through your browser's built-in sync service (`storage.sync`). The extension has access to `https://github.com/*` to read and restyle contribution calendars; every GitLab site is [allowed separately](#gitlab). See the [privacy policy](PRIVACY.md) for details about local processing and preference synchronization.

## Install

**Chrome:** [Get Contrib Dance for GitHub on the Chrome Web Store](https://chromewebstore.google.com/detail/dehjljfgejmkecnemhlindpokedbipkl).

**Firefox:** [Get Contrib Dance for GitHub on Mozilla Add-ons](https://addons.mozilla.org/pl/firefox/addon/contrib-dance-for-github/).

Submitted to Mozilla and awaiting review; the listing or download may not be publicly available yet.

## GitLab

Access to GitLab is optional and off by default. Open a profile on gitlab.com or on your own GitLab, open the extension's popup and click **Allow access to** *your host*. The calendar changes right away, and only that host is added. To take the access back, use the extension's site access settings in the browser.

Tested with gitlab.com and GitLab 19.6, with both of GitLab's calendars: the current one and the SVG calendar that was the default up to 19.6. GitLab's levels are the same for everyone (30 contributions a day is the top one), so the "GitLab's look" position is fixed instead of inferred. In the SVG calendar the tile itself dances, so its tooltip and click target move along.

## Getting started

Builds are tested with Node 24.18.0 and npm 11.16.0.

```bash
npm ci
npm run dev            # Chrome with hot reload
npm run dev:firefox    # Firefox
```

Builds and store packages:

```bash
npm run build          # .output/chrome-mv3
npm run build:firefox  # .output/firefox-mv3
npm run zip            # Chrome Web Store package
npm run zip:firefox    # AMO package and source archive
npm run compile        # type check
```

Installing a build by hand:
- **Chrome:** `chrome://extensions` → Developer mode → "Load unpacked" → `.output/chrome-mv3`.
- **Firefox:** `about:debugging#/runtime/this-firefox` → "Load Temporary Add-on" → `.output/firefox-mv3/manifest.json`.

## Reproducible AMO build

The release build is tested on Linux x86_64 (Zorin OS 18.1, based on Ubuntu 24.04), with Node 24.18.0 and npm 11.16.0. Install [Node 24.18.0](https://nodejs.org/en/download/archive/v24.18.0); if needed, select the tested npm version with `npm install --global npm@11.16.0`. No global WXT installation is required.

From the project root or the root of the extracted source archive, run:

```bash
npm ci
npm run compile
npm run zip:firefox
```

`npm ci` installs the exact public npm dependencies recorded in `package-lock.json` and automatically runs `wxt prepare`. The extension is built into `.output/firefox-mv3/`. Submit `.output/contrib-dance-0.2.0-firefox.zip` as the add-on and `.output/contrib-dance-0.2.0-sources.zip` as the matching source archive. The source archive excludes local recordings, build output and `node_modules`.

## Layout

| File | Role |
| --- | --- |
| `entrypoints/popup/` | Settings popup. Previews changes on the active tab immediately and saves them shortly after. |
| `entrypoints/github.content/index.ts` | Finds calendars (also after a year switch and Turbo navigation) and passes settings to them. |
| `entrypoints/github.content/style.css` | Tile drawn as `td::after`, dance moves, mirror ball, club mode. |
| `entrypoints/github.content/gitlab.css` | The same for GitLab's two calendars. |
| `entrypoints/background.ts` | Runs the content script on the GitLab sites the user allowed. |
| `src/calendar.ts` | Everything that depends on GitHub's HTML: selectors, counts from tooltips, R0 inference. |
| `src/gitlab.ts` | Everything that depends on GitLab's HTML. |
| `src/sites.ts` | Recognizes a GitLab tab for the popup's access button. |
| `src/controller.ts` | One calendar: colors, dancers, lights, smooth transitions and restoring the page. |
| `src/clock.ts` | Shared tempo for the dance and the lights. |
| `src/settings.ts` | Settings, defaults and validation. |

## How it works

- GitHub computes a tile's level as `ceil(4 · count / R0)`, where R0 is the max after trimming outlier days. The extension reads counts from the tooltips and infers R0 from the (count, level) pairs. The "GitHub's look" position in the popup is that R0.
- The colored square is `td::after`, so it can dance while the cell itself stays put as the target for tooltips, hover and clicks.
- Every dance move is pinned to a shared clock (`Animation.startTime`), so changing settings never changes the tempo. A tile that switches moves fades the old one out first.
- Disco lights start from the colors GitHub is currently showing, including its Halloween and winter palettes, colorblind themes and dark mode. With no light layer on they match the highlight exactly; rainbow and mirror ball recolor from there, and the glow takes the palette's main color.
- Safety: no strobe, a tile's lightness changes by at most 3 L units per second, colors keep the red share below 0.7, and the tempo is capped at 150 BPM. On devices that ask for reduced motion, dance and disco start only after you turn them on in the popup on that device.
- When everything is off, the extension removes its classes, styles and elements, and the page is exactly as GitHub rendered it.

## License

Contrib Dance is released under the [MIT License](LICENSE). Bundled third-party components retain their own licenses; see [third-party notices](public/THIRD_PARTY_NOTICES.txt). The license, notices and privacy policy are also included in the packaged extension.
