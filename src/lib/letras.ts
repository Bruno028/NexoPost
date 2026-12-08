// Monto en letras para el comprobante ("TOTAL EN LETRAS: GUARANÍES ...").
const UNIDADES = ["", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiuno", "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve"];
const DECENAS = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const CENTENAS = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"];

function menorMil(n: number): string {
  if (n === 0) return "";
  if (n === 100) return "cien";
  const c = Math.floor(n / 100);
  const r = n % 100;
  let txt = CENTENAS[c];
  if (r > 0) {
    const d = r < 30 ? UNIDADES[r] : DECENAS[Math.floor(r / 10)] + (r % 10 ? " y " + UNIDADES[r % 10] : "");
    txt = (txt ? txt + " " : "") + d;
  }
  return txt;
}

// "uno" se apocopa delante de "mil" y "millones": "veintiún mil", "un millón".
const apocope = (s: string) => s.replace(/veintiuno$/, "veintiún").replace(/uno$/, "un");

export function numeroALetras(valor: number): string {
  let n = Math.floor(Math.abs(valor));
  if (n === 0) return "cero";
  const partes: string[] = [];
  const milesDeMillones = Math.floor(n / 1_000_000_000);
  n %= 1_000_000_000;
  const millones = Math.floor(n / 1_000_000);
  n %= 1_000_000;
  const miles = Math.floor(n / 1000);
  const resto = n % 1000;
  if (milesDeMillones) partes.push(milesDeMillones === 1 ? "mil" : apocope(menorMil(milesDeMillones)) + " mil");
  if (millones) partes.push(millones === 1 ? "un millón" : apocope(menorMil(millones)) + " millones");
  else if (milesDeMillones) partes.push("millones");
  if (miles) partes.push(miles === 1 ? "mil" : apocope(menorMil(miles)) + " mil");
  if (resto) partes.push(menorMil(resto));
  return partes.join(" ");
}

export const guaraniesEnLetras = (n: number) => `Guaraníes ${numeroALetras(n)}`.toUpperCase();
