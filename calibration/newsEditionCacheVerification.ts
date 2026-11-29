import assert from "node:assert/strict";
import type { NewsArticle } from "../components/news/NewsPage";
import { cacheByOutlet, compactArticle, readArticleCache, reusePublication, visibleNewsPins } from "../lib/logic/newsEditionCache";

const article: NewsArticle = {
  id: "career-feature:2030:cricinfo:review-KKR", title: "KKR in review", subheading: "A close finish",
  sections: [{ text: "Opening paragraph." }, { heading: "The finish", text: "Second paragraph." }],
  content: "Opening paragraph.\n\nSecond paragraph.", publishedAt: "2030-05-20", expiresAt: "2030-06-10",
  category: "team_summaries", timestamp: "2030-05-20", author: "IPL desk", readTime: "2 min read",
};
const copy = compactArticle(article);
assert.ok(!("content" in copy));
assert.deepEqual(readArticleCache(JSON.stringify([copy, article])), [article, article]);
const distinct = { ...article, content: "Distinct text" };
assert.equal(compactArticle(distinct), distinct);
const rewrite = { ...article, title: "Changed standings" };
assert.equal(reusePublication(article, rewrite), article);
assert.deepEqual(reusePublication(article, { ...rewrite, expiresAt: "2030-06-09" }), { ...article, expiresAt: "2030-06-09" });
assert.equal(reusePublication(article, { ...rewrite, editorialRevision: 1 }).title, rewrite.title);
assert.deepEqual(visibleNewsPins([article], "2031-01-01"), [article]);
assert.deepEqual(visibleNewsPins([article], "2029-01-01"), []);
let builds = 0;
const edition = cacheByOutlet(brand => ({ brand, generation: ++builds }));
const first = edition("cricinfo");
edition("newsletter");
edition("cricbuzz");
assert.equal(edition("cricinfo"), first);
assert.equal(builds, 3);
console.log("Verified publication stability, compact storage, pin visibility and outlet reuse.");

