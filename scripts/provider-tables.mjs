import assert from "node:assert/strict";

export async function getText(url) {
  console.log("Fetching", url);
  const response = await fetch(url, { signal: AbortSignal.timeout(90000) });
  if (!response.ok) throw Error(`${response.status}: ${url}`);
  return response.text();
}

function plain(html) {
  return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
}

export function contaboPrices(html) {
  const prices = new Map();
  for (const table of html.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)) {
    const text = plain(table[0]);
    if (!text.includes("Plan Monthly contract 12-month contract")) continue;
    for (const [, name, amount] of text.matchAll(/(Cloud (?:VPS(?: Plus)? \d+|VDS [A-Z]+)) €[\d.]+ \/ \$(\d+\.\d{2}) \/ £/g)) {
      assert(!prices.has(name), "Duplicate Contabo plan: " + name);
      prices.set(name, Number(amount));
    }
  }
  return prices;
}
