import { fnv } from '../directional-growth/growthIntent.js';
// NetworkGraph's legacy summary includes engine-dependent Math.atan2 output. Geometry identity instead covers all
// original node coordinates, topology, widths, kinds and full edge point lists. Nothing is rounded or moved.
export function networkIdentity(network){return fnv(JSON.stringify({nodes:network.nodes,edges:network.edges.map(({axisDeg,length,straightness,...geometry})=>geometry)}));}
