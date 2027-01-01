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

function rate(text, pattern) {
  const value = Number(pattern.exec(text)?.[1]);
  assert(value > 0 && Number.isFinite(value), "Missing positive price: " + pattern);
  return value;
}

export function googlePrices(html) {
  const text = plain(html);
  const cpu = text.match(/Enterprise edition - General Purpose machine series Iowa \(us-central1\).{0,2500}?Price \(USD\).{0,650}? vCPUs \$[^*]+/)?.[0] ?? "";
  const disk = (label) => {
    const section = text.split(label + " Iowa (us-central1)")[1] ?? "";
    const hourly = rate(section.slice(0, 2400), /Price \(USD\) SSD storage capacity \$([\d.]+) \/ 1 gibibyte hour/);
    return Number((hourly * 730).toFixed(6));
  };
  return {
    cpu: rate(cpu, / vCPUs \$([\d.]+) \/ 1 hour/),
    ram: rate(cpu, / Memory \$([\d.]+) \/ 1 gibibyte hour/),
    haCpu: rate(cpu, / HA vCPUs \$([\d.]+) \/ 1 hour/),
    haRam: rate(cpu, / HA Memory \$([\d.]+) \/ 1 gibibyte hour/),
    disk: disk("Storage"), haDisk: disk("HA Storage"),
    egress: rate(text, /Internet egress \(not using Cloud Interconnect\) \$([\d.]+)\/GiB/),
  };
}
