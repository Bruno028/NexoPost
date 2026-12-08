// Moneda y zona horaria del comercio: guaraní paraguayo (sin decimales), hora de Asunción.
export const CURRENCY = "PYG";
export const LOCALE = "es-PY";
export const TIME_ZONE = "America/Asuncion";
export const PRICE_STEP = "1"; // paso de los campos de precio (usa "0.01" para monedas con céntimos)

const money = new Intl.NumberFormat(LOCALE, { style: "currency", currency: CURRENCY, maximumFractionDigits: 0 });
const number = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });
const dateTime = new Intl.DateTimeFormat(LOCALE, { dateStyle: "short", timeStyle: "short", timeZone: TIME_ZONE, hourCycle: "h23" });
const timeOnly = new Intl.DateTimeFormat(LOCALE, { timeStyle: "short", timeZone: TIME_ZONE, hourCycle: "h23" });
const dayLabel = new Intl.DateTimeFormat(LOCALE, { weekday: "short", day: "numeric", month: "short", timeZone: TIME_ZONE });

type Numeric = number | string | { toString(): string };

export const formatMoney = (value: Numeric) => money.format(Number(value.toString()));
export const formatNumber = (value: Numeric) => number.format(Number(value.toString()));
// Importe compacto para ejes y etiquetas de gráficos: 1,2 M · 850 mil
export function formatMoneyShort(value: Numeric) {
  const n = Number(value.toString());
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toLocaleString(LOCALE, { maximumFractionDigits: 1 })} M`;
  if (Math.abs(n) >= 1_000) return `${Math.round(n / 1_000).toLocaleString(LOCALE)} mil`;
  return number.format(n);
}
export const formatDate = (date: Date) => dateTime.format(date);
// Corta: "8 dic · 12:04" (para listas en pantallas chicas)
const shortDate = new Intl.DateTimeFormat(LOCALE, { timeZone: TIME_ZONE, day: "numeric", month: "short" });
export const formatShortDate = (date: Date) => `${shortDate.format(date).replace(".", "")} · ${timeOnly.format(date)}`;
export const formatTime = (date: Date) => timeOnly.format(date);
export const formatDay = (date: Date) => dayLabel.format(date);

export const PAYMENT_LABELS = { EFECTIVO: "Efectivo", TARJETA: "Tarjeta", TRANSFERENCIA: "Transferencia", QR: "Pago QR" } as const;
export const PAYMENT_METHODS = ["EFECTIVO", "TARJETA", "TRANSFERENCIA", "QR"] as const;
export type PaymentKey = (typeof PAYMENT_METHODS)[number];

/* ---------- Fechas en la hora del comercio ---------- */

function localParts(date: Date) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    }).formatToParts(date).map((x) => [x.type, x.value]),
  );
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, mi: +p.minute, s: +p.second };
}

// Diferencia entre la hora local y UTC en ese instante (en ms).
function offsetAt(date: Date) {
  const p = localParts(date);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(date.getTime() / 1000) * 1000;
}

// Instante UTC de la medianoche local del día indicado (m y d pueden desbordar: Date.UTC los normaliza).
export function localMidnight(y: number, m: number, d: number) {
  const guess = new Date(Date.UTC(y, m - 1, d));
  return new Date(guess.getTime() - offsetAt(guess));
}

export function startOfLocalDay(date = new Date()) {
  const p = localParts(date);
  return localMidnight(p.y, p.m, p.d);
}

export function addLocalDays(dayStart: Date, days: number) {
  const p = localParts(new Date(dayStart.getTime() + 12 * 3600_000)); // mediodía: evita bordes
  return localMidnight(p.y, p.m, p.d + days);
}

// "2026-12-08" ↔ medianoche local
export function toDateInput(date: Date) {
  const p = localParts(date);
  return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}
export function fromDateInput(value: string | undefined): Date | null {
  const m = value?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? localMidnight(+m[1], +m[2], +m[3]) : null;
}

export function dayAndMonthStart(now = new Date()) {
  const p = localParts(now);
  return { startOfDay: localMidnight(p.y, p.m, p.d), startOfMonth: localMidnight(p.y, p.m, 1) };
}

/* ---------- Períodos para filtros ---------- */

export const PERIODS = {
  hoy: "Hoy",
  ayer: "Ayer",
  "7d": "Últimos 7 días",
  mes: "Este mes",
  "mes-pasado": "Mes pasado",
  rango: "Personalizado",
} as const;
export type PeriodKey = keyof typeof PERIODS;

// Devuelve [desde, hasta) en instantes UTC.
export function resolvePeriod(period: string | undefined, desde?: string, hasta?: string, now = new Date()) {
  const p = localParts(now);
  const today = localMidnight(p.y, p.m, p.d);
  const key = (period && period in PERIODS ? period : "hoy") as PeriodKey;
  switch (key) {
    case "ayer":
      return { key, from: addLocalDays(today, -1), to: today };
    case "7d":
      return { key, from: addLocalDays(today, -6), to: addLocalDays(today, 1) };
    case "mes":
      return { key, from: localMidnight(p.y, p.m, 1), to: addLocalDays(today, 1) };
    case "mes-pasado":
      return { key, from: localMidnight(p.y, p.m - 1, 1), to: localMidnight(p.y, p.m, 1) };
    case "rango": {
      const from = fromDateInput(desde) ?? today;
      const toDay = fromDateInput(hasta) ?? from;
      return { key, from, to: addLocalDays(toDay < from ? from : toDay, 1) };
    }
    default:
      return { key: "hoy" as PeriodKey, from: today, to: addLocalDays(today, 1) };
  }
}

// "1 ticket", "3 tickets"
export const plural = (n: number, one: string, many: string) => `${formatNumber(n)} ${n === 1 ? one : many}`;
