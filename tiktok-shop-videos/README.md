# Vídeos ilustrados para TikTok Shop

Genera vídeos verticales (1080x1920) con ilustraciones originales a partir de un archivo de texto.

## Crear un vídeo nuevo
1. Copia `videos/regalo-madre-lampara-luna.json` y cambia los textos (`*palabra*` = resaltada).
2. Ejecuta:
   ```
   node render.js videos/tu-archivo.json
   ```
3. En `salida/` tendrás el `.mp4` y un `.txt` con la descripción, los hashtags y el guion de voz.

## Al publicar
- Añade un sonido en tendencia desde la app de TikTok (o la voz de ElevenLabs con el guion del .txt).
- Activa "Contenido generado por IA".
- Añade el producto con el carrito.

Vista previa en el navegador: abre `plantillas/regalo.html?play`.
