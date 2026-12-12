// Uso: node render.js videos/mi-video.json
// Crea en salida/ un vídeo vertical 1080x1920 (30 fps) con voz, efectos y música opcional,
// y un .txt con la descripción, los hashtags y el guion para generar la voz.
//
// Voz: genera el audio con el texto de "GUION" y guárdalo donde diga "audio" en el .json.
// Si existe, el vídeo dura lo que dure la voz y cada escena cambia en las pausas entre frases.
const { chromium } = require('playwright');
const { spawn, spawnSync, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const FPS = 30;
const SFX = { // efectos sintetizados: [duración, expresión]
  whoosh:   [0.35, '(random(0)*2-1)*sin(PI*t/0.35)*0.22'],
  pop:      [0.15, 'sin(2*PI*(300+2500*t)*t)*exp(-25*t)*0.35'],
  golpe:    [0.30, '(sin(2*PI*80*t)*0.8+(random(0)*2-1)*0.4*exp(-30*t))*exp(-12*t)*0.6'],
  brillo:   [1.20, '(sin(2*PI*1568*t)+0.6*sin(2*PI*2093*t)+0.4*sin(2*PI*2637*t))*exp(-3.5*t)*0.12'],
  click:    [0.06, 'sin(2*PI*1800*t)*exp(-90*t)*0.45'],
  campanas: [1.60, '(sin(2*PI*1318*t)*exp(-3*t)+gte(t,0.15)*sin(2*PI*1568*(t-0.15))*exp(-3*(t-0.15))+gte(t,0.3)*sin(2*PI*2093*(t-0.3))*exp(-3*(t-0.3)))*0.12'],
  caja:     [0.90, 'gte(t,0.08)*(sin(2*PI*2637*t)+sin(2*PI*3520*t))*exp(-5*t)*0.1+(random(0)*2-1)*exp(-60*t)*0.3'],
};

const dur = f => parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString());
function silencios(f) {
  const r = spawnSync('ffmpeg', ['-i', f, '-af', 'silencedetect=noise=-35dB:d=0.18', '-f', 'null', '-'], { encoding: 'utf8' });
  const out = [], re = /silence_start: ([\d.]+)[\s\S]*?silence_end: ([\d.]+)/g; let m;
  while ((m = re.exec(r.stderr))) out.push({ a: +m[1], b: +m[2], mid: (+m[1] + +m[2]) / 2 });
  return out;
}
// Reparte las escenas según la longitud de cada frase y las ajusta a las pausas reales de la voz.
function tiempos(escenas, audio) {
  const lens = escenas.map(e => (e.voz || e.texto).length);
  if (!audio) { const t = [0]; lens.forEach(l => t.push(t[t.length - 1] + Math.max(1.6, l / 15 + 0.35))); return t; }
  const D = dur(audio), sil = silencios(audio), total = lens.reduce((a, b) => a + b, 0);
  const t = [0]; let acc = 0;
  for (let k = 0; k < lens.length - 1; k++) {
    acc += lens[k]; const est = D * acc / total;
    // Entre frases la pausa es más larga que dentro de una frase: se premian las pausas largas.
    const nota = s => Math.abs(s.mid - est) - 4 * (s.b - s.a);
    const cand = sil.filter(s => s.mid > t[k] + 0.8 && Math.abs(s.mid - est) < 2.0 && s.mid < D - 0.5)
                    .sort((x, y) => nota(x) - nota(y))[0];
    t.push(cand ? cand.b - 0.08 : Math.max(est, t[k] + 0.8));
  }
  t.push(D + 0.6);
  return t;
}

(async () => {
  const cfgPath = process.argv[2];
  if (!cfgPath) { console.error('Uso: node render.js videos/mi-video.json'); process.exit(1); }
  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  const rel = p => p ? path.resolve(path.dirname(cfgPath), p) : null;
  const audio = rel(cfg.audio) && fs.existsSync(rel(cfg.audio)) ? rel(cfg.audio) : null;
  const musica = rel(cfg.musica) && fs.existsSync(rel(cfg.musica)) ? rel(cfg.musica) : null;
  console.log(audio ? 'Voz: ' + audio : 'Sin voz todavía: tiempos estimados (pon el audio en ' + (cfg.audio || '"audio"') + ')');

  const base = path.basename(cfgPath, '.json');
  const outDir = path.join(__dirname, 'salida'); fs.mkdirSync(outDir, { recursive: true });
  const out = path.join(outDir, base + '.mp4'), tmp = path.join(outDir, base + '.mudo.mp4');
  cfg.tiempos = tiempos(cfg.escenas, audio);

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2 });
  await page.addInitScript(c => { window.CONFIG = c; }, cfg);
  await page.goto('file://' + path.join(__dirname, 'plantillas', (cfg.plantilla || 'historia') + '.html'));
  await page.evaluate(() => document.fonts.ready);
  const D = await page.evaluate(() => window.DURACION);
  const events = await page.evaluate(() => window.EVENTS);

  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', tmp], { stdio: ['pipe', 'inherit', 'inherit'] });
  const frames = Math.round(D * FPS);
  for (let i = 0; i < frames; i++) {
    await page.evaluate(t => window.seek(t), i / FPS);
    const buf = await page.screenshot({ type: 'jpeg', quality: 93 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 30 === 0) process.stdout.write(`\rVídeo ${Math.round(i / frames * 100)}%`);
  }
  ff.stdin.end();
  await new Promise((res, rej) => ff.on('close', c => c === 0 ? res() : rej(new Error('ffmpeg ' + c))));
  await browser.close();

  // ---- audio: voz + música + efectos ----
  const args = ['-y', '-loglevel', 'error', '-i', tmp];
  const parts = [], mix = [];
  let n = 1;
  if (audio) { args.push('-i', audio); parts.push(`[${n}:a]aformat=sample_rates=44100:channel_layouts=mono,volume=1.0[voz]`); mix.push('[voz]'); n++; }
  if (musica) { args.push('-stream_loop', '-1', '-i', musica); parts.push(`[${n}:a]aformat=sample_rates=44100:channel_layouts=mono,volume=${cfg.volumenMusica ?? 0.12}[mus]`); mix.push('[mus]'); n++; }
  const sfxVol = audio ? 0.6 : 1;
  events.forEach(([t, k], i) => {
    const s = SFX[k]; if (!s) return;
    const ms = Math.max(0, Math.round(t * 1000));
    parts.push(`aevalsrc=exprs='${s[1]}':s=44100:d=${s[0]},volume=${sfxVol},adelay=${ms}:all=1[e${i}]`); mix.push(`[e${i}]`);
  });
  parts.push(`${mix.join('')}amix=inputs=${mix.length}:normalize=0:duration=longest,alimiter=limit=0.95,apad,atrim=0:${D.toFixed(3)},aformat=channel_layouts=stereo[a]`);
  args.push('-filter_complex', parts.join(';'), '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-t', D.toFixed(3), '-movflags', '+faststart', out);
  execFileSync('ffmpeg', args, { stdio: 'inherit' });
  fs.unlinkSync(tmp);

  const guion = cfg.escenas.map(e => e.voz || e.texto.replace(/\*/g, '')).join('\n');
  fs.writeFileSync(out.replace(/\.mp4$/, '.txt'), [
    'DESCRIPCIÓN:', (cfg.descripcion || '') + ' ' + (cfg.hashtags || []).join(' '), '',
    'GUION PARA LA VOZ (una frase por línea; deja una pausa corta entre frases):', guion, '',
    'Guarda el audio en: ' + (cfg.audio || '(pon la ruta en "audio")'), '',
    'AL PUBLICAR: activa "Contenido generado por IA" y añade el producto desde el carrito.'
  ].join('\n'));
  console.log(`\rListo (${D.toFixed(1)} s): ${out}`);
})();
