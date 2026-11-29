import type { NewsArticle } from "../../components/news/NewsPage";
import { isNewsPublished } from "./newsArticlePolicy";

type NewsLayout = NonNullable<NewsArticle["brand"]>;

export function cacheByOutlet<T>(build: (brand: NewsLayout) => T) {
  const editions = new Map<NewsLayout, T>();
  return (brand: NewsLayout) => {
    if (!editions.has(brand)) editions.set(brand, build(brand));
    return editions.get(brand)!;
  };
}

export const usesPublicationCopy = (id: string) =>
  id.startsWith("career-feature:") || id.startsWith("staff-news:") || id.startsWith("trade:");

export function readArticleCache(raw: string | null): NewsArticle[] {
  const rows = JSON.parse(raw || "[]");
  return Array.isArray(rows) ? rows.map((a: NewsArticle) =>
    a.content === undefined && a.sections ? { ...a, content: a.sections.map(s => s.text).join("\n\n") } : a) : [];
}

export function compactArticle(article: NewsArticle) {
  if (article.sections && article.content === article.sections.map(s => s.text).join("\n\n")) {
    const { content, ...copy } = article;
    return copy;
  }
  return article;
}

export function reusePublication(prior: NewsArticle | undefined, article: NewsArticle): NewsArticle {
  if (!prior || prior.publishedAt !== article.publishedAt || (prior.editorialRevision ?? 0) < (article.editorialRevision ?? 0)) return article;
  return prior.expiresAt === article.expiresAt ? prior : { ...prior, expiresAt: article.expiresAt };
}

export function visibleNewsPins(pins: NewsArticle[], day: string) {
  return pins.filter(article => !article.publishedAt || isNewsPublished(article, day))
    .sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)));
}
