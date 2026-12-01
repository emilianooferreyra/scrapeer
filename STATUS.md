# STATUS

**Última actualización:** 2026-12-01
**Fase actual:** 2 — el player como UI local (ADR-027); falta el GIF para cerrarla
**Nombre:** `scrapeer`

---

## v1.0 en una línea

Link de álbum o track de **MusicBrainz**, playlist de **ListenBrainz**, o playlist o video de **YouTube**, → tabla con las mismas columnas → CSV + JSONL, desde **UI local**, **CLI** y **MCP** (ADR-021, ADR-024, ADR-025). Open source, MIT.

## Hecho

- [x] Análisis del repo, la descripción y la transcripción del tutorial de Decodo
- [x] Diseño: ADR-001 a ADR-020
- [x] Producto redefinido: ADR-021 (link → tabla, Deezer + YouTube, UI local) y ADR-022 (solo vías oficiales, claves del usuario, sin TikTok ni Instagram)
- [x] Stack técnico: ADR-023
- [x] Términos y `robots.txt` de Deezer, Spotify, SoundCloud, YouTube y MusicBrainz: ADR-024 (Deezer sale, entra MusicBrainz, `robots.txt` según el tipo de acceso, `isrcs[]`)
- [x] ListenBrainz entra (playlists y escuchas) y Audius queda afuera: ADR-025
- [x] Términos de doce plataformas más: TheAudioDB, Discogs e iTunes entran después de v1.0; Tidal, Beatport y otras quedan afuera: ADR-026
- [x] Acceso de cada plataforma verificado el 2026-11-26 ([`docs/05-providers.md`](docs/05-providers.md#mapa-de-plataformas))
- [x] `git init -b main`
- [x] Esqueleto: Node 26, TypeScript 7.0.2, Oxlint 1.95 con reglas de tipos, Oxfmt, Vitest 5, tsdown; reglas de capas verificadas con archivos de prueba

## Fase 1 — cerrada (PR #5 a #8)

Transport, MusicBrainz `resolve` de release y recording, CLI `resolve <url>` a JSON y CSV en orden del álbum. `pnpm check` en verde.

## Fase 2 — el player (PR #9 a #11)

- [x] Capa de servicio compartida por la CLI y el player
- [x] El player escucha solo en `127.0.0.1`
- [x] Export CSV y JSON desde la página del álbum, con el mismo archivo y nombre que la CLI
- [x] Errores en la UI con la misma línea que la CLI
- [x] Rediseño: Inicio con portadas sugeridas, fondo de portadas, página del álbum, reproductor abajo, View Transitions
- [x] Prueba de punta a punta en un navegador real (2026-12-01): link escrito a mano → CSV en 1,7 s; 21 de 21 chequeos
- [ ] Alguien ajeno pega un link y baja el CSV en menos de 60 s; se graba el GIF (lo hace Emi)

## Fase 3 — en curso (PR #14 y #15)

- [x] Y1: YouTube `resolve` de video con la clave del usuario; puerta de términos aplicada en la CLI y el player (MusicBrainz abierta, YouTube cerrada)
- [x] Y2: YouTube `resolve` de playlist, primera página (hasta 50) con `nextCursor`; privados y borrados como `unavailable` con `title: null`; álbumes de YouTube Music como `album`
- [ ] Y3: seguir el cursor (páginas siguientes)
- [ ] Y4: budget de cuota diaria → `budget_exceeded`
- [ ] Y5: ListenBrainz `resolve` de playlist con `plays`
- [ ] Y6: decidir si las filas de MusicBrainz suman escuchas de ListenBrainz (decisión de Emi)
- [ ] Y7: vencimiento a 30 días de los datos de YouTube
- [ ] Y8: congelar `schemaVersion: 1`

## Próximo

1. **Y3:** seguir el cursor de una playlist de YouTube

## Pendientes que no son código

| Pendiente                                              | Necesario para    |
| ------------------------------------------------------ | ----------------- |
| Reintentar `robots.txt` de SoundCloud (dio 429)        | Después de v1.0   |
| Escribir a 1001Tracklists para pedir acceso            | Después de v1.0   |
| Registrar scrapeer en el nivel sin costo de MetaBrainz | Fase 3            |
| Verificar que `scrapeer` esté libre en npm             | Antes de publicar |
| Crear una API key de YouTube para probar               | Fase 3            |
| Grabar el GIF de la Fase 2                             | Cerrar la Fase 2  |

## Bloqueos

Ninguno.

## Notas para la próxima sesión

- El schema **no** está congelado: se congela al cerrar la Fase 3, con YouTube. Cambio en Y2: `Track.title` ahora admite `null`.
- Cambiar arquitectura exige un ADR nuevo.
- No construir nada marcado v2.
