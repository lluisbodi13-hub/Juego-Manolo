# Vídeos ilustrados para TikTok Shop

Genera vídeos verticales (1080x1920) con ilustraciones originales a partir de un archivo de texto.

## Crear un vídeo nuevo
1. Copia `videos/regalo-madre-lampara-luna.json` y cambia los textos de cada escena (`voz` = lo que se dice, `texto` = lo que sale en pantalla, `*palabra*` = resaltada).
   Escenas disponibles: mama-duda, descartes, mama-bocadillo, nieve, regalo, enciende, emocion, cta.
2. Genera la voz (OpenSpeaker, voz `vozId` del .json; por defecto "Esqueleto"):
   ```
   NODE_USE_ENV_PROXY=1 node voz.js videos/tu-archivo.json
   ```
   En el entorno de Claude la clave la pone el proxy. En tu ordenador, define antes `OPENSPEAKER_API_KEY`.
   Sin audio, el vídeo sale con tiempos estimados y solo efectos.
3. Ejecuta:
   ```
   node render.js videos/tu-archivo.json
   ```
4. En `salida/` tendrás el `.mp4` y un `.txt` con la descripción, los hashtags y el guion de voz.

## Al publicar
- Añade un sonido en tendencia desde la app de TikTok (o la voz de ElevenLabs con el guion del .txt).
- Activa "Contenido generado por IA".
- Añade el producto con el carrito.

Vista previa en el navegador: abre `plantillas/regalo.html?play`.
