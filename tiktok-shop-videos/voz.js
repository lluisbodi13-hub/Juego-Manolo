// Uso: node voz.js videos/mi-video.json
// Genera la voz del vídeo con OpenSpeaker (api.ai33.pro) y la guarda en la ruta "audio" del .json.
// La clave la pone el proxy del entorno; fuera de él, define OPENSPEAKER_API_KEY.
const fs = require('fs');
const path = require('path');

const API = 'https://api.ai33.pro';
const KEY = process.env.OPENSPEAKER_API_KEY || 'proxy-injected';
const VOZ_POR_DEFECTO = 'fishaudio_53042fcee6b84e138e72db017d9e50a6'; // "Esqueleto"
const espera = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const cfgPath = process.argv[2];
  if (!cfgPath) { console.error('Uso: node voz.js videos/mi-video.json'); process.exit(1); }
  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  const salida = path.resolve(path.dirname(cfgPath), cfg.audio || ('../audio/' + path.basename(cfgPath, '.json') + '.mp3'));
  const texto = cfg.escenas.map(e => (e.voz || e.texto.replace(/\*/g, '')).trim()).join('\n\n');

  const form = new FormData();
  form.append('text', texto);
  form.append('voice_id', cfg.vozId || VOZ_POR_DEFECTO);
  form.append('speed', String(cfg.velocidadVoz || 1));
  const r = await (await fetch(API + '/v3/text-to-speech', { method: 'POST', headers: { 'xi-api-key': KEY }, body: form })).json();
  if (!r.task_id) throw new Error('OpenSpeaker no aceptó la petición: ' + JSON.stringify(r));
  console.log('Generando voz...');

  for (let i = 0; i < 100; i++) {
    await espera(3000);
    const t = await (await fetch(API + '/v1/task/' + r.task_id, { headers: { 'xi-api-key': KEY } })).json();
    if (t.status === 'error') throw new Error('Error de OpenSpeaker: ' + t.error_message);
    if (t.status === 'done') {
      const url = (t.metadata && t.metadata.audio_url) || t.output_uri;
      const audio = Buffer.from(await (await fetch(url)).arrayBuffer());
      fs.mkdirSync(path.dirname(salida), { recursive: true });
      fs.writeFileSync(salida, audio);
      console.log('Voz guardada: ' + salida);
      return;
    }
  }
  throw new Error('La voz tarda demasiado; prueba otra vez.');
})().catch(e => { console.error(e.message); process.exit(1); });
