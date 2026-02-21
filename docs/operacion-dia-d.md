# Operación (día D) — checklist rápido

## Antes (con calma)
1) Publica el **frontend** en HTTPS (Netlify/Vercel) para que el modo PWA/offline funcione perfecto.
2) En cada carpeta `frontend/mesas/mesaXX/`:
   - Reemplaza `voters.json` con el censo de esa mesa.
   - Verifica `config.json` (mesa_id / dispositivo_id / api_base_url).
3) Si tienes el escudo real:
   - Pon `escudo.png` en `frontend/mesas/shared/assets/escudo.png`
   - En cada `mesaXX/config.json`, cambia `ui.escudo_path` a `../shared/assets/escudo.png`
4) Instala la app en cada dispositivo (mesa01 en tablet 1, mesa02 en tablet 2, etc.).

## Instalación en cada dispositivo
1) Abre la URL de su mesa, por ejemplo: `/mesa01/`
2) Instala:
   - Android Chrome: menú ⋮ → **Instalar aplicación** (o “Add to Home screen”).
   - PC Chrome/Edge: botón “Instalar” en la barra.
3) Abre la app instalada y haz 1 prueba con el código `1001` (está de ejemplo). Luego borra ese código del censo real.

## Durante la votación
- Mantén la app abierta.
- Si quieres, pon los dispositivos en **modo avión** (la app sigue guardando local).
- Los jurados/profes deben vigilar que cada estudiante digite su código y confirme su nombre.

## Cierre
1) En cada mesa: botón **Admin** → PIN → **Cerrar mesa**.
2) Con internet disponible: **Admin** → **Sincronizar**.
3) Verifica el total en el endpoint del API:
   - `/status?election_id=2026`

## Plan B (respaldo)
- En Admin puedes usar **Exportar CSV** y guardar el archivo por mesa.
