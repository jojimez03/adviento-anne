# El adviento de Anne

Calendario de adviento web (PWA). Cada puerta se abre a las 7:00 (hora de Madrid), usando la hora del servidor para que cambiar la fecha del móvil no sirva.

## Añadir un día
1. Copia `plantilla.json` como `dias/NN.json` (con dos cifras: `dias/05.json`).
2. Deja solo los bloques que quieras, en el orden que quieras.
3. Las fotos van en `fotos/` (mejor `.jpg` de menos de 1 MB).
4. Commit + push. En 1 minuto está en GitHub Pages.

Solo se descargan los días ya desbloqueados, así que puedes dejar días preparados.

## Tipos de bloque
| Tipo | Qué hace |
|---|---|
| `texto` | Párrafo (`"estilo": "carta"` para letra de carta) |
| `imagen` | Foto con pie opcional |
| `cita` | Cita sorpresa: cuándo, dónde, ropa, pista |
| `spotify` / `youtube` | Canción o vídeo incrustado |
| `video` / `audio` | Vídeo o nota de voz subidos a `fotos/` |
| `enlace` | Botón a una web |
| `firma` | Firma a la derecha |
| `revelar` | Lista que se descubre toque a toque |
| `vale` | Vale canjeable (pide confirmación y abre WhatsApp) |
| `reto` | Reto del día con botón de respuesta por WhatsApp |
| `candado` | Pregunta; si acierta ve los `bloques` de dentro (sin tildes ni mayúsculas) |
| `sobre` | Sobre con sello que se abre y saca los `bloques` de dentro |
| `rasca` | Rasca y gana sobre una foto (`src`) o un texto |
| `comparar` | Entonces vs ahora con deslizador |
| `puzzle` | Puzzle 5×5 de intercambiar piezas (recorta la foto en cuadrado) |

WhatsApp: no lleva ningún número; abre WhatsApp con el mensaje escrito y ella elige el contacto.
Ojo: las respuestas del `candado` están en el JSON público.

## Probar
- Simular una fecha (solo funciona en localhost): `?fecha=2026-12-05T08:00:00+01:00`
- En local: `python3 -m http.server` y abre `http://localhost:8000`

## Publicar (GitHub Pages)
Settings → Pages → Source: *Deploy from a branch* → `main` / `root`.

## Instalar en el iPhone
Abrir el enlace en **Safari** → Compartir → *Añadir a pantalla de inicio*.
