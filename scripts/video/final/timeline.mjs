export const fps = 30;
export const width = 1920;
export const height = 1080;
export const sampleRate = 48000;
export const bpm = 132;
export const beat = 60 / bpm;
export const duration = 210;
export const frameCount = duration * fps;

export const parts = [
  { id: 'seg01', title: 'PART 01 - Genesis', start: 0, end: 30, source: 'seg01-genesis-preview.mp4' },
  { id: 'seg02', title: 'PART 02 - Evolution Through Experimentation', start: 30, end: 150, source: 'PART_02_EVOLUTION_THROUGH_EXPERIMENTATION.mp4' },
  { id: 'seg03', title: 'PART 03 - A World in Motion', start: 150, end: 210, source: 'PART_03_A_WORLD_IN_MOTION.mp4' },
];

export const transitions = {
  A: { start: 26, in: 28.6, center: 30, out: 31.4, end: 34 },
  B: { start: 114, rise: 122, question: 30 + 203 * beat, diagram: 30 + 210 * beat, end: 130 },
  C: { start: 144, in: 148, center: 150, out: 152, end: 156 },
};
export const creditsStart = 205.2;

// Integrated loudness targets. Final Review is voice-led at -16 LUFS; the Live Presentation soundtrack is a quiet
// music-and-SFX underscore at -23 LUFS (EBU R128 programme level) so a presenter can talk over it.
export const loudnessTargets = { review: -16, live: -23 };
// The score sits 10 dB under the earlier cut in both masters: a low ambient bed, never competing with voice or SFX.
export const musicBedDb = -10;

export const outputs = {
  review: 'A_CITY_OF_CITIES_FINAL_REVIEW.mp4',
  live: 'A_CITY_OF_CITIES_LIVE_PRESENTATION.mp4',
};
