export const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
}).format;
export const number = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 1,
}).format;
export const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
}).format;
export const dataSize = (gb: number) =>
  gb >= 1024 ? `${number(gb / 1024)} TB` : `${number(gb)} GB`;
