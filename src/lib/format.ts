// Moneda del comercio: guaraní paraguayo (sin decimales).
export const CURRENCY = "PYG";
export const LOCALE = "es-PY";
export const PRICE_STEP = "1"; // paso de los campos de precio (usa "0.01" para monedas con céntimos)

const money = new Intl.NumberFormat(LOCALE, { style: "currency", currency: CURRENCY, maximumFractionDigits: 0 });
const dateTime = new Intl.DateTimeFormat(LOCALE, {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Asuncion", // mismo valor que TIME_ZONE
});

export const formatMoney = (value: number | string | { toString(): string }) =>
  money.format(Number(value.toString()));

export const formatDate = (date: Date) => dateTime.format(date);

export const TIME_ZONE = "America/Asuncion";

// Medianoche (hora del comercio) del día actual y del día 1 del mes, como instantes UTC.
export function dayAndMonthStart(now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    }).formatToParts(now).map((p) => [p.type, p.value]),
  );
  const localAsUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  const offsetMs = localAsUtc - Math.floor(now.getTime() / 1000) * 1000; // diferencia hora local - UTC
  const toUtc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d) - offsetMs);
  return {
    startOfDay: toUtc(+parts.year, +parts.month - 1, +parts.day),
    startOfMonth: toUtc(+parts.year, +parts.month - 1, 1),
  };
}
