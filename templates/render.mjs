import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execSync } from 'node:child_process';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const WIDTH = 1080;
const HEIGHT = 1920;
const FPS = 30;
const DURATION = Number(process.env.DURATION || 29.0);
const TOTAL_FRAMES = Math.round(DURATION * FPS);
const BROWSERS = 4;
const OUT_MP4 = process.env.OUT_MP4 || 'ultra-reel.mp4';
const AUDIO_WAV = process.env.AUDIO_WAV || 'audio_with_vo.wav';

function startServer(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const filePath = path.join(rootDir, urlPath === '/' ? 'index.html' : urlPath);
      if (!fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath);
      const mime = ext === '.html' ? 'text/html' : ext === '.js' ? 'application/javascript' : 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': mime });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

async function launchWorker(port) {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    protocolTimeout: 120000,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: WIDTH, height: HEIGHT, deviceScaleFactor: 1 });
  await page.goto(`http://127.0.0.1:${port}/index.html?clean=1`, { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => window.OPENER && window.OPENER.ready);
  return { browser, page };
}

async function main() {
  const rootDir = process.cwd();
  const framesDir = path.join(rootDir, 'frames');
  const snapsDir = path.join(rootDir, 'snaps');
  fs.mkdirSync(framesDir, { recursive: true });
  fs.mkdirSync(snapsDir, { recursive: true });

  const { server, port } = await startServer(rootDir);
  const workers = [];
  for (let i = 0; i < BROWSERS; i++) workers.push(await launchWorker(port));

  let nextFrame = 0;
  let done = 0;
  async function runWorker(w) {
    while (true) {
      const idx = nextFrame++;
      if (idx >= TOTAL_FRAMES) break;
      const t = idx / FPS;
      await w.page.evaluate(async (time) => {
        window.OPENER.seek(time);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      }, t);
      await w.page.screenshot({
        path: path.join(framesDir, `f${String(idx).padStart(5, '0')}.jpg`),
        type: 'jpeg',
        quality: 94,
        clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT },
      });
      done++;
      if (done % 60 === 0 || done === TOTAL_FRAMES) console.log(`Rendered ${done}/${TOTAL_FRAMES}`);
    }
  }
  await Promise.all(workers.map(runWorker));

  // Capture 9-frame contact sheet across key beats
  const snapTimes = [1.0, 3.2, 5.2, 8.0, 12.0, 14.5, 18.5, 22.8, 27.0];
  for (let i = 0; i < snapTimes.length; i++) {
    await workers[0].page.evaluate(async (time) => {
      window.OPENER.seek(time);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }, snapTimes[i]);
    await workers[0].page.screenshot({
      path: path.join(snapsDir, `s${i}.png`),
      clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT },
    });
  }

  for (const w of workers) await w.browser.close();
  server.close();

  execSync(
    `ffmpeg -y -i "${path.join(snapsDir, 's%d.png')}" -filter_complex "scale=360:640,tile=3x3" -frames:v 1 -update 1 "${path.join(rootDir, 'contact_sheet.png')}"`,
    { stdio: 'inherit' }
  );
  execSync(
    `ffmpeg -y -framerate ${FPS} -i "${path.join(framesDir, 'f%05d.jpg')}" -i "${path.join(rootDir, AUDIO_WAV)}" -c:v libx264 -preset medium -crf 17 -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart -shortest "${path.join(rootDir, OUT_MP4)}"`,
    { stdio: 'inherit' }
  );
  fs.rmSync(framesDir, { recursive: true, force: true });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
