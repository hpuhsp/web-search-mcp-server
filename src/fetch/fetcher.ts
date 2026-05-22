import * as cheerio from "cheerio";
import { FetchInput, FetchResult } from "../core/types.js";
import { CHARACTER_LIMIT, USER_AGENT } from "../core/constants.js";
import { httpFetch } from "../core/http-client.js";

export async function fetchUrl(input: FetchInput): Promise<FetchResult> {
  const resp = await httpFetch(input.url, {
    headers: {
      "User-Agent": USER_AGENT,
      "Accept": "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8",
      "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
    },
    signal: AbortSignal.timeout(25000),
    redirect: "follow",
  });

  const contentType = resp.headers.get("content-type") || "";

  if (!input.extractText || !contentType.includes("text/html")) {
    const text = await resp.text();
    const truncated = text.length > input.maxLength;
    return {
      url: resp.url,
      title: "",
      content: text.slice(0, input.maxLength),
      content_type: contentType,
      status_code: resp.status,
      content_length: text.length,
      truncated,
    };
  }

  const html = await resp.text();
  const $ = cheerio.load(html);

  $("script, style, noscript, iframe, nav, footer, header, aside, "
    + ".sidebar, .nav, .footer, .header, .menu, .ad, .advertisement, "
    + "[role=navigation], [role=banner], [role=contentinfo], "
    + ".comments, #comments, .social, .share, .related, .recommended").remove();

  const title = $("title").text().trim()
    || $("h1").first().text().trim()
    || $("meta[property='og:title']").attr("content")?.trim()
    || "";

  let text = "";
  const $main = $("main, article, .content, .post, .article, .entry-content, [role=main]");
  if ($main.length > 0) {
    text = $main.text();
  } else {
    text = $("body").text() || $("*").text();
  }

  text = text
    .replace(/\n\s*\n/g, "\n\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const truncated = text.length > input.maxLength;

  return {
    url: resp.url,
    title,
    content: text.slice(0, input.maxLength),
    content_type: contentType,
    status_code: resp.status,
    content_length: text.length,
    truncated,
  };
}
