# NexoPost

Inventario y punto de venta para comercios y locales, conectado a una base de datos PostgreSQL.

**Tecnologías:** Next.js 16 (App Router, Server Actions) · Prisma 7 · PostgreSQL · Tailwind CSS 4 · Zod

## Funciones

- **Resumen:** ventas del día y del mes, valor del inventario, alertas de stock bajo, últimas ventas.
- **Nueva venta (TPV):** búsqueda o escaneo de código de barras (escanear + Enter), carrito, efectivo/tarjeta/transferencia y cálculo del cambio. La venta descuenta stock dentro de una transacción y se rechaza si no hay unidades suficientes, aunque haya dos cajas vendiendo a la vez.
- **Productos:** alta, edición, activar/desactivar, margen, búsqueda por nombre o SKU.
- **Movimientos de stock:** entradas, salidas (mermas) y ajustes por recuento, con historial por producto.
- **Categorías.**

## Puesta en marcha (local)

Requisitos: Node.js 20.19+ y PostgreSQL.

```bash
npm install
cp .env.example .env          # y edita DATABASE_URL
npm run db:migrate            # crea las tablas
npm run db:seed               # (opcional) datos de ejemplo
npm run dev                   # http://localhost:3000
```

Otros comandos: `npm run db:studio` (explorador visual de la base de datos), `npm run build`, `npm start`.

## Base de datos en la web

Cualquier PostgreSQL alojado sirve; solo cambia la URL de conexión.

### Opción A: Neon (recomendada, plan gratuito)
1. Crea una cuenta en https://neon.com y un proyecto.
2. En **Connect**, copia la cadena *pooled* (host con `-pooler`) en `DATABASE_URL` y la *direct* en `DIRECT_URL`.

### Opción B: Supabase
1. Crea un proyecto en https://supabase.com.
2. En **Connect → ORMs → Prisma**, copia la URL del *Transaction pooler* (puerto 6543) en `DATABASE_URL` y la *Direct / Session* (puerto 5432) en `DIRECT_URL`.

Después aplica las tablas en la base de datos remota:

```bash
npm run db:deploy
npm run db:seed     # opcional
```

## Publicar la app (Vercel)

1. Sube el proyecto a GitHub.
2. Importa el repositorio en https://vercel.com.
3. En **Settings → Environment Variables** añade `DATABASE_URL` (y `DIRECT_URL`).
4. Despliega. Cada vez que cambies `prisma/schema.prisma`: `npm run db:migrate` en local y `npm run db:deploy` contra producción.

## Estructura

```
prisma/schema.prisma        Modelos: Category, Product, Sale, SaleItem, StockMovement
prisma/seed.ts              Datos de ejemplo
src/lib/prisma.ts           Conexión a la base de datos
src/lib/actions.ts          Lógica de negocio (Server Actions)
src/app/                    Pantallas
src/components/             Formularios, menú y TPV
```

## Próximos pasos sugeridos

- Inicio de sesión y roles (cajero / administrador), por ejemplo con Auth.js o Supabase Auth.
- Impresión de tickets, devoluciones y cierre de caja.
- Varios locales/almacenes y proveedores.
