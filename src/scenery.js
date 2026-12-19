function buildScenery(gl, upload, ground, add, scale) {
  const { sin, cos, PI } = Math, tau = 2 * PI;
  let seed = 34523;
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  const basalt = [.137, .075, .043], clay = [.302, .159, .077], ochre = [.49, .251, .113], iron = [.073, .062, .049], black = [.014, .011, .009], night = [.003, .002, .002], steel = [.184, .164, .13], cloth = [.38, .117, .042], lit = [3.1, 1.06, .19], blue = [.32, .62, .68];
  let stream = [];

  function tri(a, b, c, r) { stream.push(...a, ...r, ...b, ...r, ...c, ...r); }

  function quad(a, b, c, d, r) { tri(a, b, c, r); tri(a, c, d, r); }

  function band(a, b, col) { for (let i = 0; i < a.length; i++) {
    let j = (i + 1) % a.length;
    quad(a[i], a[j], b[j], b[i], col);
  } }

  function cap(a, col) { for (let i = 1; i < a.length - 1; i++)
    tri(a[0], a[i], a[i + 1], col); }

  function block(x, y, z, w, h, d, col, k = .08, shrink = 1) {
    function row(y, u) {
      const a = w * .5 * u, b = d * .5 * u, c = Math.min(a, b) * k;
      return [[a - c, b], [a, b - c], [a, -b + c], [a - c, -b], [-a + c, -b], [-a, -b + c], [-a, b - c], [-a + c, b]].map(([i, j]) => [x + i, y, z + j]);
    }
    const a = row(y - h / 2, 1), b = row(y + h / 2, shrink);
    band(a, b, col);
    cap(a, col);
    cap(b, col);
  }

  function cyl(x, y, z, r, h, col, q = 1, n = 16, axis = 1) {
    function ring(t, s) {
      return Array.from({ length: n }, (_, i) => {
        const a = cos(i * tau / n) * r * s, b = sin(i * tau / n) * r * s;
        return add([x, y, z], axis === 1 ? [a, t, b] : axis === 2 ? [a, b, t] : [t, a, b]);
      });
    }
    let a = ring(-h / 2, 1), b = ring(h / 2, q);
    cap(a, col);
    band(a, b, col);
    cap(b, col);
  }

  function mesh() {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    upload(gl.ARRAY_BUFFER, new Float32Array(stream));
    for (let i = 0; i < 2; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12);
    }
    gl.bindVertexArray(null);
    const n = stream.length / 6;
    stream = [];
    return { vao, n };
  }

  function settlement(id) {
    function crag(x, z, w, h) {
      const n = 24, dev = Array.from({ length: n }, () => .76 + rand() * .52), lean = rand() * 9 - 4;
      let prev;
      for (let j = 0; j < 36; j++) {
        let y = h * j / 35, r = 1.33 - .58 * j / 35 + .12 * rand() - .115 * (j % 5 === 0) + .09 * Math.sin(j * .39 + x);
        const row = dev.map((s, i) => [x + w * s * r * cos(tau * i / n) + 1.3 * rand() + lean * j / 35, y + (j === 35 ? 3 * rand() : .9 * rand()) - 3, z + w * r * s * sin(tau * i / n)]);
        if (prev)
          band(prev, row, scale(clay, .48 + rand() * .52));
        prev = row;
      }
      cap(prev, clay);
    }
    for (let i = -8; i <= 8; i++)
      crag(i * 13, 12 - 1.3 * Math.max(0, Math.abs(i) - 4), 9 + rand() * 8, 46 + rand() * 42);
    for (let s of [-1, 1]) {
      for (let i = 0; i < 7; i++)
        crag(s * (65 + rand() * 18), -i * 8, 8 + rand() * 6, 20 + rand() * 33);
      for (let i = 0; i < 21; i++)
        crag(s * (38 + rand() * 35), -17 - rand() * 42, 2 + rand() * 5, 4 + rand() * 7);
    }
    // Recessed rock-cut portal, layered mantels and a stepped landing.
    const rim = id ? [[-1, 0], [-.96, .94], [-.8, 1], [.8, 1], [.96, .94], [1, 0]] : [[-1, 0], [-.89, .76], [-.61, 1], [.61, 1], [.89, .76], [1, 0]];
    const outline = (w, h, z) => rim.map(([a, b]) => [w * a, h * b + .12, z]);
    for (let [w, h, z, c] of [[24, 29, -12, clay], [22, 27, -13, basalt], [21, 26, -13.5, ochre], [20, 25, -13.8, iron], [19, 24, -14, basalt], [17.8, 22, -13.7, night]]) {
      const a = outline(w, h, z), b = outline(w, h, z + 15);
      band(a, b, c);
      cap(a, c);
    }
    // Carve the opening back into the stone.
    const mouth = outline(17, 21, -14.3);
    cap(mouth, night);
    for (let i = -6; i <= 6; i++)
      block(i * 2.06, 9, -14.44, 1.98, 17.5, .2, i % 2 ? black : scale(iron, .24));
    block(0, 8, -14.6, .28, 16, .3, lit);
    for (let i = 0; i < 10; i++)
      block(0, 1.48 - i * .16, -15.5 - i * .83, 30 + i * .8, .38, 1.04, clay);
    for (let s of [-1, 1]) {
      block(19 * s, 10, -14.6, 4.3, 21, 5, clay, .25, .7);
      block(19 * s, 8, -17.2, .42, 12, .2, lit);
      for (let j = 0; j < 4; j++) {
        const x = s * (32 + j * 4), y = 4 + j * 7, z = -20 + j * 4;
        block(x, y - 2, z, 23, 9, 19, scale(clay, .9), .38, .91);
        block(x, y + 2, z - .5, 24, 1, 20, basalt, .35);
        for (let k = -3; k < 4; k++) {
          block(x + k * 2.4, y, z - 9.65, 1.46, 2, .51, black);
          if (rand() > .46)
            block(x + k * 2.4, y - .35, z - 9.93, 1.1, .3, .12, lit);
        }
        if (j < 3) {
          for (let t of [-1, 1])
            cyl(x + t * 8, y + 3.1, z - 11, .095, 3.4, iron);
          quad([x - 8, y + 4.8, z - 11], [x + 8, y + 4.8, z - 11], [x + 8, y + 6.8, z - 9], [x - 8, y + 6.8, z - 9], (j + id) % 2 ? cloth : ochre);
        }
      }
      for (let i = 0; i < 6; i++) {
        let x = s * (17 + i * 3), z = -22 - i * 4;
        cyl(x, 1.1, z, .24, 2.5, iron);
        cyl(x, 2.4, z, .32, .63, lit);
      }
      for (let i = 0; i < (s === 1 ? id + 2 : 2); i++) {
        let x = s * (26 + 13 * i), z = -37 - i * 5, y = 13 + 6 * i + id * 4;
        cyl(x, 1, z, 6, 4, basalt, .81, 10);
        cyl(x, y / 2, z, 4.5, y, clay, .63, 10);
        cyl(x, y, z, 3.6, 2, iron, 1.12, 10);
        for (let j = 0; j < 10; j++) {
          let a = tau * j / 10;
          cyl(x + 3.4 * cos(a), y + 4, z + 3.4 * sin(a), .32, 7, ochre, .74, 7);
        }
        for (let j = 0; j < 7; j++)
          cyl(x, y + j * .9 + 1, z, 3.4, .32, basalt, 1.06, 12);
        cyl(x, y + 7.55, z, 4.5, 1.4, clay, 1.16, 10);
        cyl(x, y + 8.53, z, 5.26, .56, ochre, .82, 10);
        cyl(x, y + 8.84, z, 3.9, .23, black);
      }
    }
    if (id) {
      // The eastern gate carries a shaded gallery between the towers.
      for (let s of [-1, 1]) {
        block(14 * s, 19, -18, 4, 39, 5, basalt, .4, .65);
        block(14 * s, 20, -20, .8, 32, .24, ochre);
        for (let i = 0; i < 3; i++) {
          block(14 * s, 30 + i * 3, -18, 4.6, .56, 5, clay);
          block(14 * s, 30 + i * 3, -20.6, 1.36, .2, .3, lit);
        }
        for (let z of [-35, -26]) {
          block(17 * s, 10, z, 2.7, 20, 6, clay, .4, .8);
          block(17 * s, 11, z - 3.1, .2, 13, .25, lit);
        }
        for (let i = 0; i < 5; i++)
          block(17 * s, 2 + i * 4, -28, 3.2, .55, 22, basalt, .32);
      }
      block(0, 24, -21, 61, 2, 13, basalt, .25);
      block(0, 26.5, -21, 54, 4.2, 9, black);
      for (let i = -12; i <= 12; i++) {
        block(i * 2.18, 27, -26, .75, 5, 3, clay, .22, .65);
        block(i * 2.18 + 1, 25.6, -25.65, .84, .18, .34, lit);
      }
      block(0, 29.6, -21, 59, 1.42, 14, ochre, .33, .94);
      for (let i = -2; i <= 2; i++) {
        const a = i * 4.6;
        quad([a - 2, 25, -27.4], [a + 2, 25, -27.4], [a + 1.66, 18, -27.8], [a - 1.66, 18, -27.8], i % 2 ? cloth : scale(cloth, .52));
      }
    }
    for (let i = 0; i < 18; i++) {
      let x = rand() * 35 - 17, z = -29 - rand() * 15;
      cyl(x, .84, z, .49, 1.72, iron, .56, 8);
      cyl(x, 1.7, z, .21, .42, basalt, .86, 8);
    }
    return mesh();
  }
  const enclaves = [settlement(0), settlement(1)];

  function crawler() {
    block(0, 5, 0, 27, 6, 40, iron, .29, .87);
    block(0, 8.6, 0, 25, 4, 39, ochre, .19, .94);
    for (let s of [-1, 1]) {
      for (let j = -1; j <= 1; j++) {
        const z = j * 13.2;
        block(s * 14.6, 3.1, z, 6.6, 6, 12, black, .36);
        for (let k = -4; k <= 4; k++)
          block(s * 14.6, 6.1, z + k * 1.31, 6.8, .38, .84, steel);
        for (let i = -1; i <= 1; i++) {
          cyl(s * 18, 3, z + i * 3.9, 1.92, .48, iron, 1, 16, 0);
          cyl(s * 18.3, 3, z + i * 3.9, 1.12, .32, steel, 1, 16, 0);
        }
        block(s * 13.4, 7.58, z, 6, 1.9, 11.8, clay, .2);
      }
      cyl(s * 9.7, 12.1, 2, 2.3, 27, steel, 1, 18, 2);
      for (let k = 0; k < 6; k++)
        cyl(s * 9.7, 12.1, -10 + k * 5, 2.52, .56, iron, 1, 18, 2);
      for (let i = -1; i <= 1; i++)
        cyl(s * 4, 11, i * 9, 3.55, 1.4, black, 1, 18);
      block(s * 9, 11, -16, 1.9, 2, 3, lit);
    }
    for (let s of [-1, 1]) {
      for (let k = -5; k <= 5; k++)
        block(s * 6, 12, k * 1.65, 2.4, .68, .7, steel);
      for (let k = 0; k < 7; k++)
        block(s * (2 + k * 1.36), 7.5, -19.6, .79, 3.8, .32, iron);
      for (let k = 0; k < 8; k++)
        block(s * (.48 + k * .76), 14.3, -18.1, .15, 1.9, .26, steel);
      cyl(s * 6.2, 17, -12, .12, 5, iron);
      cyl(s * 6.2, 19.5, -12, .17, .29, lit);
    }
    block(0, 11.8, -14, 15, 5, 9, ochre, .27, .83);
    block(0, 14.45, -14, 13, 2, 8, black, .3, .78);
    block(0, 15.61, -14, 11, .56, 7, iron, .34);
    cyl(0, 3, -22, 3, 30, basalt, 1, 16, 0);
    for (let i = -12; i <= 12; i++)
      cyl(i * 1.19, 3, -22, 3.45, .35, iron, 1, 12, 0);
    return mesh();
  }

  function lift() {
    block(0, 3, 0, 26, 4, 44, clay, .4, .77);
    block(0, 5, 0, 13, 5, 49, steel, .6, .64);
    block(0, 4, -24, 13, 4, 11, black, .42, .62);
    for (let s of [-1, 1]) {
      for (let j of [-1, 1]) {
        block(s * 15, 2, j * 16, 29, 3.1, 7, iron, .16, .93);
        block(s * 24, 3, j * 16, 12, 9, 19, ochre, .42, .86);
        block(s * 24, 3, j * 16, 12.3, 3.4, 19.3, iron, .43, .94);
        cyl(s * 24, 7.7, j * 16, 5.46, 1.14, iron, .92, 22);
        cyl(s * 24, 8.3, j * 16, 4.38, .65, black, 1, 22);
        for (let k = -4; k <= 4; k++)
          block(24 * s + k, 8.7, j * 16, .28, .24, Math.sqrt(22 - k * k) * 2, steel);
        cyl(24 * s, -1.88, j * 16, 4.2, .4, lit, 1, 18);
        for (let k = -2; k <= 2; k++)
          block(s * (24 + k * 1.75), 3, j * 16 - 9.74, 1.2, 2, .45, steel);
        for (let k = -3; k <= 3; k++)
          block(s * (10 + k), 4, j * 16, .55, 1.5, 8, basalt);
        block(s * 10, -2.9, j * 12, 2, 8, 2.3, iron);
        block(s * 10, -7, j * 12, 4.2, 1.2, 3, clay);
      }
      block(s * 12, 4, 0, 4, 2, 23, steel);
      block(s * 27, 3, -26, .83, .82, .6, lit);
    }
    return mesh();
  }
  const harvester = crawler(), carryall = lift();

  function makeWorm() {
    // Each successive ring follows the head's earlier path through the sand.
    const n = 77;
    function ring(s, r, k = 0) {
      return Array.from({ length: n }, (_, i) => {
        const a = tau * i / n, rad = r * (1 + .021 * sin(7 * a + s * .04) + .01 * sin(19 * a) + .009 * rand());
        return [rad * cos(a), rad * sin(a), s + k * (.6 * cos(7 * a) + .45 * sin(11 * a))];
      });
    }
    let prev = ring(0, 15, 1);
    for (let j = 0; j < 64; j++) {
      const z = j * 3.36;
      for (let [off, r, col] of [[.38, 15.7, clay], [1.62, 16.8, basalt], [2.86, 16.45, basalt], [3.05, 15.23, iron], [3.36, 15, black]]) {
        let next = ring(z + off, r * (1 + .036 * cos(j * .44)), .94);
        band(prev, next, scale(col, .76 + rand() * .26));
        prev = next;
      }
    }
    prev = ring(0, 15, 1);
    for (let [z, r, c] of [[-.86, 14.8, ochre], [-1.06, 13.8, clay], [.26, 13.2, basalt], [.9, 12.8, black], [3.2, 12.3, iron], [7, 10.7, night], [11, 9.7, black], [14, 8, night], [19, .2, night]]) {
      const next = ring(z, r, .95);
      band(prev, next, c);
      prev = next;
    }
    cap(prev, night);
    for (let tier = 0; tier < 7; tier++) {
      const count = 120 - tier * 7;
      for (let i = 0; i < count; i++) {
        const a = (i + .29 * rand()) * tau / count + tier * .15, r = 13 - tier * .7, z = .7 + tier * 2 + .54 * rand(), len = 2.44 + rand() * 2.5;
        const tip = [(r - len) * cos(a + .09), (r - len) * sin(a + .09), z + 1.6 + rand() * 2];
        const base = Array.from({ length: 5 }, (_, k) => [(r + .42) * cos(a + .023 * cos(tau * k / 5)), (r + .42) * sin(a + .023 * cos(tau * k / 5)), z + .48 * sin(tau * k / 5)]);
        for (let k = 0; k < 5; k++)
          tri(base[k], base[(k + 1) % 5], tip, scale([.58, .331, .144], (.76 + rand() * .38) * Math.exp(-tier * .42)));
      }
    }
    return mesh();
  }
  const leviathan = makeWorm();
  return { enclaves, harvester, carryall, leviathan };
}



export { buildScenery };
