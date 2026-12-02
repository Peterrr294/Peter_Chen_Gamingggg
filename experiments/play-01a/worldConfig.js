import { normaliseParams } from '../city-of-cities/originConfig.js';
import { fnv } from '../directional-growth/growthIntent.js';

export const VERSION = 'PLAY-01A/v1';
export const ORIGIN_DNAS = Object.freeze({ manhattanGrid: 'Manhattan', veniceWaterNetwork: 'Venice' });
export const POLICIES = Object.freeze({ interaction: VERSION, network: 'g01b', geometry: 'g02b', buildingRules: 'building-rules/v1', originSelection: 'placement/v2' });
export function worldConfig(input = {}, instance = 1) {
  const raw = input.worldSeed ?? 6202;
  if (String(raw).trim() === '' || !Number.isFinite(Number(raw))) throw new Error('Seed must be a number between 1 and 99999.');
  const worldSeed = normaliseParams({ worldSeed: Number(raw) }).worldSeed;
  const originDNA = input.originDNA ?? 'manhattanGrid';
  if (!Object.hasOwn(ORIGIN_DNAS, originDNA)) throw new Error(`Origin DNA is not supported by PLAY-01A: ${originDNA}`);
  if (input.policies && JSON.stringify(input.policies) !== JSON.stringify(POLICIES)) throw new Error('Unsupported generation policy versions.');
  const identity = { worldSeed, originDNA, originSelection: 'automatic seed-based placement/v2', policies: POLICIES };
  const configId = fnv(JSON.stringify(identity));
  return Object.freeze({ ...identity, configId, instanceId: input.instanceId ?? `world-${configId}-${instance}` });
}
