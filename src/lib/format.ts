const money = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
const dateTime = new Intl.DateTimeFormat("es-ES", { dateStyle: "short", timeStyle: "short" });

export const formatMoney = (value: number | string | { toString(): string }) =>
  money.format(Number(value.toString()));

export const formatDate = (date: Date) => dateTime.format(date);
