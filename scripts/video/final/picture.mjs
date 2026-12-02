import fs from 'node:fs';
import path from 'node:path';
import { ensureScratch, ffmpeg, scratch, videoDir } from './lib.mjs';
import { creditsStart, fps, frameCount, height, parts, transitions, width } from './timeline.mjs';

const clock = seconds => {
  const cs = Math.round(seconds * 100);
  return `0:${String(Math.floor(cs / 6000)).padStart(2, '0')}:${(cs % 6000 / 100).toFixed(2).padStart(5, '0')}`;
};

function overlays() {
  const lines = [];
  const add = (layer, start, end, content) =>
    lines.push(`Dialogue: ${layer},${clock(start)},${clock(end)},Film,,0,0,0,,${content}`);
  const label = (start, end, x, y, text, style) =>
    add(1, start, end, `{\\an7\\pos(${x},${y})${style}}${text}`);
  const shape = (start, end, drawing, style) =>
    add(0, start, end, `{\\an7\\pos(0,0)${style}\\p1}${drawing}`);
  const rect = (x, y, w, h) => `m ${x} ${y} l ${x + w} ${y} ${x + w} ${y + h} ${x} ${y + h}`;

  const grid = (start, end, x0, y0, size, columns, rows) => {
    const marks = [];
    for (let x = 0; x <= columns; x++) marks.push(rect(x0 + x * size, y0, 1, rows * size));
    for (let y = 0; y <= rows; y++) marks.push(rect(x0, y0 + y * size, columns * size, 1));
    shape(start, end, marks.join(' '), '\\1c&HEDF4F6&\\1a&HD1&\\fad(700,780)');
  };
  grid(27.78, 31.9, 192, 108, 96, 16, 9);
  grid(147.55, 152.35, 440, 140, 80, 14, 10);

  // Gallery-glass research question (same panel system as the three parts): ink glass, 1 px hairline, tracked eyebrow.
  const questionIn = 118.65, questionOut = 122.12, qx = 600, qy = 852, qw = 720, qh = 112, qfade = '\\fad(450,300)';
  shape(questionIn, questionOut, rect(qx, qy, qw, qh), `\\1c&H131210&\\1a&H40&${qfade}`);
  add(1, questionIn, questionOut, `{\\an7\\pos(${qx},${qy})\\bord1\\shad0\\3c&HEEF4F6&\\3a&HCC&\\1a&HFF&${qfade}\\p1}${rect(0, 0, qw, qh)}`);
  add(2, questionIn, questionOut, `{\\an8\\pos(960,${qy + 22})\\fnSegoe UI Semibold\\fs17\\fsp3.2\\1c&HB2C8B9&${qfade}}THE RESEARCH QUESTION`);
  add(2, questionIn, questionOut, `{\\an8\\pos(960,${qy + 50})\\fnGeorgia\\fs38\\i1\\1c&HEEF4F6&${qfade}}Is growth the same as evolution?`);

  label(creditsStart, 210, 96, 958,
    'Original score & SFX  ·  Microsoft Zira narration  ·  Companion report and full credits: scripts/video/final/COMPANION_REPORT.md',
    '\\fnSegoe UI\\fs19\\fsp0.4\\1c&HEEF4F6&\\1a&H50&\\fad(420,0)');

  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${width}
PlayResY: ${height}
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding
Style: Film,Segoe UI,24,&H00EEF4F6,&H00EEF4F6,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1

[Events]
Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text
${lines.join('\n')}
`;
}

export function renderPicture(destination) {
  ensureScratch();
  fs.writeFileSync(path.join(scratch, 'master.ass'), overlays());
  const { A, C } = transitions;
  const pad = (head, tail) => `tpad=start=${Math.round(head * fps)}:stop=${Math.round(tail * fps)}:start_mode=clone:stop_mode=clone`;
  const normalize = `format=yuv444p,settb=1/${fps},setpts=N`;
  // Part 01 opens on live REBOOT-01 footage; only its black-and-white title plate is kept above the near-black threshold.
  const ink = "lutyuv=y='max(val,42)'";
  const titleFrame = Math.round(27.272727 * fps); // beat 60: the Part 01 title plate starts on frame 818
  const filters = [
    `[0:v]${normalize},split=2[g1][g2]`,
    `[g1]trim=end_frame=${titleFrame},setpts=PTS-STARTPTS,${pad(0, 0.5)},settb=1/${fps},setpts=N[genesis]`,
    `[g2]trim=start_frame=${titleFrame},setpts=PTS-STARTPTS,${ink}[title]`,
    `[genesis][title]xfade=transition=fade:offset=${(titleFrame / fps).toFixed(6)}:duration=0.5,${pad(0, A.out - A.center)},settb=1/${fps},setpts=N[p1]`,
    `[1:v]${normalize},${pad(A.center - A.in, C.out - C.center)},settb=1/${fps},setpts=N[p2]`,
    `[2:v]${normalize},${pad(C.center - C.in, 0)},settb=1/${fps},setpts=N[p3]`,
    `[p1][p2]xfade=transition=fade:offset=${A.in}:duration=${(A.out - A.in).toFixed(3)}[p12]`,
    `[p12][p3]xfade=transition=smoothright:offset=${C.in}:duration=${C.out - C.in},ass=master.ass,format=yuv420p[v]`,
  ];
  ffmpeg([
    ...parts.flatMap(part => ['-threads', '3', '-i', path.join(videoDir, part.source)]),
    '-filter_complex_threads', '4', '-filter_complex', filters.join(';'), '-map', '[v]',
    '-frames:v', String(frameCount), '-fps_mode', 'cfr', '-r', String(fps), '-an',
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '17', '-threads', '8',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
    '-map_metadata', '-1', '-map_chapters', '-1', destination,
  ], { cwd: scratch, inherit: true });
}
