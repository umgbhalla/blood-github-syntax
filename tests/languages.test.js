const test = require("node:test");
const assert = require("node:assert/strict");
const { bloodStats, bloodShares, publicRepo } = require("../extension/languages.js");

function tree(...entries) {
  return { truncated: false, tree: entries };
}

function blob(path, size, mode = "100644") {
  return { type: "blob", mode, path, size };
}

test("count regular Blood files across directories and ignore symlinks and lookalikes", () => {
  const input = tree(
    blob("package.blood", 10),
    blob("src/parser.BLOOD", 90, "100755"),
    blob("src/link.blood", 8, "120000"),
    blob("demo.blood.md", 200),
    { type: "tree", path: "dir.blood", mode: "040000" },
    { type: "commit", path: "sub.blood", mode: "160000" },
  );
  assert.deepEqual(bloodStats(input, { C: 50 }), {
    bytes: 100, files: 2, total: 150, languages: { C: 50 },
  });
});

test("preserve native statistics for incomplete metadata, zero Blood bytes or native Blood support", () => {
  const input = tree(blob("main.blood", 100));
  for (const invalid of [{ ...input, truncated: true }, {}, tree(blob("bad.blood")),
    tree(blob("zero.blood", 0)), tree(blob("file.c", 10))]) {
    assert.equal(bloodStats(invalid, {}), null);
  }
  for (const data of [null, [], { C: -1 }, { C: "50" }, { Blood: 100 }, { blood: 100 }]) {
    assert.equal(bloodStats(input, data), null);
  }
});

test("rank by bytes and recompute Other from the unlisted languages", () => {
  const stats = bloodStats(tree(blob("main.blood", 300)), { C: 500, Shell: 100, Go: 60, Rust: 40 });
  const rows = bloodShares(stats, ["C", "Shell", "Other"]);
  assert.deepEqual(rows.map(row => [row.name, row.label]), [
    ["C", "50.0%"], ["Blood", "30.0%"], ["Shell", "10.0%"], ["Other", "10.0%"],
  ]);
  assert.equal(rows.reduce((sum, row) => sum + row.percent, 0), 100);
  assert.equal(bloodShares(stats, ["C", "Shell"]), null);
  assert.equal(bloodShares(stats, ["Python", "Other"]), null);
});

test("show Blood alone and preserve tiny nonzero shares", () => {
  const input = tree(blob("main.blood", 1));
  assert.deepEqual(bloodShares(bloodStats(input, {}), []), [
    { name: "Blood", percent: 100, label: "100.0%" },
  ]);
  assert.equal(bloodShares(bloodStats(input, { C: 5000 }), ["C"])[1].label, "<0.1%");
});

test("combine languages that round to zero when GitHub omits Other", () => {
  const stats = bloodStats(tree(blob("examples/main.blood", 1000)), { Rust: 9992, Swift: 4, Java: 4 });
  const rows = bloodShares(stats, ["Rust"]);
  assert.deepEqual(rows.map(row => [row.name, row.label]), [
    ["Rust", "90.8%"], ["Blood", "9.1%"], ["Other", "0.1%"],
  ]);
});

test("signed-in GitHub requires a public badge for the current repository when metadata is absent", () => {
  const path = "/anomalyco/blood";
  const link = { pathname: path };
  const badge = { textContent: "Public", parentElement: { querySelector: () => link } };
  const tags = {
    'meta[name="octolytics-dimension-repository_nwo"]': { content: "anomalyco/blood" },
    '[data-testid="repo-visibility-label"]': badge,
  };
  const doc = { querySelector: selector => tags[selector] };
  assert.equal(publicRepo(doc, path), "anomalyco/blood");
  assert.equal(publicRepo(doc, "/other/repo"), null);
  link.pathname = "/previous/repo";
  assert.equal(publicRepo(doc, path), null);
  link.pathname = path;
  badge.textContent = "Private";
  assert.equal(publicRepo(doc, path), null);
  badge.textContent = "Public";
  tags['meta[name="octolytics-dimension-repository_public"]'] = { content: "false" };
  assert.equal(publicRepo(doc, path), null);
});
