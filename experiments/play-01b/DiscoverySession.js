import { PlaySession } from '../play-01a/PlaySession.js';
import { fnv } from '../directional-growth/growthIntent.js';
import { VERSION, source, dnaField } from './dnaField.js';
import { withGridPolicy } from '../seed-terrain/NetworkGenerator.js';
import { networkIdentity } from './networkIdentity.js';

export class DiscoverySession extends PlaySession {
  constructor(input = {}, stage = () => {}) {
    stage('Generating the selected origin with the existing city pipeline');
    super({ worldSeed: input.worldSeed, originDNA: input.originDNA, instanceId: input.instanceId });
    const g = this.growth; const w = g.world; const origin = w.cities.get(g.origin); const cell = origin.worldCoordinate;
    const sources = [source(g.origin, cell.gx, cell.gy, this.config.worldSeed)];
    this.integration = { status: 'single source', reasons: [] };
    if (input.discovery !== false) {
      stage('Finding nearby terrain suitable for the second DNA');
      const other = g.origin === 'manhattanGrid' ? 'veniceWaterNetwork' : 'manhattanGrid';
      const sites = [];
      // Bounded deterministic, terrain-authoritative search. No forced water or canal geometry is introduced.
      for (let ring = 1; ring <= 2 && !sites.length; ring++) {
        for (let dx = -ring; dx <= ring; dx++) for (let dz = -ring; dz <= ring; dz++) {
          if (Math.abs(dx) + Math.abs(dz) !== ring) continue;
          const p = w.probe(cell.gx + dx, cell.gy + dz);
          if (p.buildableFraction < .1 || (other === 'veniceWaterNetwork' && (p.waterFraction < .02 || p.waterfrontBuildable < .005))) continue;
          sites.push({ ...p, score: p.buildableFraction + (other === 'veniceWaterNetwork' ? p.waterfrontBuildable * 4 + Math.min(.4, p.waterFraction) : p.lowSlope) });
        }
      }
      sites.sort((a, b) => b.score - a.score || a.gx - b.gx || a.gy - b.gy);
      if (!sites.length) throw new Error('No safe second DNA site within two neighbouring steps. Existing world preserved.');
      const site = sites[0]; stage('Generating the second urban organisation on its real terrain');
      w.registerOrigin({ cityId: other, gx: site.gx, gy: site.gy, reason: { policy: 'spatial-dna/v1', terrainProbe: site, order: 1 } });
      const id = w.cities.get(other).originChunkId; const generated = withGridPolicy('G02A',()=>w.generateChunk(id));
      if (!generated.layers.city.parcels.parcels.length || (other === 'veniceWaterNetwork' && !generated.layers.city.network.edges.some(e => e.kind === 'canal'))) throw new Error('Second DNA did not produce authoritative parcels/canals.');
      g.layers.set(id, generated.layers); g.morphRegion(id);
      sources.push(source(other, site.gx, site.gy, this.config.worldSeed));
      const seam = g.healSeams([id]);
      this.integration = { status: 'two city roots; inter-city connection not integrated', reasons: seam.map(s => ({ id: s.seamId, status: s.status, reason: s.reason })), separationM: Math.hypot((site.gx - cell.gx) * 1024, (site.gy - cell.gy) * 1024), site };
    }
    this.field = dnaField(Object.freeze(sources));
    const recipe = { worldSeed: this.config.worldSeed, originDNA: this.config.originDNA, discovery: input.discovery !== false, sources: this.field.sources, policies: Object.freeze({ ...this.config.policies, discovery: VERSION, spatialDNA: this.field.version, networkIdentity:'nodes-edges-points/v1' }) };
    this.config = Object.freeze({ ...recipe, configId: fnv(JSON.stringify(recipe)), instanceId: input.instanceId ?? `discovery-${fnv(JSON.stringify(recipe))}` });
    if (input.sources && JSON.stringify(input.sources) !== JSON.stringify(this.config.sources)) throw new Error('Recorded DNA sources differ from the deterministic world recipe.');
    // A scoped adapter on this new instance only. Existing WorldContext and legacy experiments remain byte-identical.
    const add = w.addGrowthChunk.bind(w);
    w.addGrowthChunk = args => {
      if (!args.growthContext) return add(args);
      const local = this.field.at(args.gx * 1024, args.gy * 1024);
      if (local.engineDNA !== args.cityId) throw new Error('Cross-DNA road topology transition is not integrated; discover the other existing city root.');
      const parent = w.chunks.get(args.parentChunkId); const parentWeights = this.field.at(parent.worldOrigin.x, parent.worldOrigin.z).weights;
      return add({ ...args, growthContext: { ...args.growthContext, localDNA: { ...local, parentWeights, outcome: 'world-space spatial-dna/v1', explanation: 'Numerical parcel/building traits follow the source field; road graph strategy is selected, never interpolated.' } } });
    };
    this.refusals=new Map();this.candidateIndex = null; this.contexts.clear(); this.initialHash = this.stateHash();
  }
  stateHash(){
    this.networkIds??=new WeakMap();const g=this.growth;
    const chunks=[...g.world.chunks.values()].map(c=>{const n=g.layers.get(c.chunkId)?.city.network;if(n&&!this.networkIds.has(n))this.networkIds.set(n,networkIdentity(n));const sig=c.outputs?.signatures??{};return[c.chunkId,sig.height,sig.water,n?this.networkIds.get(n):null,sig.blocks,sig.parcels,sig.buildings,g.morph.get(c.chunkId)?.buildings.signature??null,g.overrides.get(c.chunkId)?.buildings.signature??null];}).sort((a,b)=>a[0].localeCompare(b[0]));
    const seams=[...g.seams.values()].map(c=>[c.seamId,c.signature,g.morph.get(c.seamId)?.buildings.signature??null,g.overrides.get(c.seamId)?.buildings.signature??null]).sort((a,b)=>a[0].localeCompare(b[0]));
    return fnv(JSON.stringify({configId:this.config.configId,chunks,seams}));
  }
  apply(input){const result=super.apply(input);if(result.accepted&&result.seams)this.refusals.set(result.event.id,result.seams.filter(s=>s.status==='refused'));return result;}
  undo(){const result=super.undo();const kept=new Set(this.events.map(e=>e.id));for(const id of this.refusals.keys())if(!kept.has(id))this.refusals.delete(id);return result;}
  integrationInfo(){return {...this.integration,refusedEvents:[...this.refusals].filter(([,s])=>s.length).map(([event,seams])=>({event,seams}))};}
  index() {
    if (this.candidateIndex) return this.candidateIndex;
    const g = this.growth; const primary = g.ex.originDNA; const rows = new Map();
    try {
      for (const dna of g.world.cities.keys()) {
        g.ex.originDNA = dna; this.candidateIndex = null;
        for (const c of super.index()) rows.set(c.parcel.id, c);
      }
    } finally { g.ex.originDNA = primary; }
    this.candidateIndex = [...rows.values()].sort((a, b) => a.parcel.id.localeCompare(b.parcel.id)); return this.candidateIndex;
  }
  reveal(input, position, direction, selectionMs) {
    const g = this.growth; const primary = g.ex.originDNA; const cities = g.ex.growth.cities;
    const selected = this.field.at(position.x, position.z).engineDNA;
    if (!g.world.cities.has(selected)) return { accepted: false, reason: 'No authoritative city root for this DNA.', stateHash: this.stateHash() };
    try { g.ex.originDNA = selected; g.ex.growth.cities = [selected]; return super.reveal(input, position, direction, selectionMs); }
    finally { g.ex.originDNA = primary; g.ex.growth.cities = cities; }
  }
  static replay(saved) {
    const s = new DiscoverySession(saved.config);
    if (s.initialHash !== saved.initialHash) throw new Error('Initial discovery geometry differs.');
    for (const e of saved.events) {
      const r = s.apply({ ...e, targetId: e.target.parcelId });
      if (!r.accepted || r.event.id !== e.id || r.stateHash !== e.resultHash) throw new Error(`Replay mismatch ${e.id}`);
    }
    if (s.stateHash() !== saved.resultHash) throw new Error('Discovery replay final hash differs.'); return s;
  }
}
