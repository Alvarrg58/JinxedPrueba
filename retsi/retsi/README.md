# Retsi · v0.5

Nuestro juego, inspirado en Jinxed: sale una consigna («Nombra un bioma de Minecraft») y todos los jugadores escriben a la vez todas las respuestas que se les ocurran. Cuanto más rara la respuesta, más puntos. Si dos personas ponen la misma, **¡Jinx!**, y se reparten los puntos.

- 8 categorías (Minecraft, Star Wars, Anime, Videojuegos, Superhéroes, Geografía, Historia y Videojuegos RTS), 303 consignas y 28.212 respuestas con 5 rarezas (Común 1000 · Poco común 2000 · Rara 3000 · Épica 5000 · Primordial 8000).
- El anfitrión elige una o varias categorías; las rondas se reparten entre ellas por turnos.
- Salas privadas con código de 5 letras y enlace de invitación, hasta 20 jugadores.
- Se aceptan tildes, mayúsculas, plurales, alias y erratas de una letra. Las respuestas inválidas no restan.
- Mejor jugada: la respuesta única más valiosa de la ronda suma +500.
- «¡Ya terminé!»: si todos lo pulsan, la ronda acaba antes.
- Podio final con premios: mejor respuesta, más respuestas únicas, más veces Jinxed y más respuestas válidas.
- Si se te cae la conexión, vuelves a la partida con tus puntos (90 s de margen).
- Avatares de cuerpo completo, estilo chibi friki y totalmente personalizables: 12 tonos de piel (también orco, alienígena, androide…), 10 peinados, 10 ojos, 9 bocas, 11 extras para la cara, 6 orejas, 12 cascos y sombreros, 10 trajes, 6 piernas, 5 calzados, 7 cosas a la espalda, 12 objetos y 7 mascotas, con colores de pelo, principal y de acento. Todo son diseños propios dibujados en SVG (`public/avatar.js`), sin personajes con derechos de autor. Se ven en la sala, en la ronda, en los resultados y en el podio.
- Durante la partida, a la derecha está Oscar posando. En ordenadores con tarjeta gráfica sale en 3D (se puede girar arrastrando y, si le haces clic, da una vuelta); en móviles y equipos sin aceleración gráfica sale una imagen ya renderizada que se balancea, para no gastar batería. No influye en la partida.
- Botón «Salir» en la cabecera en cualquier momento (con confirmación si hay partida en marcha). El logo también vuelve al inicio.
- Sonidos y animaciones: teclado mecánico al escribir, acordes que crecen con la rareza y con el combo de aciertos seguidos, «boing» de Jinx, cuenta atrás, reloj en los últimos segundos, fanfarria y confeti en el podio, racha «en llamas», anuncios al llegar a 5, 10, 15… respuestas, latido y viñeta roja en los últimos segundos, onda expansiva al empezar cada ronda y flechas cuando subes o bajas en la clasificación. Botón de silencio y volumen arriba a la derecha.

## Cómo está hecho

| Parte | Qué es |
|---|---|
| `server/index.js` | Servidor HTTP de Node que sirve la web y el WebSocket del juego en `/ws`. |
| `server/game.js` | Salas, rondas, puntuación, Jinx, mejor jugada y podio. El servidor manda en todo: el tiempo, las fases y los puntos. |
| `server/bank.js` | Carga el banco y comprueba si una respuesta vale (normaliza el texto, acepta plurales, alias y erratas). |
| `server/moderation.js` + `blocklist.txt` | Filtro de apodos. Añadid palabras a `blocklist.txt` cuando haga falta. |
| `public/` | El cliente: HTML, CSS y JavaScript sin frameworks. `sfx.js` sintetiza todos los sonidos con Web Audio (no hay archivos de audio) y `fx.js` hace las partículas, el confeti y las transiciones. |
| `data/bank.json` | El banco de respuestas. **Solo lo lee el servidor**; el navegador nunca lo recibe, así que no se puede hacer trampa mirando el código. |
| `tools/export_bank.py` | Convierte el Excel de la hoja «Banco de respuestas» en `data/bank.json`. |
| `public/models/oscar.glb` + `client-src/oscar3d.js` | El modelo 3D de Oscar (exportado del .blend) y el visor hecho con three.js. Si cambias el visor, regenera `public/oscar3d.bundle.js` con `npm run build:oscar`. Para cambiar el modelo, exporta otro .glb desde Blender con el mismo nombre. |
| `test/simulate.js` | Prueba automática: juega una partida con 3 bots y comprueba puntos, Jinx, mejor jugada y reconexión. |

Única dependencia para el servidor: la librería `ws` (three.js y esbuild solo hacen falta para regenerar el visor 3D). Hace falta Node 20 o superior.

## Jugar en local

```bash
npm install
npm start          # http://localhost:3000
```

Para probar con varios jugadores, abre la web en varias pestañas o en el móvil (en la misma wifi, con la IP del ordenador: `http://192.168.x.x:3000`).

`npm run dev` reinicia el servidor solo cada vez que guardas un archivo. `npm test` ejecuta la partida simulada.

## Publicarlo gratis en Render (fase 1)

1. Sube esta carpeta a un repositorio de GitHub (puede ser privado).
2. Entra en [render.com](https://render.com) con tu cuenta de GitHub.
3. **New → Blueprint**, elige el repositorio y acepta. Render lee `render.yaml` y crea el servicio web gratuito.
   - Alternativa manual: **New → Web Service**, runtime Node, build `npm install`, start `npm start`, plan Free, health check `/healthz`.
4. En un par de minutos tendrás una dirección del tipo `https://retsi.onrender.com` (si el servicio ya existía con otro nombre, la dirección no cambia). Pasadla al grupo y a jugar.

Cada vez que hagáis `git push`, Render vuelve a desplegar solo.

**Ojo con el plan gratuito:** si nadie entra en 15 minutos, el servidor se duerme y la primera visita tarda alrededor de un minuto en despertarlo. Abrid la web un rato antes de quedar. Las salas viven en memoria, así que al reiniciarse el servidor (por un despliegue o al dormirse) se pierden las partidas en curso.

## Actualizar el banco de respuestas

1. En la hoja «Banco de respuestas — Nuestro Jinxed», descargadla como Excel (.xlsx).
2. Ejecutad:
   ```bash
   pip install openpyxl
   python3 tools/export_bank.py ~/Descargas/banco.xlsx
   ```
   Respetad el formato de la hoja: una fila «Consigna N: texto», la cabecera Respuesta | Rareza | Alias y las respuestas; los alias van separados por «; ».
3. `npm test` para comprobar que todo se reconoce, y `git push`.

## Rendimiento

- El servidor lee y comprime (Brotli y gzip) todos los archivos de `public/` al arrancar, los sirve desde memoria y responde 304 con ETag si el navegador ya los tiene.
- El estado de la sala se serializa una sola vez por envío y, durante la ronda, los avisos de «X lleva N respuestas» se agrupan en un envío cada 60 ms.
- En el navegador, los avatares dibujados se guardan en caché, las listas de jugadores solo se repintan si cambian, las animaciones usan transformaciones (sin recalcular el diseño) y hay un tope de partículas a la vez.
- El visor 3D va a 30 fps, solo se descarga si el dispositivo tiene GPU y pantalla grande, y se para cuando no se ve.

## Protocolo del WebSocket

Mensajes JSON con un campo `t`.

**Cliente → servidor:** `create_room {name, avatar}` · `join_room {code, name, avatar}` o `{code, playerId, token}` para reconectar · `update_settings {categories: [ids], rounds, roundTime}` · `start_match` · `submit_answer {text, cid}` · `mark_done` · `next_round` · `kick_player {playerId}` · `update_avatar {avatar}` · `play_again` · `leave` · `ping`.

**Servidor → cliente:** `welcome {code, playerId, token}` · `room_state` (estado completo y personalizado para cada jugador) · `answer_feedback {cid, status: valid | invalid | repeated | late | limit}` · `error {msg}` · `kicked` · `pong`.

Las acciones del anfitrión (ajustes, empezar, siguiente ronda, expulsar, jugar otra vez) se comprueban en el servidor. Si el anfitrión se va, el puesto pasa al siguiente jugador conectado.

## Fase 2: migrar a Cloudflare

Cuando esto funcione bien con el grupo, el plan es pasarlo a **Cloudflare Workers + Durable Objects** (también gratis, sin servidor que se duerma):

- Cada sala pasa a ser un Durable Object. La clase `Room` de `server/game.js` se traslada casi tal cual; cambian los temporizadores (`setTimeout` → alarmas del Durable Object) y el envío de mensajes (WebSocket Hibernation API).
- El banco se puede incluir en el Worker o guardar en KV/R2 (pesa unos 1,2 MB).
- `public/` se sirve con Workers Static Assets. El cliente no cambia, salvo la dirección del WebSocket si fuese distinta.

## Siguientes ideas

- Salas públicas y emparejamiento rápido.
- Sonidos y animaciones al revelar.
- Modo «solo» contra el reloj.
