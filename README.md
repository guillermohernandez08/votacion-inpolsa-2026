# Votación escolar INPOLSA 2026 (offline en tablets/PC + sincronización a Neon)

Este proyecto trae:
- **Frontend**: una webapp tipo PWA (una por mesa: mesa01…mesa12) con flujo: **Código → Personero → Contralor → Registrar voto**.
- **Offline-first**: guarda votos localmente en **IndexedDB**.
- **Admin**: con PIN (`inpolsa.2026`) para cerrar mesa, exportar CSV y sincronizar.
- **Backend API**: endpoint `/sync` que recibe lotes de votos y los guarda en Postgres (Neon).

---

## 1) Qué editar antes de usarlo

### A) En cada mesa (frontend/mesas/mesaXX/)
- `voters.json`: pega tu censo (código → nombre/curso).
- `config.json`: ajusta **mesa_id**, **dispositivo_id** y sobre todo:
  - `sync.api_base_url` (URL real de tu API en producción)

### B) Si quieres poner el escudo real
- Reemplaza `frontend/mesas/shared/assets/escudo-placeholder.svg` por tu imagen
  - O agrega `escudo.png` en esa misma carpeta
  - Luego cambia en `config.json` de cada mesa: `ui.escudo_path` a `../shared/assets/escudo.png`

---

## 2) Backend (API) – cómo levantarlo

### A) Crear tablas en Neon
1. Crea tu base de datos en Neon.
2. Ejecuta el SQL de `backend/api/schema.sql` (desde el panel de Neon o con psql).

### B) Configurar variables
En `backend/api/`:
- Copia `.env.example` a `.env`
- Pega tu `DATABASE_URL` de Neon.

### C) Ejecutar local
```bash
cd backend/api
npm install
npm run dev
```
API local: `http://localhost:3000`

---

## 3) Frontend – pruebas rápidas en PC (local)

En tu PC:
```bash
cd frontend/mesas
python -m http.server 8000
```
Abre: `http://localhost:8000/mesa01/`

> Nota: Para que el modo “PWA + Service Worker” funcione con todas las garantías, lo recomendado es publicar el frontend en **HTTPS** (Netlify/Vercel). En local en `localhost` funciona bien.

---

## 4) Publicar (recomendado) el frontend en HTTPS

**Opción simple (Netlify):**
- Sube la carpeta `frontend/mesas` como sitio estático.
- Quedarán URLs como:
  - `https://tu-sitio.netlify.app/mesa01/`
  - `https://tu-sitio.netlify.app/mesa12/`

Luego, en cada `mesaXX/config.json`, pon:
- `sync.api_base_url = "https://TU-API-REAL"`

---

## 5) Operación (día de elecciones)

Lee `docs/operacion-dia-d.md`.

---

## 6) Herramienta opcional: Excel → voters.json

```bash
python tools/excel_to_voters.py --in "tu_excel.xlsx" --out "voters.json" --curso-default "6A"
```

