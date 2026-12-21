import { installTouchControls } from './touch-controls.js';
import { compileShaders } from './shaders.js';
import { buildScenery } from './scenery.js';
import { sites, radii, wormVisible, wormAt } from './sandworm.js';
import { createAssist } from './avoidance.js';

// Vertex ranges and local pivots in the packed aircraft mesh.
const parts = [
  {"name": "Airframe", "start": 0, "count": 139986, "pivot": [0, 0, 0], "fold": 0},
  {"name": "Gear -1 -2.8", "start": 139986, "count": 2568, "pivot": [-1.14, 1.76, -2.8], "fold": 0},
  {"name": "Gear -1 1.78", "start": 142554, "count": 2568, "pivot": [-1.14, 1.76, 1.78], "fold": 0},
  {"name": "Gear 1 -2.8", "start": 145122, "count": 2568, "pivot": [1.14, 1.76, -2.8], "fold": 0},
  {"name": "Gear 1 1.78", "start": 147690, "count": 2568, "pivot": [1.14, 1.76, 1.78], "fold": 0},
  {"name": "Port upper forward", "start": 150258, "count": 1824, "pivot": [-2.26, 3.8, 0.92], "fold": -1.26},
  {"name": "Port upper aft", "start": 152082, "count": 1824, "pivot": [-1.91, 3.8, -1.02], "fold": -1.43},
  {"name": "Port lower forward", "start": 153906, "count": 1824, "pivot": [-2.31, 2.51, 0.5], "fold": -1.26},
  {"name": "Port lower aft", "start": 155730, "count": 1824, "pivot": [-1.95, 2.51, -1.47], "fold": -1.43},
  {"name": "Starboard upper forward", "start": 157554, "count": 1824, "pivot": [2.26, 3.8, 0.92], "fold": 1.26},
  {"name": "Starboard upper aft", "start": 159378, "count": 1824, "pivot": [1.91, 3.8, -1.02], "fold": 1.43},
  {"name": "Starboard lower forward", "start": 161202, "count": 1824, "pivot": [2.31, 2.51, 0.5], "fold": 1.26},
  {"name": "Starboard lower aft", "start": 163026, "count": 1824, "pivot": [1.95, 2.51, -1.47], "fold": 1.43},
  {"name": "Control yoke", "start": 164850, "count": 7164, "pivot": [0.564, 1.742, 3.16], "fold": 0},
  {"name": "Field", "start": 172014, "count": 15720, "pivot": [0, 0, 0], "fold": 0}
];

async function loadBytes(name) {
  const response = await fetch(new URL(`../assets/${name}.bin`, import.meta.url));
  if (!response.ok) throw new Error(`Could not load ${name}: ${response.status}`);
  return response.arrayBuffer();
}
const $ = id => document.getElementById(id);
async function launch() {
  const canvas = $('world'), gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl)
    throw Error('This build requires WebGL 2. Enable hardware acceleration and reopen it.');
  const [geometry, terrain] = await Promise.all([loadBytes('craft'), loadBytes('terrain')]);
  const { sky, land, shadow, ship, dust, bodies, cloud } = compileShaders(gl);
  const heights = new Uint8Array(terrain);

  function texture(unit, format, w, h, type, data, repeat = false) {
    let tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, format, w, h, 0, type, type === gl.DEPTH_COMPONENT ? gl.UNSIGNED_INT : gl.UNSIGNED_BYTE, data);
    for (let a of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, a, gl.LINEAR);
    if (!repeat)
      for (let a of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D, a, gl.CLAMP_TO_EDGE);
    return tex;
  }
  texture(0, gl.RGBA8, 2048, 2048, gl.RGBA, heights);
  for (let a of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, a, gl.MIRRORED_REPEAT);
  const grain = new Uint8Array(512 * 512);
  for (let i = 0; i < grain.length; i++)
    grain[i] = Math.floor(Math.random() * 256);
  texture(1, gl.R8, 512, 512, gl.RED, grain, true);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const depth = texture(2, gl.DEPTH_COMPONENT24, 2048, 2048, gl.DEPTH_COMPONENT, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
    throw Error("Shadow framebuffer unavailable");
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const fieldDepth = texture(4, gl.DEPTH_COMPONENT24, 2048, 2048, gl.DEPTH_COMPONENT, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  const staticFbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, staticFbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, fieldDepth, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  let needsField = true;
  const mark = document.createElement('canvas');
  mark.width = 512;
  mark.height = 224;
  const ink = mark.getContext('2d');
  ink.fillStyle = '#cfb88e';
  ink.font = 'bold 142px monospace';
  ink.fillText('07', 16, 143);
  ink.font = 'bold 36px monospace';
  ink.fillText('LIFT DRIVE', 230, 86);
  ink.fillText('KEEP CLEAR', 230, 133);
  ink.fillRect(24, 164, 432, 6);
  for (let j = 0; j < 18; j++) {
    ink.save();
    ink.translate(35 + j * 24, 184);
    ink.rotate(.43);
    ink.fillRect(0, 0, 12, 23);
    ink.restore();
  }
  texture(6, gl.RGBA8, 512, 224, gl.RGBA, null);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, mark);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const dial = document.createElement('canvas');
  dial.width = dial.height = 512;
  const meter = dial.getContext('2d');
  texture(5, gl.RGBA8, 512, 512, gl.RGBA, null);

  function paintDial() {
    const c = meter;
    c.save();
    c.translate(256, 256);
    c.fillStyle = '#18191a';
    c.fillRect(-256, -256, 512, 512);
    c.lineWidth = 3;
    c.strokeStyle = '#716e5d';
    c.beginPath();
    c.arc(0, 0, 238, 0, 2 * PI);
    c.stroke();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let i = 0; i <= 60; i++) {
      let a = -2.42 + 4.84 * i / 60;
      c.save();
      c.rotate(a);
      c.fillStyle = i > 54 ? '#cb6228' : '#eee7cd';
      c.fillRect(-2, -224, i % 5 ? 3 : 6, i % 5 ? 15 : 33);
      c.restore();
      if (i % 5 === 0) {
        c.fillStyle = '#e7dabd';
        c.font = 'bold 29px monospace';
        c.fillText(i * 6, 160 * sin(a), -160 * cos(a));
      }
    }
    c.font = 'bold 22px monospace';
    c.fillStyle = '#aaa489';
    c.fillText('KM/H', 0, -77);
    c.fillStyle = '#080908';
    c.fillRect(-52, 56, 104, 42);
    c.fillStyle = '#ebd5ac';
    c.font = 'bold 37px monospace';
    c.fillText(String(Math.round(speed * 3.6)).padStart(3, '0'), 0, 79);
    c.rotate(-2.42 + speed * .0484);
    c.beginPath();
    c.moveTo(-9, 44);
    c.lineTo(0, -194);
    c.lineTo(9, 44);
    c.fillStyle = '#f29a59';
    c.fill();
    c.fillStyle = '#767368';
    c.beginPath();
    c.arc(0, 0, 16, 0, PI * 2);
    c.fill();
    c.restore();
    gl.activeTexture(gl.TEXTURE5);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, dial);
  }
  const panel = document.createElement('canvas');
  panel.width = 512;
  panel.height = 256;
  const ctx = panel.getContext('2d');
  texture(3, gl.RGBA8, 512, 256, gl.RGBA, null);
  let lastDisplay = '';

  function display() {
    const numbers = [Math.round(alt + clearance), Math.round(speed * 3.6), Math.round((-yaw * 180 / Math.PI % 360 + 360) % 360) % 360];
    const range = Math.round(Math.hypot(x, z)), bearing = (Math.round(Math.atan2(x, -z) * 180 / Math.PI) + 360) % 360;
    const home = range > 95 ? '\nFIELD ' + String(bearing).padStart(3, '0') + '° / ' + (range / 1000).toFixed(2) + ' KM' : '';
    const vs = Math.round(climb);
    const key = [home, ...numbers, Math.round(power * 10), dive ? vs : 0, !!dive, !!dive?.arc, !!landing, motorMode].join('/');
    if (key === lastDisplay)
      return;
    lastDisplay = key;
    paintDial();
    ctx.fillStyle = '#020704';
    ctx.fillRect(0, 0, 512, 256);
    ctx.save();
    ctx.translate(512, 0);
    ctx.scale(-1, 1);
    ctx.fillStyle = '#5b806d';
    ctx.font = 'bold 25px monospace';
    ctx.fillText('AGL   M', 30, 48);
    ctx.fillText('SPD  KM/H', 265, 48);
    ctx.fillStyle = '#94cf9b';
    ctx.font = 'bold 73px monospace';
    ctx.fillText(numbers[0], 30, 134);
    ctx.fillText(numbers[1], 265, 134);
    ctx.fillRect(30, 160, 450, 2);
    ctx.font = 'bold 36px monospace';
    if (dive) {
      ctx.fillStyle = '#e39442';
      ctx.fillText(dive.arc ? 'PULL OUT' : 'DIVE', 30, 220);
      ctx.fillText(vs + ' M/S', 270, 220);
    }
    else {
      ctx.fillText(landing ? 'LANDING' : motorMode === 'stop' ? 'STOPPING' : 'HDG  ' + String(numbers[2]).padStart(3, '0') + '°', 30, 220);
      ctx.fillStyle = '#f1ab50';
      for (let i = 0; i < power * 10; i++)
        ctx.fillRect(290 + i * 18, 189, 12, 31);
    }
    ctx.fillStyle = '#14120d4d';
    for (let i = 1; i < 256; i += 3)
      ctx.fillRect(0, i, 512, 1);
    ctx.restore();
    gl.activeTexture(gl.TEXTURE3);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, panel);
    $('data').textContent = numbers[0] + ' M AGL   ' + numbers[1] + ' KM/H\n' + String(numbers[2]).padStart(3, '0') + '°   HDG' + (dive ? '    VS ' + vs + ' M/S' : '') + home;
  }

  function upload(target, bytes) {
    let b = gl.createBuffer();
    gl.bindBuffer(target, b);
    gl.bufferData(target, bytes, gl.STATIC_DRAW);
  }
  // Eight floats per vertex: position, normal, material index and ambient occlusion.
  const hull = gl.createVertexArray();
  gl.bindVertexArray(hull);
  upload(gl.ARRAY_BUFFER, geometry);
  for (let [i, count, offset] of [[0, 3, 0], [1, 3, 12], [2, 1, 24], [3, 1, 28]]) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, count, gl.FLOAT, false, 32, offset);
  }
  const dunes = gl.createVertexArray();
  gl.bindVertexArray(dunes);
  const grid = [], indices = [], N = 448;

  function spacing(i) { const u = (i - N / 2) / (N / 2); return u * 300 + u ** 3 * 460 + u ** 7 * 7440; }
  for (let j = 0; j <= N; j++)
    for (let i = 0; i <= N; i++) {
      grid.push(spacing(i), spacing(j));
      if (j < N && i < N) {
        let k = j * (N + 1) + i;
        indices.push(k, k + 1, k + N + 1, k + 1, k + N + 2, k + N + 1);
      }
    }
  upload(gl.ARRAY_BUFFER, new Float32Array(grid));
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  upload(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(indices));
  gl.bindVertexArray(null);
  const { sin, cos, PI } = Math, tau = PI * 2, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const add = (a, b) => a.map((v, i) => v + b[i]), scale = (a, r) => a.map(v => v * r);
  const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const X = t => [1, 0, 0, 0, cos(t), sin(t), 0, -sin(t), cos(t)];
  const Y = t => [cos(t), 0, -sin(t), 0, 1, 0, sin(t), 0, cos(t)];
  const Z = t => [cos(t), sin(t), 0, -sin(t), cos(t), 0, 0, 0, 1];
  const transform = (a, v) => [0, 1, 2].map(i => a[i] * v[0] + a[3 + i] * v[1] + a[6 + i] * v[2]);
  const mul = (a, b) => [0, 3, 6].flatMap(i => transform(a, b.slice(i, i + 3)));
  const smooth = t => { let u = clamp(t, 0, 1); return u * u * (3 - 2 * u); };
  const lerp = (a, b, t) => a + (b - a) * t;
  // Red and green store the integer and fractional metres of the height map.

  function ground(x, z) {
    let u = clamp(x * .5 + 1024, 0, 2046.99), v = clamp(z * .5 + 1024, 0, 2046.99);
    let k = 4 * ((u | 0) + 2048 * (v | 0));
    let value = i => heights[i] + heights[i + 1] / 256;
    return lerp(lerp(value(k), value(k + 4), u % 1), lerp(value(k + 8192), value(k + 8196), u % 1), v % 1);
  }
  // Local assemblies use metres. Positive z points north and x points west.
  const { enclaves, harvester, carryall, leviathan } = buildScenery(gl, upload, ground, add, scale);
  const lineTexture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE8);
  gl.bindTexture(gl.TEXTURE_2D, lineTexture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 256, 3, 0, gl.RGBA, gl.FLOAT, null);
  for (let t of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D, t, gl.NEAREST);
  const track = new Float32Array(256 * 3 * 4);
  const regionalDepth = texture(7, gl.DEPTH_COMPONENT24, 1536, 1536, gl.DEPTH_COMPONENT, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  const regionFbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, regionFbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, regionalDepth, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  let wake = new Float32Array(12), regionFocus = [0, 0, 0], clouds = [], spiceTime = 0, roar = 0, regionIndex = 0, nearest = 0;
  const rangeTo = a => Math.hypot(x - a[0], z - a[1]);
  // Upload three rows of delayed samples to drive the GPU ring animation.

  function updateWorld() {
    nearest = Infinity;
    clouds = [];
    roar = 0;
    for (let i = 0; i < sites.length; i++) {
      let d = rangeTo(sites[i]);
      if (d < nearest) {
        nearest = d;
        regionIndex = i;
      }
    }
    const [cx, cz, cy] = sites[regionIndex];
    regionFocus = [cx, cy, cz];
    spiceTime = clock % 48;
    for (let i = 0; i < 3; i++) {
      let head = wormAt(i, clock), prev = wormAt(i, clock - .03), dir = Math.atan2(head[2] - prev[2], head[0] - prev[0]);
      wake.set([head[0], head[2], cos(dir), sin(dir)], 4 * i);
      let distance = Math.hypot(x - head[0], z - head[2]);
      if (distance < 530 && Math.hypot(x, z) > 95) {
        let strength = (1 - smooth((distance - 230) / 300));
        roar = Math.max(roar, strength * (.36 + .64 * smooth((head[1] + 9) / 55)));
        clouds.push([head[0], ground(head[0], head[2]), head[2], strength * .4]);
      }
      let last = -60;
      for (let k = 0; k < 256; k++) {
        let p = wormAt(i, clock, k - 4);
        track.set(p, 4 * (256 * i + k));
        if (distance < 530 && k - last > 29 && Math.abs(p[1] - ground(p[0], p[2])) < 10) {
          clouds.push([p[0], ground(p[0], p[2]), p[2], 1 - smooth((distance - 210) / 320)]);
          last = k;
        }
      }
    }
    gl.activeTexture(gl.TEXTURE8);
    gl.bindTexture(gl.TEXTURE_2D, lineTexture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 3, gl.RGBA, gl.FLOAT, track);
    if (rangeTo(sites[3]) < 380 && spiceTime < 11)
      clouds.push([-210, 26, -400, .48]);
  }

  function drawWorld(depthOnly) {
    const l = use(bodies);
    gl.uniform1i(l.depthOnly, depthOnly ? 1 : 0);
    function part(mesh, base, i = -1) {
      gl.uniform1i(l.beast, i);
      gl.uniform3fv(l.basePos, base);
      gl.bindVertexArray(mesh.vao);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.n);
    }
    for (let i = 0; i < 2; i++)
      if ((!depthOnly || regionIndex === i) && rangeTo(sites[i]) < 1240)
        part(enclaves[i], [sites[i][0], sites[i][2], sites[i][1]]);
    for (let i = 0; i < 3; i++) {
      if ((!depthOnly || regionIndex === i + 2) && wormVisible(i, clock) && rangeTo(sites[2 + i]) < 965)
        part(leviathan, [radii[i], 0, 0], i);
    }
    if ((!depthOnly || regionIndex === 3) && rangeTo(sites[3]) < 1140) {
      const t = spiceTime;
      const lift = smooth((t - 9) / 4) - smooth((t - 38) / 4);
      const flight = smooth((t - 11) / 11) - smooth((t - 28) / 11);
      const empty = (1 - smooth((t - 1.5) / 7)) + smooth((t - 43) / 5);
      const base = [-210 - flight * 207, 24.88 + lift * 80, -400 + flight * 165];
      part(harvester, base);
      part(carryall, add(base, [-empty * 115, 19.5 + empty * 82, empty * 54]));
    }
    gl.bindVertexArray(null);
  }

  function drawClouds() {
    const l = use(cloud);
    for (let p of clouds) {
      gl.uniform3fv(l.point, p.slice(0, 3));
      gl.uniform1f(l.strength, p[3]);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 72);
    }
  }
  const routes = [0, 2, 3, 1];
  const routeNames = ['West sietch', 'Worm basin', 'Spice field', 'East sietch'];
  const routeInfo = ['Windtraps above a sheltered entrance', 'Watch the sand ahead for a breach', 'Follow a carryall pickup', 'Rock terraces in the eastern range'];
  let selectedRoute = -1, chartOpen = false;
  const chart = $('chart'), relief = $('relief'), reliefCtx = relief.getContext('2d');

  function paintChart() {
    const c = reliefCtx, N = 560, pixels = c.createImageData(N, N);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const a = (280 - i) * 6.4, b = (280 - j) * 6.4, k = 4 * (j * N + i);
        const h = ground(a, b), shade = (h - ground(a + 5, b + 4)) * .035;
        const v = clamp(.17 + h * .0014 + shade + .13 * (h % 21 < 1.45), 0, .75);
        pixels.data.set([28 + 168 * v, 26 + 125 * v, 22 + 77 * v, 255], k);
      }
    c.putImageData(pixels, 0, 0);
    c.strokeStyle = '#ffe4ae22';
    c.lineWidth = 1;
    for (let i = 0; i < 560; i += 56) {
      c.beginPath();
      c.moveTo(i, 0);
      c.lineTo(i, 560);
      c.moveTo(0, i);
      c.lineTo(560, i);
      c.stroke();
    }
    c.strokeStyle = '#dfc28e90';
    c.beginPath();
    c.arc(280, 280, limit / 6.4, 0, tau);
    c.stroke();
    c.font = 'bold 16px monospace';
    c.textAlign = 'center';
    c.fillStyle = '#ffefcc';
    c.fillText('N', 280, 36);
    c.font = '13px monospace';
    c.fillText('FIELD', 280, 306);
    c.strokeRect(276, 276, 8, 8);
    for (let i = 0; i < 4; i++) {
      const [a, b] = sites[routes[i]], u = 280 - a / 6.4, v = 280 - b / 6.4;
      c.beginPath();
      c.arc(u, v, 15, 0, tau);
      c.fillStyle = i === selectedRoute ? '#f6be68' : '#ebd5ad';
      c.fill();
      c.fillStyle = '#291c0c';
      c.font = 'bold 17px monospace';
      c.fillText(String(i + 4), u, v + 6);
    }
    c.save();
    c.translate(280 - x / 6.4, 280 - z / 6.4);
    c.rotate(-yaw);
    c.fillStyle = '#9be7d4';
    c.beginPath();
    c.moveTo(0, -13);
    c.lineTo(8, 9);
    c.lineTo(0, 5);
    c.lineTo(-8, 9);
    c.closePath();
    c.fill();
    c.restore();
  }

  function showChart(show) {
    chartOpen = show;
    chart.hidden = !show;
    keys.clear(); touch?.clear();
    drag = null;
    if (show) {
      $('help').hidden = true;
      $('ui').hidden = false;
      paintChart();
    }
    else
      canvas.focus();
  }

  function visit(i) {
    let seat = pilot;
    reset();
    if (seat)
      toggle();
    showChart(false);
    boot();
    center();
    selectedRoute = i;
    const [a, b, base] = sites[routes[i]];
    const [dx, dz, h, heading, angle] = [[19, -133, 51, -.14, .175], [89, -103, 52, -.28, .066], [-70, -163, 54, -.015, .133], [-68, -150, 43, .23, .11]][i];
    x = a + dx;
    z = b + dz;
    alt = Math.max(22, base + h - ground(x, z));
    yaw = heading;
    depart = power = 1;
    engine = 3.75;
    motorMode = 'run';
    follow = false;
    zoom = 33;
    elev = angle;
    message('Hovering · W to fly · M for map');
  }

  function areaName() { return Math.hypot(x, z) < 95 ? 'STAGING FIELD' : nearest < 310 ? sites[regionIndex][3].toUpperCase() : 'OPEN DUNES'; }

  function eventName() {
    if (nearest < 320 && regionIndex === 3) {
      const t = spiceTime;
      return t < 3 ? 'Spice harvest' : t < 9 ? 'Wormsign · Carryall inbound' : t < 13 ? 'Harvester lift' : t < 24 ? 'Sandworm breach' : t < 32 ? 'Worm moving off' : t < 43 ? 'Harvester returning' : 'Spice harvest';
    }
    if (nearest > 335 || Math.hypot(x, z) < 95)
      return '';
    if (nearest < 220 && regionIndex < 2)
      return 'Windtraps · Sietch entrance';
    if (roar > .5)
      return 'Sandworm breach';
    if (roar > .22)
      return 'Wormsign';
    return '';
  }
  $('map').onclick = () => showChart(true);
  $('return').onclick = () => showChart(false);
  routes.forEach((idx, i) => {
    const btn = document.createElement('button');
    btn.innerHTML = '<strong>' + String(i + 4) + '</strong><span>' + routeNames[i] + '<em>' + routeInfo[i] + '</em></span>';
    btn.onclick = () => visit(i);
    $('choices').appendChild(btn);
  });
  relief.onclick = e => {
    const r = relief.getBoundingClientRect(), mx = (e.clientX - r.left) * 560 / r.width, my = (e.clientY - r.top) * 560 / r.height;
    routes.forEach((idx, i) => { const [a, b] = sites[idx]; if (Math.hypot(mx - 280 + a / 6.4, my - 280 + b / 6.4) < 22)
      visit(i); });
  };
  const keys = new Set();
  let touch;
  const key = k => Math.max(Number(keys.has(k)), touch?.value(k) || 0);
  let depart = 0, clearance = 0, focus = [0, .32, -1.17], x, z, alt, yaw, pitch, roll, speed, engine, power, phase, clock, climb, paused, pilot, orbit, elev, zoom, head, lookUp, focal, drag, follow, manual, muted = false;

  function center() {
    head = lookUp = 0;
    focal = 1.27;
    focus = [0, .32, -1.17];
    orbit = 0;
    elev = .28;
    zoom = 32;
    manual = false;
    follow = false;
  }

  function reset() {
    avoid = createAssist();
    evading = false;
    dodgeWeight = 0;
    selectedRoute = -1;
    showChart(false);
    motorMode = 'off';
    dive = landing = null;
    autoStop = false;
    until = entry = fold = 0;
    center();
    depart = clearance = 0;
    orbit = 2.29;
    elev = .115;
    zoom = 19;
    x = z = alt = yaw = pitch = roll = speed = engine = power = phase = clock = climb = 0;
    paused = pilot = false;
    follow = true;
    keys.clear(); touch?.clear();
    $('start').disabled = false;
    $('start').hidden = false;
    $('start').textContent = 'Start engine  R';
    $('view').textContent = 'Cockpit  V';
    $('help').hidden = true;
    $('ui').hidden = false;
    lastDisplay = '';
  }
  let sound;
  // Synthesize the wing pulse, slipstream and breach rumble on user input.

  function initSound() {
    if (sound) {
      sound.ctx.resume();
      return;
    }
    const ctx = new AudioContext(), master = ctx.createGain(), filter = ctx.createBiquadFilter();
    master.gain.value = 0;
    master.connect(ctx.destination);
    filter.connect(master);
    filter.type = 'lowpass';
    const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    let samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++)
      samples[i] = Math.random() * 2 - 1;
    let wind = ctx.createBufferSource();
    wind.buffer = noise;
    wind.loop = true;
    const air = ctx.createGain();
    wind.connect(air).connect(filter);
    wind.start();
    const motor = ctx.createOscillator(), volume = ctx.createGain();
    motor.type = 'triangle';
    motor.connect(volume).connect(filter);
    motor.start();
    const rumble = ctx.createBiquadFilter(), low = ctx.createGain();
    low.gain.value = 0;
    rumble.type = 'lowpass';
    rumble.frequency.value = 93;
    rumble.Q.value = 4;
    wind.connect(rumble).connect(low).connect(master);
    sound = { ctx, master, filter, air, motor, volume, low };
  }

  function updateAudio() {
    if (!sound)
      return;
    let { ctx, master, filter, air, motor, volume } = sound, now = ctx.currentTime;
    const change = (param, v) => param.setTargetAtTime(v, now, .025);
    change(master.gain, muted || paused || chartOpen ? 0 : .45);
    change(filter.frequency, (pilot ? 340 : 1000) + fold * (pilot ? 510 : 880));
    change(sound.low.gain, roar * 1.7 * (.82 + .16 * sin(clock * 9)));
    change(motor.frequency, 27 + power * 32 + speed * .23);
    change(volume.gain, power * (.13 + .13 * cos(phase)) * (1 - .96 * fold));
    change(air.gain, .026 * power + .25 * speed / 85 + power * (.26 + .24 * cos(phase - .3)) * (1 - fold) + .58 * fold * speed / 97);
  }

  function toggle() { pilot = !pilot; head = lookUp = 0; $('view').textContent = pilot ? 'Chase  V' : 'Cockpit  V'; canvas.focus(); }

  function help() { $('help').hidden = !$('help').hidden; }
  $('view').onclick = toggle;
  $('reset').onclick = reset;
  $('start').onclick = engineControl;
  $('practice').onclick = highStart;
  $('dive').onclick = diveControl;
  $('controls').onclick = help;
  $('sound').onclick = () => { muted = !muted; if (!muted)
    initSound(); $('sound').textContent = muted ? 'Audio off' : 'Audio on'; };

  function inspect(i) {
    if (pilot)
      toggle();
    manual = true;
    [focus, orbit, elev, zoom] = [[[0, .53, 3.45], 2.54, .16, 6.3], [[-1.72, 1.13, -.13], 1.95, .32, 5.6], [[-1.72, -.91, 1.28], 1.96, .04, 4.9]][i];
  }
  const actions = {
    Digit1: () => inspect(0),
    Digit2: () => inspect(1),
    Digit3: () => inspect(2),
    Digit4: () => visit(0),
    Digit5: () => visit(1),
    Digit6: () => visit(2),
    Digit7: () => visit(3),
    KeyM: () => showChart(!chartOpen),
    KeyV: toggle,
    KeyR: engineControl,
    KeyG: highStart,
    KeyX: diveControl,
    KeyC: center,
    KeyH: help,
    KeyP: () => { paused = !paused; },
    KeyF: () => { $('ui').hidden = !$('ui').hidden; }
  };
  touch = installTouchControls({
    blocked: () => chartOpen || !$('help').hidden || $('ui').hidden,
    action: code => actions[code]?.(),
    look: delta => {
      if (pilot) head = clamp(head + delta, -2.20, 2.20);
      else { manual = true; orbit += delta; }
    }
  });
  addEventListener('keydown', e => {
    if (e.metaKey || e.altKey)
      return;
    if (chartOpen && e.code === 'Escape') {
      showChart(false);
      return;
    }
    if (chartOpen && !['KeyM', 'Digit4', 'Digit5', 'Digit6', 'Digit7'].includes(e.code))
      return;
    if (actions[e.code] || ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyQ', 'KeyE', 'Space', 'ControlLeft', 'ControlRight', 'ShiftLeft', 'ShiftRight'].includes(e.code)) {
      e.preventDefault();
      keys.add(e.code);
      if (!e.repeat)
        actions[e.code]?.();
    }
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); touch?.clear(); drag = null; if (sound)
    sound.ctx.suspend(); });
  addEventListener('focus', () => sound?.ctx.resume());
  canvas.onpointerdown = e => { canvas.setPointerCapture(e.pointerId); drag = [e.clientX, e.clientY]; };
  canvas.onpointermove = e => {
    if (!drag)
      return;
    const dx = e.clientX - drag[0], dy = e.clientY - drag[1];
    drag = [e.clientX, e.clientY];
    if (pilot) {
      head = clamp(head + dx * .005, -2.20, 2.20);
      lookUp = clamp(lookUp + dy * .005, -1.22, 1.09);
    }
    else {
      manual = true;
      orbit += dx * .006;
      elev = clamp(elev + dy * .006, -1.3, 1.5);
    }
  };
  canvas.onpointerup = canvas.onpointercancel = () => drag = null;
  canvas.onwheel = e => { e.preventDefault(); if (pilot)
    focal = clamp(focal * Math.exp(-e.deltaY * .001), 1.18, 3.1);
  else {
    manual = true;
    zoom = clamp(zoom * Math.exp(e.deltaY * .0013), focus[2] === -1.17 ? 7.5 : 3.35, 68);
  } };
  canvas.ondblclick = center;
  const minimum = 120, limit = 1720;
  let motorMode = 'off', dive = null, landing = null, autoStop = false, entry = 0, fold = 0, notice = '', until = 0;
  const agl = () => alt + clearance;

  function message(text) { notice = text; until = clock + 2.6; }

  function boot() {
    try {
      initSound();
    }
    catch {
      muted = true;
      $('sound').textContent = 'No audio';
    }
    canvas.focus();
    until = 0;
  }

  function highStart() {
    if (paused || motorMode !== 'off')
      return;
    const seat = pilot;
    reset();
    if (seat)
      toggle();
    boot();
    motorMode = 'run';
    engine = 3.75;
    power = 1;
    center();
    follow = true;
    depart = 1;
    orbit = 0;
    elev = .32;
    zoom = 30;
    x = 190;
    z = 115;
    alt = 650;
    speed = 66;
    message('X to fold wings and dive');
  }

  function shutdown() {
    motorMode = 'stop';
    autoStop = false;
    landing = dive = null;
    alt = climb = speed = clearance = fold = entry = pitch = roll = 0;
  }

  function engineControl() {
    if (paused || motorMode === 'stop')
      return;
    canvas.focus();
    until = 0;
    if (motorMode === 'off') {
      boot();
      engine = .001;
      motorMode = 'start';
      center();
      follow = true;
      depart = 0;
      return;
    }
    if (autoStop || landing) {
      autoStop = false;
      landing = null;
      if (!dive)
        climb = 0;
      message('Landing cancelled');
      return;
    }
    if (agl() <= .02) {
      shutdown();
      return;
    }
    if (dive || evading) {
      autoStop = true;
      if (dive)
        recover(true);
      return;
    }
    beginLanding();
  }

  function diveControl() {
    if (paused || landing || autoStop || evading || fold > 0 && !dive)
      return;
    canvas.focus();
    if (dive) {
      recover(false);
      return;
    }
    if (motorMode !== 'run' || agl() < minimum) {
      message(motorMode === 'run' ? 'Climb to 120 m for a dive' : 'Start engine and climb to 120 m');
      return;
    }
    if (manual)
      center();
    until = 0;
    dive = { t: 0, pitch, roll, climb, speed, automatic: false, cam: [orbit, elev, zoom], height: ground(x, z) + agl() };
    alt += clearance;
    clearance = 0;
    head = lookUp = 0;
    follow = false;
  }
  // Predict and fly the same arc. Check both wingtips as the blades reopen.

  function planArc(duration) {
    const dx = sin(yaw), dz = cos(yaw), n = 90, dt = duration / n;
    let px = x, pz = z, h = ground(x, z) + alt, margin = alt;
    const end = clamp(speed * .87, Math.min(speed + 4, 45), 91);
    const path = [[x, z, h, pitch, speed, climb]];
    for (let i = 1; i <= n; i++) {
      const t = i / n, u = smooth(t), a = pitch * (1 - u) - .092 * sin(PI * t) ** 2 * entry;
      const v = lerp(speed, end, u), vs = lerp(climb, -v * sin(a), smooth(t * 6));
      const nx = px + dx * cos(a) * v * dt, nz = pz + dz * cos(a) * v * dt;
      if (nx * nx + nz * nz <= limit * limit) {
        px = nx;
        pz = nz;
      }
      h += vs * dt;
      const w = 14 * (1 - fold * (1 - smooth(t / .68)));
      const terrain = Math.max(ground(px, pz), ground(px + dz * w, pz - dx * w), ground(px - dz * w, pz + dx * w));
      margin = Math.min(margin, h - terrain);
      path.push([px, pz, h, a, v, vs]);
    }
    return { duration, path, margin };
  }

  function recover(automatic, arc) {
    if (!dive || dive.arc)
      return;
    arc = arc || planArc(1.25 + .96 * entry);
    // On a steep approach shorten the arc until it fits above the ridge.
    while (arc.margin < 29 && arc.duration > .44)
      arc = planArc(arc.duration * .82);
    Object.assign(dive, { arc, t: 0, automatic, cam: [orbit, elev, zoom], startEntry: entry, startFold: fold, roll });
  }

  function diveStep(dt) {
    const d = dive;
    d.t += dt;
    if (!d.arc) {
      const t = clamp(d.t / 1.62, 0, 1);
      entry = smooth(t);
      fold = smooth((t - .033) / .846);
      pitch = lerp(d.pitch, 1.53, entry);
      roll = d.roll * (1 - smooth(t * 1.9));
      speed = Math.min(97, lerp(d.speed, Math.max(62, d.speed), smooth(t)) + Math.max(0, d.t - .45) * 7.6);
      climb = lerp(d.climb, -speed * sin(pitch), smooth(t * 3.6));
      if (!manual) {
        orbit = lerp(d.cam[0], 0, entry);
        elev = lerp(d.cam[1], .239, entry);
        zoom = lerp(d.cam[2], 28.9, entry);
      }
      const nextX = x + sin(yaw) * cos(pitch) * speed * dt, nextZ = z + cos(yaw) * cos(pitch) * speed * dt;
      if (nextX * nextX + nextZ * nextZ <= limit * limit) {
        x = nextX;
        z = nextZ;
      }
      d.height += climb * dt;
      alt = d.height - ground(x, z);
      if (alt < 315) {
        const arc = planArc(1.25 + .96 * entry);
        if (arc.margin < 29 + speed * .14 || alt < 39)
          recover(true, arc);
      }
      return;
    }
    const t = clamp(d.t / d.arc.duration, 0, 1), u = smooth(t);
    const path = d.arc.path, j = t * (path.length - 1), i = Math.min(path.length - 2, Math.floor(j));
    const point = path[i].map((a, k) => lerp(a, path[i + 1][k], j - i));
    [x, z, d.height, pitch, speed, climb] = point;
    alt = d.height - ground(x, z);
    fold = d.startFold * (1 - smooth(t / .68));
    entry = d.startEntry * (1 - u);
    roll = d.roll * (1 - u);
    if (!manual) {
      orbit = lerp(d.cam[0], 0, u);
      elev = lerp(d.cam[1], .29, u);
      zoom = lerp(d.cam[2], 31, u);
    }
    if (t >= 1) {
      dive = null;
      climb = pitch = roll = fold = entry = 0;
      if (autoStop) {
        autoStop = false;
        beginLanding();
      }
      else
        message(d.automatic ? 'Automatic pullout complete' : 'Level flight');
    }
  }

  function siteScore(px, pz) {
    if (Math.hypot(px, pz) > limit)
      return Infinity;
    if (sites.some(([a, b], i) => Math.hypot(a - px, b - pz) < (i < 2 ? 110 : 150)))
      return Infinity;
    for (const q of parked)
      if (Math.hypot(px - q[0], pz - q[2]) < 24)
        return Infinity;
    if (pz > 1 && pz < 23 && Math.abs(px) < 30)
      return Infinity;
    const h = ground(px, pz);
    let rough = 0;
    for (let i = 0; i < 12; i++) {
      const a = i * PI / 6;
      rough = Math.max(rough, Math.abs(ground(px + cos(a) * 4, pz + sin(a) * 4) - h), ground(px + cos(a) * 13, pz + sin(a) * 13) - h - 1.45);
    }
    return rough;
  }
  // Choose a reachable landing patch, then brake and descend.

  function beginLanding() {
    until = 0;
    let brake = Math.max(1.15, speed / 24), distance = speed * brake * .5;
    const dx = sin(yaw), dz = cos(yaw);
    while (distance > 0 && Math.hypot(x + dx * distance, z + dz * distance) > limit - 3)
      distance = Math.max(0, distance - 5);
    let destX = x, destZ = z, best = Infinity;
    for (let ring = 0; ring <= 48; ring++) {
      for (let j = 0; j < Math.max(1, ring * 6); j++) {
        const a = j * PI / (3 * Math.max(1, ring)), r = ring * 4;
        const px = x + dx * distance + r * cos(a), pz = z + dz * distance + r * sin(a), score = siteScore(px, pz) + r * .008;
        if (score < best) {
          best = score;
          destX = px;
          destZ = pz;
        }
      }
      if (best < .008 * (ring + 1) * 4)
        break;
    }
    const travel = Math.hypot(destX - x, destZ - z);
    brake = travel < .12 ? 0 : Math.max(brake, travel / Math.max(15, speed * .5));
    let cruise = ground(x, z) + agl();
    for (let i = 1; i <= 48 && brake; i++) {
      const t = i / 48;
      cruise = Math.max(cruise, ground(lerp(x, destX, t), lerp(z, destZ, t)) + Math.min(13, travel * .27));
    }
    landing = { t: 0, brake, destX, destZ, x0: x, z0: z, v0: speed, cruise, worldY: ground(x, z) + agl() };
    alt += clearance;
    clearance = climb = 0;
  }

  function landStep(dt) {
    const l = landing;
    l.t += dt;
    roll *= Math.exp(-dt * 4);
    pitch *= Math.exp(-dt * 4);
    if (l.t < l.brake) {
      const t = l.t / l.brake, k = 1 - (1 - t) ** 2;
      x = lerp(l.x0, l.destX, k);
      z = lerp(l.z0, l.destZ, k);
      speed = l.v0 * (1 - t);
      alt = Math.max(Math.min(6, l.t * 7), lerp(l.worldY, l.cruise, smooth(t * 2)) - ground(x, z));
      return;
    }
    x = l.destX;
    z = l.destZ;
    speed = 0;
    const rate = clamp(1 + alt * .62, 1, 42);
    climb = lerp(Math.min(0, climb), -rate, 1 - Math.exp(-dt * 5));
    alt = Math.max(0, alt + dt * Math.max(-rate * 1.32, climb));
    if (alt <= .02)
      shutdown();
  }
  // The flight and autopilot stages propose the next pose. The avoidance stage
  // can supersede a dive or landing before that pose reaches either camera.
  let avoid, evading = false, dodgeWeight = 0;

  function physics(dt) {
    if (!dive && (entry > 0 || fold > 0)) {
      entry = Math.max(0, entry - dt * 1.65);
      fold = Math.max(0, fold - dt * 2.1);
    }
    const previous = { x, z, y: ground(x, z) + agl() + 2.6 };
    fly(dt);
    if (motorMode !== 'run' || (agl() === 0 && !evading && !landing && !dive && speed === 0)) {
      evading = false;
      dodgeWeight = 0;
      return;
    }
    const state = { x, z, y: ground(x, z) + agl() + 2.6, yaw, pitch, roll, speed, climb, fold };
    const result = avoid(state, clock, dt, ground, previous);
    evading = result.active || result.weight > .01;
    dodgeWeight = result.weight;
    if (evading) {
      if (landing) {
        landing = null;
        autoStop = false; // Require a fresh landing request after evasion.
      }
      if (dive) {
        dive = null;
        if (!manual) {
          elev = .29;
          zoom = 31;
          orbit = 0;
        }
      }
      x = state.x;
      z = state.z;
      yaw = state.yaw;
      roll = state.roll;
      speed = state.speed;
      climb = state.climb;
      alt = Math.max(1, state.y - 2.6 - ground(x, z) - clearance);
      pitch = lerp(pitch, -.12, 1 - Math.exp(-dt * 5 * dodgeWeight));
    }
    else if (autoStop && !landing && !dive) {
      beginLanding();
    }
  }

  function fly(dt) {
    clock += dt;
    if (motorMode === 'start') {
      engine = Math.min(3.75, engine + dt);
      if (engine >= 3.75)
        motorMode = 'run';
    }
    else if (motorMode === 'stop') {
      engine = Math.max(0, engine - 1.24 * dt);
      if (!engine) {
        motorMode = 'off';
        until = 0;
      }
    }
    power = smooth(engine / 3.75);
    phase += dt * (3.5 + power * 34) * (1 - fold);
    if (dive) {
      diveStep(dt);
      return;
    }
    if (landing) {
      landStep(dt);
      return;
    }
    // Blend pilot input back as the avoidance manoeuvre ends.
    const authority = 1 - dodgeWeight;
    let steer = key('KeyD') - key('KeyA'), thrust = key('KeyW') - key('KeyS');
    let vertical = key('Space') - Math.max(key('ControlLeft'), key('ControlRight'), key('ShiftLeft'), key('ShiftRight'));
    steer *= authority;
    thrust *= authority;
    vertical *= authority;
    const rate = vertical > 0 ? 14 + 30 * smooth((alt - 6) / 62) : Math.min(42, 4 + alt * .54);
    climb = lerp(climb, power === 1 ? vertical * rate : 0, 1 - Math.exp(-dt * 4.4));
    alt = clamp(alt + climb * dt, 0, 1000);
    if (alt === 0 || alt === 1000)
      climb = 0;
    const flying = smooth(alt / 4);
    roll = lerp(roll, steer * .52 * flying, 1 - Math.exp(-dt * 3.2));
    pitch = lerp(pitch, (thrust * .068 - climb * .004) * flying, 1 - Math.exp(-dt * 2.7));
    if (alt > .02) {
      speed = clamp(speed + dt * (thrust > 0 ? 14 * thrust : 24 * thrust), 0, 97);
      yaw -= dt * ((roll * .96 + (key('KeyE') - key('KeyQ')) * .89) * authority);
      x += sin(yaw) * speed * dt;
      z += cos(yaw) * speed * dt;
      let dist = Math.hypot(x, z);
      if (dist < 65)
        for (const q of parked) {
          let offset = Math.hypot(x - q[0], z - q[2]);
          alt = Math.max(alt, 5.6 * smooth((21 - offset) / 11));
        }
      for (const [a, b] of sites.slice(0, 2))
        alt = Math.max(alt, 54 * smooth((113 - Math.hypot(a - x, b - z)) / 58));
      if (dist > limit) {
        x *= limit / dist;
        z *= limit / dist;
        speed = 0;
      }
    }
    else
      speed = 0;
    // Look ahead on sharp dunes to climb before reaching their steep face.
    let reserve = 0;
    if (alt > .02 && speed > 1) {
      const here = ground(x, z);
      for (let i = 1; i <= 16; i++) {
        let d = speed * i * .061;
        reserve = Math.max(reserve, ground(x + sin(yaw) * d, z + cos(yaw) * d) - here - d * .4);
      }
    }
    clearance = lerp(clearance, reserve, 1 - Math.exp(-dt * (reserve > clearance ? 7 : 2.8))) * smooth(alt / .5);
    if (!manual && follow) {
      depart = Math.max(depart, clamp((speed - 1) / 26, 0, 1));
      const transition = smooth(depart);
      orbit = lerp(2.29, 0, transition);
      zoom = 19 + transition * 3 + power * 8;
      elev = .115 + .205 * transition;
    }
  }
  let eye, forward, up, right, anchor, lens, shipPos, body;
  // The external orbit and cockpit use the same aircraft transform.

  function camera() {
    shipPos = [x, alt + clearance + ground(x, z) + .012 * sin(phase) * power * smooth(alt), z];
    body = mul(Y(yaw), mul(X(pitch), Z(roll)));
    shipPos = add(shipPos, scale(add([0, 2.6, 0], transform(body, [0, -2.6, 0])), entry));
    anchor = add(shipPos, transform(body, [0, 2, 0]));
    let ratio = canvas.width / canvas.height;
    if (pilot) {
      let aim = mul(body, mul(Y(head), X(.179 - lookUp - .133 * entry)));
      forward = transform(aim, [0, 0, 1]);
      right = transform(aim, [-1, 0, 0]);
      up = transform(aim, [0, 1, 0]);
      eye = add(shipPos, transform(body, [.549 + .073 * sin(head), 2.782 + .003 * sin(phase) * power + .055 * sin(lookUp), 2.342 + .065 * (cos(head) - 1)]));
      const zoomIn = Math.min(focal, 1.65 * ratio * (focal / 1.27));
      lens = [zoomIn / ratio, zoomIn];
    }
    else {
      let bearing = yaw + orbit;
      forward = [sin(bearing) * cos(elev), -sin(elev), cos(bearing) * cos(elev)];
      const interest = manual ? focus : [0, .32 + .34 * entry, lerp(-1.17, -3.94, entry)];
      const target = add(anchor, transform(body, interest));
      eye = add(target, scale(forward, -zoom));
      eye[1] = Math.max(eye[1], ground(eye[0], eye[2]) + 1.5);
      for (let j = 1; j < 9; j++) {
        const t = j * .1, probe = add(scale(target, 1 - t), scale(eye, t));
        eye[1] += Math.max(0, ground(probe[0], probe[2]) + .34 - probe[1]) / t;
      }
      const delta = add(target, scale(eye, -1));
      forward = scale(delta, 1 / Math.hypot(...delta));
      right = [-cos(bearing), 0, sin(bearing)];
      up = [-sin(bearing) * forward[1], Math.hypot(forward[0], forward[2]), -cos(bearing) * forward[1]];
      lens = [Math.min(2.45 / ratio, 1.93), Math.min(2.45, ratio * 1.93)];
    }
  }

  function use(program) {
    const l = program.loc;
    gl.useProgram(program.p);
    for (let [k, v] of Object.entries({ eye, forward, right, up, anchor, aircraft: shipPos }))
      if (l[k])
        gl.uniform3fv(l[k], v);
    if (l.regionFocus)
      gl.uniform3fv(l.regionFocus, regionFocus);
    if (l['wake[0]'])
      gl.uniform4fv(l['wake[0]'], wake);
    if (l.lens)
      gl.uniform2fv(l.lens, lens);
    if (l.pilotSeat)
      gl.uniform1i(l.pilotSeat, pilot ? 1 : 0);
    if (l.folded)
      gl.uniform1f(l.folded, fold);
    if (l.time)
      gl.uniform1f(l.time, clock);
    if (l.wash)
      gl.uniform1f(l.wash, power * power * Math.exp(-(alt + clearance) * .155));
    return l;
  }
  const parked = [[-26, 0, 37], [33, 0, 46], [-37, 0, -22], [48, 0, 3]];

  function drawCraft(pass, offset = 0) {
    let l = use(pass === 1 || pass === 3 ? shadow : ship);
    gl.bindVertexArray(hull);
    gl.uniform1i(l.pass, pass);
    function vehicle(pos, rotation, active) {
      gl.uniform3fv(l.origin, pos);
      gl.uniformMatrix3fv(l.body, false, rotation);
      for (let part of parts) {
        if (part.name === 'Field' || (pass === 4 && !part.fold))
          continue;
        if (!active && part.name === 'Control yoke')
          continue;
        if (pass === 2 && part.name !== 'Airframe')
          continue;
        let local = I;
        if (part.fold) {
          let front = part.name.includes('forward'), upper = part.name.includes('upper');
          let extend = active ? smooth((engine - (front ? 0 : .32) - (upper ? 0 : .18)) / 2.08) : 0;
          let stroke = active ? Math.sign(part.fold) * (.044 + .095 * smooth(alt / 5)) * smooth((engine - 1.9) / 1.6) * sin(phase + offset + (upper ? 0 : .55) + (front ? 0 : 2.7)) : 0;
          const sweep = active ? smooth((fold - (front ? .055 : 0)) / .945) : 0;
          const side = Math.sign(part.fold);
          const lock = side * ((front ? 1.343 : 1.468) + (upper ? .024 : -.014));
          const beat = stroke * (1 - smooth(fold * 4.2));
          const twist = side * (upper ? 1.14 : .78) * smooth(fold * 1.6);
          local = mul(Z(beat), mul(Y(lerp(part.fold * (1 - extend), lock, sweep)), X(active ? twist : 0)));
        }
        else if (part.name === 'Control yoke' && active)
          local = mul(Z(roll * .26), X(clamp(pitch * 1.34, -.17, .17)));
        else if (part.name.startsWith('Gear') && active) {
          const t = smooth((alt - 2) / 12);
          local = [1 - .46 * t, 0, 0, 0, 1 - .56 * t, .76 * t, 0, 0, 1];
        }
        gl.uniform3fv(l.pivot, part.pivot);
        gl.uniformMatrix3fv(l.local, false, local);
        gl.drawArrays(gl.TRIANGLES, part.start, part.count);
      }
    }
    if (pass !== 3)
      vehicle(shipPos, body, true);
    if (pass === 1 || pass === 4) {
      gl.bindVertexArray(null);
      return;
    }
    if (pass !== 2 && Math.hypot(x, z) < 410) {
      const field = parts.at(-1);
      gl.uniform3fv(l.origin, [0, 0, 0]);
      gl.uniform3fv(l.pivot, [0, 0, 0]);
      gl.uniformMatrix3fv(l.body, false, I);
      gl.uniformMatrix3fv(l.local, false, I);
      gl.drawArrays(gl.TRIANGLES, field.start, field.count);
    }
    for (let p of parked)
      if (Math.hypot(p[0] - x, p[2] - z) < 440)
        vehicle(p, Y(.28), false);
    gl.bindVertexArray(null);
  }
  let last = performance.now();
  // Substep to at most 1/90 s. Render the shadow passes before the colour passes.

  function frame(now) {
    let dt = Math.min(.07, (now - last) / 1000);
    last = now;
    if (!paused && !chartOpen && !document.hidden) {
      const steps = Math.max(1, Math.ceil(dt * 90));
      for (let i = 0; i < steps; i++)
        physics(dt / steps);
    }
    const d = Math.min(devicePixelRatio, matchMedia('(any-pointer: coarse)').matches ? 1.25 : 1.7, 2200 / canvas.clientWidth);
    let w = Math.round(canvas.clientWidth * d), h = Math.round(canvas.clientHeight * d);
    if (w !== canvas.width || h !== canvas.height) {
      canvas.width = w;
      canvas.height = h;
    }
    updateWorld();
    camera();
    display();
    updateAudio();
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    if (needsField) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, staticFbo);
      gl.viewport(0, 0, 2048, 2048);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(2, 1.5);
      drawCraft(3);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      needsField = false;
    }
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D, fieldDepth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, regionFbo);
    gl.viewport(0, 0, 1536, 1536);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.4, 1.6);
    drawWorld(true);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindTexture(gl.TEXTURE_2D, regionalDepth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, 2048, 2048);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.4, 1.2);
    drawCraft(1);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    use(sky);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);
    use(land);
    gl.bindVertexArray(dunes);
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_INT, 0);
    drawWorld(false);
    drawCraft(0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    if (power > .82 && !paused && !pilot && fold < .25)
      for (const delta of [-.19, -.097, .097, .19])
        drawCraft(4, delta);
    drawClouds();
    drawCraft(2);
    if (power > .01 && alt < 36) {
      use(dust);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 115);
    }
    $('mode').textContent = (pilot ? 'PILOT' : 'CHASE') + '   /   ' + areaName();
    $('ui').classList.toggle('air', !!engine || pilot);
    const idle = motorMode === 'off', startup = motorMode === 'start', off = motorMode === 'stop', sinking = !!landing || autoStop;
    let label = '', hint = '';
    if (idle)
      hint = pilot ? 'Drag to look around  /  Scroll to zoom' : 'Drag to orbit  /  Zoom  /  1–3 for details';
    else if (startup)
      label = 'DEPLOYING WINGS';
    else if (off)
      label = 'FOLDING WINGS';
    else if (dive)
      label = dive.arc ? (dive.automatic ? 'AUTO RECOVERY' : 'PULLING OUT') : fold < .98 ? 'WINGS CLOSING' : 'NOSE DIVE';
    else if (landing)
      label = landing.t < landing.brake ? 'AUTO LAND  /  BRAKING' : 'AUTO LAND  /  DESCENDING';
    else if (agl() < .02)
      hint = 'Hold space to lift off';
    else if (Math.hypot(x, z) > limit - 30)
      hint = 'Flight limit · Turn toward the field';
    else if (agl() < minimum)
      hint = 'Climb to 120 m for a dive';
    else
      hint = 'X to dive · Automatic pullout near terrain';
    if (dive)
      hint = autoStop ? 'Landing after pullout' : dive.arc ? 'Wings reopening' : 'X to recover early';
    if (landing)
      hint = 'R to cancel landing';
    if (clock < until && !landing && !dive && !off)
      hint = notice;
    $('start').disabled = paused || off;
    $('start').textContent = idle ? 'Start engine · R' : off ? 'Stopping' : sinking ? 'Cancel landing · R' : agl() > .02 ? 'Land & stop · R' : 'Stop engine · R';
    $('start').classList.toggle('running', !idle);
    $('start').hidden = false;
    $('practice').hidden = !idle;
    $('practice').disabled = paused;
    $('dive').hidden = motorMode !== 'run' || sinking || (!dive && agl() < minimum);
    $('dive').textContent = dive ? (dive.arc ? 'Recovering' : 'Recover · X') : 'Dive · X';
    $('dive').disabled = paused || !!dive?.arc;
    if (evading) {
      label = 'SANDWORM  /  EVADING';
      hint = autoStop ? 'Landing after evasion' : 'Automatic turn · Controls resume when clear';
    }
    $('dive').hidden ||= evading;
    $('flight').classList.toggle('evading', evading);
    $('flight').textContent = label || eventName();
    $('hint').textContent = paused ? 'Paused · P to resume' : hint;
    requestAnimationFrame(frame);
  }
  reset();
  requestAnimationFrame(frame);
}
launch().catch(error => { $('hint').textContent = error.message; $('start').hidden = true; console.error(error); });


