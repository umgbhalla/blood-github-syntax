// GitHub's sidebar only supplies rounded percentages. Combine the unrounded
// language totals with regular .blood blobs from the default branch.
function bloodStats(tree, languages) {
  if (tree?.truncated !== false || !Array.isArray(tree.tree) ||
      !languages || typeof languages !== "object" || Array.isArray(languages)) return null;
  let bytes = 0;
  let files = 0;
  for (const { type, mode, path, size } of tree.tree) {
    if (type !== "blob" || !/^100(644|755)$/.test(mode) || !/\.blood$/i.test(path)) continue;
    if (!Number.isSafeInteger(size) || size < 0) return null;
    bytes += size;
    files++;
  }
  if (!bytes) return null;
  let total = bytes;
  for (const [name, size] of Object.entries(languages)) {
    if (name.toLowerCase() === "blood" || !Number.isSafeInteger(size) || size < 0) return null;
    total += size;
  }
  return { bytes, files, total, languages };
}

function bloodShares({ bytes, total, languages }, names) {
  // Preserve GitHub's visible languages and put the remaining bytes in Other.
  const rows = [{ name: "Blood", size: bytes }];
  let other = total - bytes;
  for (const name of names) {
    if (name === "Other") continue;
    if (!Object.hasOwn(languages, name)) return null;
    rows.push({ name, size: languages[name] });
    other -= languages[name];
  }
  if (other < 0) return null;
  // GitHub can omit languages that round to 0.0% without showing Other.
  // A missing larger language indicates an incomplete or stale legend.
  if (other && !names.includes("Other") && Object.entries(languages).some(([name, size]) =>
    !names.includes(name) && size / (total - bytes) >= 0.0005)) return null;
  rows.sort((a, b) => b.size - a.size);
  if (other) rows.push({ name: "Other", size: other });
  return rows.map(({ name, size }) => {
    const percent = 100 * size / total;
    const label = percent < 0.05 ? "<0.1%" : percent.toFixed(1) + "%";
    return { name, percent, label };
  });
}

function publicRepo(doc, pathname) {
  const repo = doc.querySelector('meta[name="octolytics-dimension-repository_nwo"]')?.content;
  if (!repo || !/^[\w.-]+\/[\w.-]+$/.test(repo) ||
      pathname.replace(/\/$/, "").toLowerCase() !== "/" + repo.toLowerCase()) return null;

  // Signed-in GitHub can omit the public meta tag. Match the visibility
  // badge to this repository so a previous page cannot authorize a request.
  const flag = doc.querySelector('meta[name="octolytics-dimension-repository_public"]');
  if (flag) return flag.content === "true" ? repo : null;
  const badge = doc.querySelector('[data-testid="repo-visibility-label"]');
  const link = badge?.parentElement.querySelector('[data-testid="repo-name-link"]');
  return badge?.textContent.trim() === "Public" && link?.pathname === "/" + repo ? repo : null;
}

if (typeof module !== "undefined") module.exports = { bloodStats, bloodShares, publicRepo };
else (() => {
  const paneSelector = 'main [data-component="SplitPageLayout.Pane"]';
  const color = "#e32646";
  const cache = new Map();

  async function load(repo) {
    const url = "https://api.github.com/repos/" + repo;
    async function read(path) {
      const response = await fetch(url + path, { credentials: "omit", referrerPolicy: "no-referrer" });
      if (!response.ok) throw new Error("GitHub API unavailable");
      return response.json();
    }
    const tree = await read("/git/trees/HEAD?recursive=1");
    if (tree.truncated || !tree.tree.some(file => /\.blood$/i.test(file.path))) return null;
    return bloodStats(tree, await read("/languages"));
  }

  function statsFor(repo) {
    let entry = cache.get(repo);
    if (!entry || entry.expires < Date.now()) {
      entry = { expires: Date.now() + 5 * 60 * 1000, result: load(repo).catch(() => null) };
      cache.set(repo, entry);
    }
    return entry.result;
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function render(pane, repo, stats) {
    const headings = [...pane.querySelectorAll("h2")];
    const heading = headings.find(h => h.textContent.trim() === "Languages");
    const links = new Map();
    for (const link of heading?.parentElement.querySelectorAll("ul a") ?? []) {
      const name = link.querySelector('[itemprop="keywords"]')?.textContent;
      if (name) links.set(name, link);
    }
    // The sidebar hydrates asynchronously. Wait for its actual legend.
    if (stats.total !== stats.bytes && !links.size) return false;
    if (stats.total === stats.bytes && heading) return false;
    const rows = bloodShares(stats, [...links.keys()]);
    if (!rows) return false;

    const chart = element("div", "blood-languages");
    const bar = element("div", "blood-language-bar");
    const list = element("ul");
    chart.append(bar, list);
    bar.setAttribute("aria-hidden", "true");
    for (const { name, percent, label } of rows) {
      const source = links.get(name);
      const fill = source?.firstElementChild.style.backgroundColor ?? (name === "Blood" ? color : "#8c959f");
      const segment = element("span");
      segment.style.backgroundColor = fill;
      segment.style.flexGrow = percent;
      segment.title = name + " " + label;
      bar.append(segment);

      const item = element("li");
      const link = element("a");
      link.href = source?.href ?? "/" + repo + "/search?" + (name === "Other" ? "l=Other" :
        "type=code&q=" + encodeURIComponent("repo:" + repo + " path:/\\.blood$/"));
      const dot = element("span", "blood-language-dot");
      dot.style.backgroundColor = fill;
      link.append(dot, element("strong", "", name), document.createTextNode(label));
      if (name === "Blood") {
        link.title = "Estimated by Blood Syntax from " + stats.files.toLocaleString() +
          " .blood files (" + stats.bytes.toLocaleString() + " bytes) and GitHub’s language totals";
        segment.title += " · " + link.title;
      }
      item.append(link);
      list.append(item);
    }
    if (heading) {
      heading.after(chart);
    } else {
      // GitHub omits Languages when it recognizes no source files.
      const about = headings.find(h => h.textContent.trim() === "About");
      if (!about) return false;
      const section = element("div", "blood-language-section");
      const title = about.cloneNode(false);
      title.removeAttribute("id");
      title.textContent = "Languages";
      section.append(title, chart);
      about.parentElement.parentElement.append(section);
    }
    return true;
  }

  let generation = 0;
  let timeout;
  let pending = false;
  const observer = new MutationObserver(schedule);
  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(update);
  }

  async function update() {
    pending = false;
    const repo = publicRepo(document, location.pathname);
    if (!repo) return;
    const pane = document.querySelector(paneSelector);
    if (!pane || pane.querySelector(".blood-languages")) return;
    const app = pane.closest("main");
    if (!app.querySelector('a[href$=".blood" i], a[href="/topics/blood"], a[href="/topics/blood-lang"]') &&
        !/\.blood\b/i.test(app.querySelector("article")?.textContent ?? "")) return;
    const current = generation;
    const stats = await statsFor(repo);
    if (generation !== current || !pane.isConnected || pane.querySelector(".blood-languages")) return;
    if (!stats || render(pane, repo, stats)) observer.disconnect();
  }

  function navigate() {
    generation++;
    clearTimeout(timeout);
    observer.disconnect();
    document.querySelectorAll(".blood-language-section, .blood-languages").forEach(node => node.remove());
    if (!/^\/[\w.-]+\/[\w.-]+\/?$/.test(location.pathname)) return;
    observer.observe(document.body, { childList: true, subtree: true });
    timeout = setTimeout(() => observer.disconnect(), 15000);
    schedule();
  }

  navigation.addEventListener("currententrychange", navigate);
  document.addEventListener("turbo:load", navigate);
  navigate();
})();
