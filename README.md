# Blood Syntax for GitHub and Forgejo

Highlight `.blood` files in source and blame views, pull requests, comparisons and commit diffs. On public GitHub repository homepages, the extension also adds Blood to the **Languages** chart in your browser.

<img src="docs/languages.png" width="272" alt="GitHub Languages chart for anomalyco/blood with a red Blood segment at 95.5%">

## Install in Aside or Chrome

1. [Download and extract the fork](https://github.com/umgbhalla/blood-github-syntax/archive/refs/heads/main.zip) or run `git clone https://github.com/umgbhalla/blood-github-syntax.git`.
2. In the browser profile you use for GitHub, open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the **`extension/`** folder inside the checkout or extracted archive. It contains `manifest.json`. Keep this folder in place.
4. Refresh open GitHub tabs. Try [a Blood source file](https://github.com/anomalyco/blood/blob/dev/examples/easyracer/src/main.blood) for highlighting and [anomalyco/blood](https://github.com/anomalyco/blood) for the chart.

### Update an existing installation

Update the files in the folder shown under **Details > Loaded from**. If you cloned this fork, run `git pull --ff-only` in that clone. Open `chrome://extensions`, click **Reload** on Blood Syntax, then refresh the GitHub tab with **Cmd+R** on macOS or **Ctrl+R** on Windows and Linux.

If the chart is missing, check that **Blood Syntax for GitHub and Forgejo** is enabled in the current profile and has site access to `https://github.com/*`. Version **1.2.2** includes fixes for signed-in GitHub pages and repositories where GitHub hides very small language shares.

## GitHub language estimates

Hover over **Blood** to see the file count and byte total. Click it to search the repository for `.blood` files. When GitHub recognizes no other source languages, the extension adds a **Languages** section with Blood at 100%.

These examples were verified in Aside while signed in to GitHub on December 26, 2026. The numbers change as repositories change.

| Repository | Blood files | Estimated share |
| --- | ---: | ---: |
| [anomalyco/blood](https://github.com/anomalyco/blood) | 6,234 | 95.5% |
| [vixhal-baraiya/microgpt-blood](https://github.com/vixhal-baraiya/microgpt-blood) | 3 | 100.0% |
| [cmdr-chara/blood-anything](https://github.com/cmdr-chara/blood-anything) | 18 | 7.8% |

### How the chart works

The extension checks public GitHub repository homepages for a link ending in `.blood`, a `.blood` mention in the README, or the `blood` or `blood-lang` topic. A project with Blood files only in subdirectories can be missed if the homepage has none of these clues.

For a match, the extension reads the default branch's [Git file tree](https://docs.github.com/en/rest/git/trees#get-a-tree) and sums the sizes of regular `.blood` files. It skips symlinks and submodules. If it finds Blood files, it requests [GitHub's language byte totals](https://docs.github.com/en/rest/repos/repos#list-repository-languages). Both requests go to GitHub without credentials. The extension does not download source files for the chart. It reuses results for five minutes within the page.

```text
Blood share = 100 x Blood bytes / (Blood bytes + GitHub language bytes)
```

The chart uses the same combined total for all languages. It keeps GitHub's colors and search links and groups small hidden shares under **Other**. This estimate includes generated and vendored Blood files and cannot account for custom language assignments. It changes only your local view. GitHub's Linguist results stay the same.

The extension leaves the original sidebar alone on private repositories, when GitHub already counts Blood, or when the file tree or language data is incomplete. If GitHub limits API requests, try again later.

## Add a Forgejo instance

1. Open **Blood Syntax** from Chrome’s Extensions menu.
2. Enter the instance’s base URL, such as `https://git.example.com`, `https://example.com/git` or `http://localhost:3000`. Leave off the repository name. Bare hostnames use HTTPS.
3. Click **Add**, approve site access and refresh any open Forgejo tabs.

The popup saves URLs locally in your Chrome profile. Click **Remove** next to a URL to stop highlighting there. Chrome grants access by scheme and host, across ports and paths. Highlighting checks the saved port and base path too. Removing the last URL for that scheme and host releases its permission.

## How highlighting works

The extension reads rendered code and paints text ranges with the CSS Custom Highlight API. It uses GitHub’s theme colors and adapts to Forgejo’s light and dark color schemes. Highlighting runs locally. There are no analytics, runtime dependencies or build steps.

The tokenizer follows [Blood's editor grammar](https://github.com/anomalyco/blood/blob/dev/editors/textmate/blood.tmLanguage.json). It uses naming and punctuation to recognize functions and types. Each diff hunk starts with a fresh tokenizer, so a multiline string that starts in hidden context may be colored incorrectly.

## Development

Run `node --test` from the project root for the tokenizer, instance and language chart tests. To package the extension, run the following command from the same directory.

```sh
(cd extension && zip -X ../blood-github-syntax.zip manifest.json *.js *.css popup.html icons/*.png)
```
