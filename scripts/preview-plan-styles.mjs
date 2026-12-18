import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';

const output = String.raw`C:\rv\plan-styles-compare.png`;
const browser = await chromium.launch({
  headless: true,
  args: ['--disable-accelerated-2d-canvas'],
  ...(process.env.PLAYWRIGHT_CHROME_PATH
    ? { executablePath: process.env.PLAYWRIGHT_CHROME_PATH }
    : { channel: 'msedge' }),
});

try {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const result = await page.evaluate(renderSheet);
  assert.equal(result.cells, 12);
  const png = Buffer.from(result.png.split(',')[1], 'base64');
  assert.equal(png.readUInt32BE(16), result.width);
  assert.equal(png.readUInt32BE(20), result.height);
  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, png);
  console.log(`Wrote ${output} (${result.width} × ${result.height}, 12 cells, ${result.ms} ms canvas render)`);
} finally {
  await browser.close();
}

// Runs entirely in Chromium. All four renderers use the same schematic city plans.
function renderSheet() {
  const started = performance.now();
  const size = 800;
  const styles = [
    { title: 'Swiss Architectural Linework', ground: '#FAF9F6', water: '#E8EFF1' },
    { title: 'Refined Engraved Nolli Figure-Ground', ground: '#F4EFE6', water: '#C6D4DF' },
    { title: 'Shaded Relief Architectural Plan', ground: '#EFECE6', water: '#D6E6EC' },
    { title: 'Minimalist Analytical Diagram', ground: '#FAFAFA', water: '#FAFAFA' },
  ];
  const cities = ['Santorini', 'Venice', 'Manhattan'];
  const sheet = document.createElement('canvas');
  const margin = 48;
  const gap = 24;
  const rowHeight = 896;
  const heading = 153;
  sheet.width = 2 * margin + 3 * size + 2 * gap;
  sheet.height = heading + 4 * rowHeight + 12;
  const board = sheet.getContext('2d');
  board.fillStyle = '#F1EFEA';
  board.fillRect(0, 0, sheet.width, sheet.height);
  board.fillStyle = '#232622';
  board.font = '46px Georgia';
  board.fillText('Architectural plan studies', margin, 66);
  board.font = '24px Arial';
  cities.forEach((city, i) => board.fillText(city, margin + i * (size + gap), 124));

  const cell = document.createElement('canvas');
  cell.width = cell.height = size;
  const ctx = cell.getContext('2d');
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const polygon = (points, closed = true) => {
    const shape = new Path2D();
    shape.moveTo(...points[0]);
    for (const point of points.slice(1)) shape.lineTo(...point);
    if (closed) shape.closePath();
    return shape;
  };
  const rect = (x, y, w, h) => polygon([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
  const circle = (x, y, r) => {
    const shape = new Path2D();
    shape.arc(x, y, r, 0, Math.PI * 2);
    return shape;
  };
  const fill = (shape, color) => {
    ctx.fillStyle = color;
    ctx.fill(shape);
  };
  const stroke = (shape, color, width) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke(shape);
  };
  const clip = (shape, draw) => {
    ctx.save();
    ctx.clip(shape);
    draw();
    ctx.restore();
  };
  const line = points => polygon(points, false);
  const label = (name, x, y, color = '#4B555A', angle = 0) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.font = '600 11px Arial';
    ctx.letterSpacing = '2px';
    ctx.fillStyle = color;
    ctx.fillText(name, 0, 0);
    ctx.restore();
  };
  const noise = (x, y) => {
    const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return value - Math.floor(value);
  };
  const hatch = document.createElement('canvas');
  hatch.width = hatch.height = 6;
  const pen = hatch.getContext('2d');
  pen.strokeStyle = 'rgba(112,81,58,0.13)';
  pen.beginPath();
  pen.moveTo(0, 6);
  pen.lineTo(6, 0);
  pen.stroke();
  const hatching = ctx.createPattern(hatch, 'repeat');

  let mode;
  let style;
  const road = (shape, width) => {
    if (mode === 0) {
      stroke(shape, '#A69D8F', width + 1.5);
      stroke(shape, style.ground, width);
      stroke(shape, '#9F9A91', 0.65);
    } else if (mode !== 3) {
      stroke(shape, mode === 1 ? '#FFFCF6' : '#F7F4EE', width);
    }
  };
  const roof = (shape, color, depth) => {
    ctx.save();
    ctx.shadowColor = 'rgba(63,54,46,0.29)';
    ctx.shadowBlur = depth * 0.62;
    ctx.shadowOffsetX = ctx.shadowOffsetY = depth;
    fill(shape, color);
    ctx.restore();
    stroke(shape, 'rgba(111,97,83,0.15)', 0.65);
  };

  // at(u, v) maps a parcel's unit square to its city-specific frontage geometry.
  function block(at, count, tint, key, courtyard = false) {
    const quad = (u, v, right, bottom) =>
      polygon([at(u, v), at(right, v), at(right, bottom), at(u, bottom)]);
    const footprint = quad(0, 0, 1, 1);
    if (mode === 3) {
      fill(footprint, '#E4E4E7');
      if (courtyard) fill(quad(0.22, 0.34, 0.78, 0.66), style.ground);
      return;
    }
    if (mode === 1) fill(footprint, '#1E2023');
    if (mode === 0) stroke(footprint, '#8C8175', 0.8);
    for (let i = 0; i < count; i++) {
      const u = i / count;
      const end = (i + 1) / count;
      const gap = 0.065 / count;
      const ridge = 0.42 + noise(key, i) * 0.16;
      if (mode === 1) {
        if (i) stroke(line([at(u, 0), at(u, 1)]), '#A49A8E', 0.6);
        stroke(line([at(u + gap * 2, ridge), at(end - gap * 2, ridge)]), '#827A72', 0.6);
        continue;
      }
      const rows = courtyard && i > 0 && i < count - 1 ? [[0.035, 0.31], [0.69, 0.965]] : [[0.035, 0.965]];
      for (const [top, bottom] of rows) {
        const parcel = quad(u + gap, top, end - gap, bottom);
        if (mode === 2) {
          roof(parcel, noise(key + 2, i) < tint.chance ? tint.color : '#FFFCF5', 2.5 + noise(key + 6, i) * tint.depth);
        } else {
          fill(parcel, 'rgba(147,105,73,0.10)');
          fill(parcel, hatching);
          stroke(parcel, '#655D55', 0.9);
        }
      }
    }
    if (mode === 1 && courtyard) fill(quad(0.2, 0.32, 0.8, 0.68), '#FFFCF6');
  }

  const cartesian = (x, y, w, h) => (u, v) => [x + u * w, y + v * h];
  const shell = (points, color, width = 1) => {
    const shape = polygon(points);
    fill(shape, color);
    stroke(shape, '#A2A5A0', width);
    return shape;
  };

  function santorini() {
    const rim = (y, d = 0) => 320 + d - (y - 390) ** 2 / 1680 + 11 * Math.sin(y / 93) + 5 * Math.sin(y / 27);
    const trace = d => Array.from({ length: 103 }, (_, i) => [rim(i * 8 - 8, d), i * 8 - 8]);
    const land = d => polygon([...trace(d), [820, 808], [820, -8]]);
    const contour = d => line(trace(d));
    fill(land(-100), style.ground);
    if (mode === 0) {
      for (let d = -220; d < -100; d += 14) stroke(contour(d), '#BACCD1', 0.8);
      for (let d = -100; d < 3; d += 7) stroke(contour(d), '#BAAA98', d % 3 === 0 ? 1.2 : 0.65);
      for (let d = 125; d < 520; d += 23) stroke(contour(d), '#D5CABC', 0.7);
    }
    if (mode === 2) {
      const terraces = ['#C7B6A5', '#D5C4B3', '#DFD0BE', '#E3D7C9', '#EAE0D3', '#EFECE6'];
      terraces.forEach((color, i) => {
        fill(land(-100 + i * 20), color);
        stroke(contour(-100 + i * 20), i % 2 ? '#BEAB98' : '#F8F1E7', 1.4);
      });
    }
    if (mode !== 3) stroke(contour(-100), '#899DA2', 1);
    const tint = { chance: 0, depth: 4 };
    const domes = [];
    for (let row = 0; row < 11; row++) {
      const offset = 8 + row * 21 + (row > 4 ? 9 : 0);
      if (mode !== 3 && row < 7) road(contour(offset - 3), row === 0 ? 4 : 2.4);
      for (let i = -1; i < 34; i++) {
        const y = i * 25 + (row % 3) * 7 + 6 * noise(row, i);
        const reach = 3 + 7.5 * Math.exp(-((y - 410) ** 2) / 45000) + 4 * Math.exp(-((y - 88) ** 2) / 4400);
        if (row >= reach || noise(row + 5, i) < 0.095 || i % 8 === 3) continue;
        const width = 14 + 4 * noise(i, row);
        const length = 16 + 5 * noise(i, row + 2);
        block((u, v) => [rim(y + u * length, offset + v * width), y + u * length], i % 4 ? 1 : 2, tint, i);
        if (row === 0 && [2, 7, 14, 20, 26].includes(i)) domes.push([rim(y + 8, offset + 8), y + 8]);
      }
    }
    const steps = line(Array.from({ length: 13 }, (_, i) => {
      const y = 570 - 4.8 * i + (i % 2 ? 10 : -10);
      return [rim(y, -104 + i * 9), y];
    }));
    if (mode === 3) {
      for (const d of [-92, -67, -43, -20]) stroke(contour(d), '#B9B1A6', 1.5);
      stroke(contour(0), '#484642', 3.4);
      stroke(steps, '#2563EB', 3.2);
    } else {
      road(steps, 3);
    }
    for (const [x, y] of domes) {
      const dome = circle(x, y, mode === 3 ? 5.5 : 4.5);
      if (mode === 2) roof(dome, '#2563EB', 3.5);
      else if (mode === 0) stroke(dome, '#49668A', 1.2);
      else fill(dome, mode === 3 ? '#2563EB' : '#A29A90');
    }
    label('CALDERA', 79, 413, '#516875', -Math.PI / 2);
    label('FIRA', 520, 470);
    label('OLD PORT', 91, 592);
  }

  function venice() {
    ctx.save();
    ctx.translate(0, -42);
    const island = new Path2D('M64 413 C65 376 99 345 145 311 C190 269 234 249 309 250 C381 219 458 244 519 265 C610 269 705 296 744 348 C778 399 721 434 680 472 C626 511 539 487 480 525 C426 560 386 546 326 568 C242 596 169 570 119 538 C80 514 53 461 64 413 Z');
    const giudecca = new Path2D('M89 635 C165 622 221 632 281 612 S417 574 492 599 L498 620 Q478 642 442 639 C329 626 292 663 211 669 L117 677 Q85 669 89 635 Z');
    const canal = new Path2D('M49 398 C147 385 165 316 279 306 C405 289 458 353 385 399 C301 450 299 479 361 500 C411 514 459 507 497 555');
    const minor = [
      'M173 284 Q213 354 172 417 T191 571', 'M306 247 Q313 276 347 311',
      'M447 242 Q492 301 467 369 T479 525', 'M572 269 Q559 329 600 372 T613 492',
      'M703 310 Q652 355 666 395 T695 467', 'M100 487 Q197 475 279 426 T388 399',
      'M455 377 Q519 397 570 369 T734 379', 'M302 475 Q269 523 281 578',
      'M523 442 Q488 471 482 483',
    ].map(d => new Path2D(d));
    const plaza = polygon([[507, 423], [573, 421], [577, 473], [560, 485], [554, 443], [509, 448]]);
    const basilica = polygon([[567, 411], [577, 411], [577, 401], [589, 401], [589, 412], [599, 412], [599, 425], [589, 425], [589, 434], [577, 434], [577, 426], [567, 426]]);
    const tint = { chance: 0.46, color: '#C86D51', depth: 3.3 };
    const reserve = new Path2D();
    reserve.addPath(rect(0, 0, size, size));
    reserve.addPath(plaza);
    reserve.addPath(basilica);
    const fabric = (region, south) => {
      fill(region, style.ground);
      if (mode !== 3) stroke(region, '#99ADB4', 1.25);
      clip(region, () => {
        ctx.save();
        ctx.clip(reserve, 'evenodd');
        const spacing = south ? 22 : 27;
        for (let y = south ? 565 : 215; y < (south ? 690 : 600); y += spacing) {
          for (let x = 58; x < 750; x += spacing + 3) {
            const warp = (u, v) => {
              const a = x + u * (spacing + 3);
              const b = y + v * spacing;
              return [a + 11 * Math.sin(b / 33 + a / 150), b + 9 * Math.sin(a / 43 + b / 120)];
            };
            const key = x + y * 2;
            if (mode === 0) {
              road(line([warp(0, 0), warp(0, 1)]), 3);
              road(line([warp(0, 0), warp(1, 0)]), 3);
            }
            if (noise(x, y) < 0.04) continue;
            block((u, v) => warp(0.09 + 0.82 * u, 0.09 + 0.81 * v), 3 + Math.floor(noise(y, x) * 3), tint, key, noise(y + 1, x) > 0.70);
          }
        }
        ctx.restore();
      });
    };
    fabric(island, false);
    fabric(giudecca, true);
    if (mode !== 3) {
      clip(island, () => {
        for (const branch of minor) {
          stroke(branch, mode === 2 ? '#ECE3D7' : '#FDF9F3', 8);
          stroke(branch, '#95AEB9', 6);
          stroke(branch, style.water, 4.5);
        }
      });
      stroke(canal, '#F8F5EF', 23);
      stroke(canal, '#8DA7B0', 17.5);
    }
    stroke(canal, mode === 3 ? '#246DAA' : style.water, mode === 3 ? 7 : 15);
    const bridges = [[[230, 302], [236, 323]], [[397, 379], [413, 396]], [[318, 459], [341, 466]], [[447, 502], [441, 525]]];
    for (const bridge of bridges) {
      stroke(line(bridge), mode === 3 ? '#313B43' : '#817B72', mode === 3 ? 4 : 5);
      if (mode !== 3) stroke(line(bridge), '#FFFCF5', 3.1);
    }
    fill(plaza, mode === 3 ? '#F0DFBC' : '#FFFCF6');
    if (mode === 2) roof(basilica, '#FFFCF5', 5);
    else if (mode === 0) stroke(basilica, '#655D55', 1.2);
    else fill(basilica, mode === 1 ? '#1E2023' : '#434B52');
    label('GRAND CANAL', 237, 185, '#315B77');
    label('SAN MARCO', 526, 535);
    label('GIUDECCA', 221, 720);
    ctx.restore();
  }

  function manhattan() {
    ctx.save();
    ctx.translate(396, 402);
    ctx.rotate(0.36);
    const left = [[-210, -570], [-198, -277], [-205, -99], [-191, 130], [-180, 290], [-151, 570]];
    const right = [[218, 570], [203, 315], [202, 159], [182, 73], [188, -119], [198, -319], [211, -570]];
    const island = shell([...left, ...right], style.ground, mode === 3 ? 0.45 : 1.1);
    const park = rect(-126, -358, 150, 240);
    const parkColor = ['#E8EBE0', '#DFE6DB', '#DCE5D5', '#DBE8DC'][mode];
    const tint = { chance: 0.58, color: '#D8DEE6', depth: 8 };
    const broadway = line([[-191, -560], [-151, -244], [-126, -118], [-23, 49], [32, 185], [119, 550]]);
    clip(island, () => {
      for (let x = -226; x < 216; x += 50) {
        for (let y = -498; y < 525; y += 20) {
          if (x >= -126 && x < 24 && y >= -358 && y < -118) continue;
          block(cartesian(x + 6, y + 3, 39, 14), 4 + Math.floor(noise(x, y) * 3), tint, x + y, false);
        }
      }
      for (let x = -226; x <= 224; x += 50) {
        const avenue = line([[x, -570], [x, 570]]);
        if (mode === 3) stroke(avenue, '#6A7883', 2.2);
        else road(avenue, 7);
      }
      if (mode === 0) {
        for (let y = -498; y < 545; y += 20) road(line([[-230, y], [230, y]]), 3.5);
      }
      fill(park, parkColor);
      stroke(park, mode === 3 ? '#6B8B70' : '#9CA99A', mode === 3 ? 2 : 0.8);
      if (mode !== 3) {
        const reservoir = new Path2D('M-67 -274 Q-53 -294 -29 -288 L6 -278 Q22 -266 15 -238 Q5 -223 -22 -228 Q-54 -223 -70 -246 Z');
        fill(reservoir, style.water);
      }
      if (mode === 3) {
        stroke(broadway, '#FAFAFA', 9);
        stroke(broadway, '#A95138', 4);
      } else road(broadway, 9.5);
    });
    label('CENTRAL PARK', -92, -174, '#465A4C', -Math.PI / 2);
    label('HUDSON RIVER', -238, 110, '#526D79', -Math.PI / 2);
    label('EAST RIVER', 245, 228, '#526D79', -Math.PI / 2);
    if (mode === 3) label('BROADWAY', 53, 187, '#92432E', 1.21);
    ctx.restore();
  }

  let cells = 0;
  styles.forEach((palette, row) => {
    mode = row;
    style = palette;
    const y = heading + row * rowHeight;
    board.fillStyle = '#D0CBC0';
    board.fillRect(margin, y, sheet.width - 2 * margin, 1);
    board.fillStyle = '#4C524B';
    board.font = '600 17px Arial';
    board.fillText(`OPTION ${'ABCD'[row]}`, margin, y + 38);
    board.fillStyle = '#232622';
    board.font = '30px Georgia';
    board.fillText(palette.title, margin + 112, y + 40);
    [santorini, venice, manhattan].forEach((draw, column) => {
      ctx.fillStyle = palette.water;
      ctx.fillRect(0, 0, size, size);
      draw();
      const x = margin + column * (size + gap);
      board.drawImage(cell, x, y + 55);
      board.strokeStyle = '#D0CBC0';
      board.lineWidth = 1;
      board.strokeRect(x - 0.5, y + 54.5, size + 1, size + 1);
      cells++;
    });
  });
  const ms = Math.round(performance.now() - started);
  return { png: sheet.toDataURL('image/png'), width: sheet.width, height: sheet.height, cells, ms };
}
