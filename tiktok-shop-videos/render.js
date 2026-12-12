// Uso: node render.js videos/mi-video.json [salida.mp4]
// Genera un vídeo vertical 1080x1920 a 30 fps y un .txt con la descripción, hashtags y guion de voz.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

(async () => {
  const cfgPath = process.argv[2];
  if (!cfgPath) { console.error('Uso: node render.js videos/mi-video.json [salida.mp4]'); process.exit(1); }
  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  const base = path.basename(cfgPath, '.json');
  const outDir = path.join(__dirname, 'salida');
  fs.mkdirSync(outDir, { recursive: true });
  const out = process.argv[3] || path.join(outDir, base + '.mp4');
  const fps = 30;

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2 });
  await page.addInitScript(c => { window.CONFIG = c; }, cfg);
  await page.goto('file://' + path.join(__dirname, 'plantillas', (cfg.plantilla || 'regalo') + '.html'));
  await page.evaluate(() => document.fonts.ready);
  const dur = await page.evaluate(() => window.DURACION);
  const frames = Math.round(dur * fps);

  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error',
    '-f', 'image2pipe', '-framerate', String(fps), '-i', '-',
    '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-shortest', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });

  for (let i = 0; i < frames; i++) {
    await page.evaluate(t => window.seek(t), i / fps);
    const buf = await page.screenshot({ type: 'jpeg', quality: 93 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 60 === 0) process.stdout.write(`\r${Math.round(i / frames * 100)}%`);
  }
  ff.stdin.end();
  await new Promise((res, rej) => ff.on('close', c => c === 0 ? res() : rej(new Error('ffmpeg ' + c))));
  await browser.close();

  const txt = [
    'DESCRIPCIÓN:', cfg.descripcion + ' ' + (cfg.hashtags || []).join(' '), '',
    'GUION PARA LA VOZ (ElevenLabs):', cfg.voz || '', '',
    'AL PUBLICAR: activa "Contenido generado por IA" y añade el producto desde el carrito.'
  ].join('\n');
  fs.writeFileSync(out.replace(/\.mp4$/, '.txt'), txt);
  console.log('\rListo: ' + out);
})();
