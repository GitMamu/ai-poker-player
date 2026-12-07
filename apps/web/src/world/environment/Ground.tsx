import { useMemo } from "react";
import * as THREE from "three";
import {
  BADISCHER, BAHNHOFSTRASSE, BARFI, STEINENBERG, CASINO, CROSS_STREETS, GUNDELI, GUNDELI_BLOCKS, GUNDELI_STREETS, KASERNE, ROCHE, FHMM, FOUNTAIN, MAP, MARKTPLATZ, MUENSTER, PARK, RAILWAY, RHINE, ROUNDABOUT, ROUNDABOUTS, STATION, STREET, riverBank, riverZ
} from "../layout.js";
import { G, kit, type Part } from "../kit.js";
import { asphalt, grass, paving, PALETTE } from "../textures.js";
import { kitToon, toon } from "../toon.js";
import { Inked } from "./common.js";

const KERB = 0.15;
/** Kleinbasel's own street, parallel to the river between its two rows of blocks. */
export const KLEINBASEL_STREET = { minX: -62, maxX: MAP.maxX, z: -108, halfWidth: 4 } as const;
/** The road from the main street down to the station. */
export const STATION_ROAD = { x: 60, halfWidth: 4 } as const;

/** A flat slab of ground with its top painted and its sides inked: road, pavement, lawn. */
function Slab({ minX, maxX, minZ, maxZ, height, top, side = PALETTE.kerb, y = 0 }: {
  minX: number; maxX: number; minZ: number; maxZ: number; height: number; top: THREE.Material; side?: string; y?: number;
}) {
  const geometry = useMemo(() => new THREE.BoxGeometry(maxX - minX, height, maxZ - minZ), [minX, maxX, minZ, maxZ, height]);
  const materials = useMemo(() => {
    const s = toon({ color: side });
    return [s, s, top, s, s, s];
  }, [top, side]);
  return <Inked geometry={geometry} material={materials} position={[(minX + maxX) / 2, y + height / 2, (minZ + maxZ) / 2]} shadows={false} />;
}

/**
 * A flat outline in plan (x, z), extruded downwards from y = 0 by `depth`. The cap carries
 * map-space UVs in metres, so a texture's repeat is "tiles per metre".
 */
export function plate(points: readonly (readonly [number, number])[], depth: number) {
  const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, -depth, 0);
  return geometry;
}

/** The stretches of a north–south street's pavement at x from z0 to z1 that no roundabout covers. */
function spans(x: number, z0: number, z1: number): [number, number][] {
  const cut = ROUNDABOUTS.filter((o) => Math.abs(o.x - x) < 1).map((o) => [o.z - ROUNDABOUT.r - 0.4, o.z + ROUNDABOUT.r + 0.4] as const).sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  let from = z0;
  for (const [a, b] of cut) { if (a > from) out.push([from, Math.min(a, z1)]); from = Math.max(from, b); }
  if (from < z1) out.push([from, z1]);
  return out;
}

export function Ground() {
  const m = useMemo(() => ({
    // The city floor: paved streets and courtyards everywhere between the houses.
    lawn: toon({ map: paving([1 / 3.2, 1 / 3.2], "#80828f") }),
    quay: toon({ color: PALETTE.sandstone }),
    road: toon({ map: asphalt([1, 12]) }),
    roadX: toon({ map: asphalt([(STREET.maxX - STREET.minX) / 8, 10 / 8]) }),
    pavement: toon({ map: paving([(STREET.maxX - STREET.minX) / 2.4, 1]) }),
    walk: toon({ map: paving([1, 30]) }),
    square: toon({ map: paving([12, 8], "#c8a89a") }),
    plaza: toon({ map: paving([(FHMM.plaza.maxX - FHMM.plaza.minX) / 3, 2], PALETTE.plaza) }),
    forecourt: toon({ map: paving([10, 10], "#b8b2a8") }),
    campus: toon({ map: paving([30, 20], "#d9dade") }),
    gravel: toon({ map: paving([60, 4], "#77717a") }),
    park: toon({ map: grass([3, 3]) }),
    path: toon({ map: paving([1, 4], PALETTE.plaza) })
  }), []);

  /** The two banks: Grossbasel south and west of the river, Kleinbasel north and east of it. */
  const banks = useMemo(() => ({
    gross: plate([...riverBank(1), [MAP.minX, MAP.minZ], [MAP.minX, MAP.maxZ], [MAP.maxX, MAP.maxZ]], MAP.depth),
    klein: plate([...riverBank(-1), [MAP.maxX, MAP.minZ]], MAP.depth)
  }), []);

  /** Tram rails down the main street, zebra crossings, and the railway's tracks. */
  const markings = useMemo(() => {
    const length = STREET.maxX - STREET.minX - 1, cx = (STREET.minX + STREET.maxX) / 2;
    const parts: Part[] = [-2.2, -1.2, 1.2, 2.2].map((z) => ({ geometry: G.box, color: "#c9ccd6", position: [cx, 0.02, z], scale: [length, 0.03, 0.12] }));
    const zebra = (x: number): Part[] => Array.from({ length: 7 }, (_, i) => ({ geometry: G.box, color: "#f2efe6", position: [x, 0.015, -4.2 + i * 1.4], scale: [3, 0.02, 0.7] }));
    parts.push(...zebra(FHMM.door[0] + 6), ...zebra(-32), ...zebra(STATION_ROAD.x + 8));
    for (let i = 0; i < 4; i++) for (const off of [-0.7, 0.7]) {
      parts.push({ geometry: G.box, color: "#c9ccd6", position: [0, 0.14, RAILWAY.minZ + 2.6 + i * 3.6 + off], scale: [MAP.maxX - MAP.minX, 0.08, 0.14] });
    }
    for (let x = MAP.minX + 1; x < MAP.maxX; x += 2.2) for (let i = 0; i < 4; i++) {
      parts.push({ geometry: G.box, color: "#5a4a40", position: [x, 0.1, RAILWAY.minZ + 2.6 + i * 3.6], scale: [0.5, 0.06, 2.2] });
    }
    return kit(parts);
  }, []);

  const south = STREET.halfWidth, north = -STREET.halfWidth, pave = STREET.pavement, edge = north - pave - 0.6;
  return (
    <group>
      <Inked geometry={banks.gross} material={[m.lawn, m.quay]} shadows={false} />
      <Inked geometry={banks.klein} material={[m.lawn, m.quay]} shadows={false} />

      {/* The main street: the road, then a kerb-high pavement on each side. */}
      <Slab minX={STREET.minX} maxX={STREET.maxX} minZ={north} maxZ={south} height={0.02} top={m.roadX} />
      <Slab minX={STREET.minX} maxX={STREET.maxX} minZ={south} maxZ={south + pave + 0.6} height={KERB} top={m.pavement} />
      <Slab minX={STREET.minX} maxX={STREET.maxX} minZ={edge} maxZ={north} height={KERB} top={m.pavement} />

      {/* Streets north to the bridges, then on through Kleinbasel to the edge of the map. */}
      {CROSS_STREETS.map((c) => {
        const bankSouth = riverZ(c.x) + RHINE.width / 2 - 1, bankNorth = riverZ(c.x) - RHINE.width / 2 + 1;
        const w = c.halfWidth, p = c.pavement;
        return (
          <group key={c.x}>
            <Slab minX={c.x - w} maxX={c.x + w} minZ={bankSouth} maxZ={edge} height={0.02} top={m.road} />
            <Slab minX={c.x - w - p} maxX={c.x - w} minZ={bankSouth} maxZ={edge} height={KERB} top={m.walk} />
            <Slab minX={c.x + w} maxX={c.x + w + p} minZ={bankSouth} maxZ={edge} height={KERB} top={m.walk} />
            <Slab minX={c.x - w} maxX={c.x + w} minZ={MAP.minZ} maxZ={bankNorth} height={0.02} top={m.road} />
            {/* Pavements, broken where a roundabout's ring takes over. */}
            {spans(c.x, MAP.minZ, bankNorth).map(([z0, z1]) => (
              <group key={z0}>
                <Slab minX={c.x - w - p} maxX={c.x - w} minZ={z0} maxZ={z1} height={KERB} top={m.walk} />
                <Slab minX={c.x + w} maxX={c.x + w + p} minZ={z0} maxZ={z1} height={KERB} top={m.walk} />
              </group>
            ))}
          </group>
        );
      })}
      <Slab minX={KLEINBASEL_STREET.minX} maxX={KLEINBASEL_STREET.maxX} minZ={KLEINBASEL_STREET.z - KLEINBASEL_STREET.halfWidth} maxZ={KLEINBASEL_STREET.z + KLEINBASEL_STREET.halfWidth} height={0.03} top={m.roadX} />
      {/* Gundeli: its grid of streets with pavements, and green courtyards inside the blocks. */}
      {GUNDELI_STREETS.map((st, i) => (
        <group key={`g${i}`}>
          <Slab minX={st.minX} maxX={st.maxX} minZ={st.minZ} maxZ={st.maxZ} height={0.02} top={m.road} />
          {st.maxX - st.minX > st.maxZ - st.minZ ? (
            <>
              <Slab minX={st.minX} maxX={st.maxX} minZ={st.minZ - 0.2} maxZ={st.minZ + 1.6} height={KERB} top={m.walk} />
              <Slab minX={st.minX} maxX={st.maxX} minZ={st.maxZ - 1.6} maxZ={st.maxZ + 0.2} height={KERB} top={m.walk} />
            </>
          ) : (
            <>
              <Slab minX={st.minX - 0.2} maxX={st.minX + 1.6} minZ={st.minZ} maxZ={st.maxZ} height={KERB} top={m.walk} />
              <Slab minX={st.maxX - 1.6} maxX={st.maxX + 0.2} minZ={st.minZ} maxZ={st.maxZ} height={KERB} top={m.walk} />
            </>
          )}
        </group>
      ))}
      {GUNDELI_BLOCKS.map((b, i) => (
        <Slab key={`c${i}`} minX={b.minX + GUNDELI.depth} maxX={b.maxX - GUNDELI.depth} minZ={b.minZ + GUNDELI.depth} maxZ={b.maxZ - GUNDELI.depth} height={0.1} top={m.park} />
      ))}
      {/* Steinenberg and the station street, with pavements; the Barfüsserplatz. */}
      {(() => {
        const sb = STEINENBERG, bs = BAHNHOFSTRASSE, P = BARFI.plaza;
        return (
          <group>
            <Slab minX={sb.minX} maxX={sb.maxX + 4} minZ={sb.z - sb.halfWidth} maxZ={sb.z + sb.halfWidth} height={0.02} top={m.road} />
            <Slab minX={sb.minX} maxX={sb.maxX} minZ={sb.z + sb.halfWidth} maxZ={sb.z + sb.halfWidth + sb.pavement} height={KERB} top={m.walk} />
            <Slab minX={sb.minX} maxX={P.minX} minZ={sb.z - sb.halfWidth - sb.pavement} maxZ={sb.z - sb.halfWidth} height={KERB} top={m.walk} />
            <Slab minX={P.maxX} maxX={sb.maxX} minZ={sb.z - sb.halfWidth - sb.pavement} maxZ={sb.z - sb.halfWidth} height={KERB} top={m.walk} />
            <Slab minX={bs.x - bs.halfWidth} maxX={bs.x + bs.halfWidth} minZ={bs.minZ} maxZ={bs.maxZ} height={0.02} top={m.road} />
            <Slab minX={bs.x - bs.halfWidth - bs.pavement} maxX={bs.x - bs.halfWidth} minZ={bs.minZ + sb.pavement} maxZ={bs.maxZ} height={KERB} top={m.walk} />
            <Slab minX={bs.x + bs.halfWidth} maxX={bs.x + bs.halfWidth + bs.pavement} minZ={bs.minZ + sb.pavement} maxZ={bs.maxZ} height={KERB} top={m.walk} />
            <Slab minX={P.minX} maxX={P.maxX} minZ={P.minZ} maxZ={P.maxZ} height={KERB} top={m.square} />
          </group>
        );
      })()}
      {/* Schwarzwaldallee, in front of the Badischer Bahnhof: road and pavements. */}
      {(() => {
        const st = BADISCHER.street, w = st.halfWidth, p = st.pavement;
        return (
          <group>
            <Slab minX={st.x - w} maxX={st.x + w} minZ={st.minZ} maxZ={st.maxZ + 4} height={0.02} top={m.road} />
            <Slab minX={st.x - w - p} maxX={st.x - w} minZ={st.minZ} maxZ={st.maxZ} height={KERB} top={m.walk} />
            <Slab minX={st.x + w} maxX={st.x + w + p} minZ={st.minZ} maxZ={st.maxZ} height={KERB} top={m.walk} />
          </group>
        );
      })()}
      <Slab minX={STATION_ROAD.x - STATION_ROAD.halfWidth} maxX={STATION_ROAD.x + STATION_ROAD.halfWidth} minZ={south + pave + 0.6} maxZ={STATION.minZ - 10} height={0.02} top={m.road} />

      {/* Squares: the Marktplatz, the Münsterplatz, the station forecourt, FHMM's plaza, the casino's forecourt. */}
      <Slab minX={MARKTPLATZ.minX} maxX={MARKTPLATZ.maxX} minZ={MARKTPLATZ.minZ} maxZ={MARKTPLATZ.maxZ} height={KERB} top={m.square} />
      <Slab minX={MUENSTER.minX - 4} maxX={MUENSTER.maxX + 2} minZ={MUENSTER.maxZ} maxZ={edge} height={KERB} top={m.square} />
      <Slab minX={STATION.minX - 4} maxX={STATION.maxX + 4} minZ={STATION.minZ - 10} maxZ={STATION.minZ} height={KERB} top={m.forecourt} />
      <Slab minX={FHMM.plaza.minX} maxX={FHMM.plaza.maxX} minZ={FHMM.plaza.minZ} maxZ={FHMM.plaza.maxZ} height={KERB + 0.02} top={m.plaza} />
      <Slab minX={STREET.maxX} maxX={CASINO.center[0] + CASINO.depth / 2 + 6} minZ={-18} maxZ={18} height={KERB} top={m.forecourt} />

      {/* The Roche campus: pale stone grounds either side of the street. */}
      <Slab minX={ROCHE.area.minX} maxX={ROCHE.area.maxX} minZ={ROCHE.area.minZ} maxZ={KLEINBASEL_STREET.z - KLEINBASEL_STREET.halfWidth} height={0.06} top={m.campus} />
      <Slab minX={ROCHE.area.minX} maxX={ROCHE.area.maxX} minZ={KLEINBASEL_STREET.z + KLEINBASEL_STREET.halfWidth} maxZ={ROCHE.area.maxZ} height={0.06} top={m.campus} />

      {/* The park: lawn with a cross of paths and the fountain in the middle. */}
      {/* The Kasernenareal park at the end of the Kleinbasel street: lawn, paths crossing it, a pond. */}
      <Slab minX={KASERNE.minX} maxX={KASERNE.maxX} minZ={KASERNE.minZ} maxZ={KASERNE.maxZ} height={0.2} top={m.park} side={PALETTE.sandstone} />
      <Slab minX={-62} maxX={-58} minZ={KASERNE.minZ + 0.3} maxZ={KASERNE.maxZ + 4} height={0.22} top={m.path} />
      <Slab minX={KASERNE.minX + 0.3} maxX={KASERNE.maxX - 0.3} minZ={(KASERNE.minZ + KASERNE.maxZ) / 2 - 2} maxZ={(KASERNE.minZ + KASERNE.maxZ) / 2 + 2} height={0.22} top={m.path} />
      <mesh position={[KASERNE.pond.x, 0.23, KASERNE.pond.z]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[KASERNE.pond.r, 32]} />
        <meshBasicMaterial color="#3d6fb8" />
      </mesh>
      <Slab minX={PARK.minX} maxX={PARK.maxX} minZ={PARK.minZ} maxZ={PARK.maxZ} height={0.2} top={m.park} side={PALETTE.sandstone} />
      <Slab minX={PARK.minX + 0.2} maxX={PARK.maxX - 0.2} minZ={FOUNTAIN.z - 1} maxZ={FOUNTAIN.z + 1} height={0.22} top={m.path} />
      <Slab minX={FOUNTAIN.x - 1} maxX={FOUNTAIN.x + 1} minZ={PARK.minZ + 0.2} maxZ={PARK.maxZ - 0.2} height={0.22} top={m.path} />

      {/* The railway: a gravel bed with four tracks right across the map. */}
      <Slab minX={MAP.minX} maxX={MAP.maxX} minZ={RAILWAY.minZ} maxZ={RAILWAY.maxZ} height={0.08} top={m.gravel} side="#5e5966" />
      <mesh geometry={markings} material={kitToon} receiveShadow />
    </group>
  );
}
