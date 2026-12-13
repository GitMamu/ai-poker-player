import { useMemo } from "react";
import { BIRSKOEPFLI, PROMENADE, RHINE, riverZ } from "../layout.js";
import { G, kit, type Part } from "../kit.js";
import { grass, paving } from "../textures.js";
import { kitToon, toon } from "../toon.js";
import { Inked } from "./common.js";
import { plate } from "./Ground.js";

const raised = (pts: [number, number][], top: number) => { const g = plate(pts, top); g.translate(0, top, 0); return g; };
const bank = (x: number) => riverZ(x) + RHINE.width / 2;

/**
 * The Birsköpfli: a lawn running down to the Rhine under big plane trees, people lying on towels,
 * stone steps into the water with swimmers drifting downstream, the buvette with umbrellas, a
 * barbecue, a ping-pong table and a slackline; at the east end the Birs's gravel mouth and its
 * footbridge; along the back a walkway with trees and lamps.
 */
export function Birskoepfli() {
  const B = BIRSKOEPFLI, R = B.birs, O = B.minX - 436;
  const m = useMemo(() => ({
    lawn: toon({ map: grass([1 / 4, 1 / 4]) }),
    walk: toon({ map: paving([1 / 2.4, 1 / 2.4], "#cfc5b2") }),
    gravel: toon({ color: "#b8ad98" }),
    water: toon({ color: "#4a8fd0" })
  }), []);
  const ground = useMemo(() => {
    const top = (x: number) => bank(x) + PROMENADE;
    return {
      lawn: raised([[B.minX, top(B.minX)], [R.minX - 1, top(R.minX - 1)], [R.minX - 1, B.back], [B.minX, B.back]], 0.08),
      east: raised([[R.maxX + 1, top(R.maxX + 1)], [B.maxX, top(B.maxX)], [B.maxX, B.back], [R.maxX + 1, B.back]], 0.08),
      walk: raised([[B.minX, B.walk.minZ], [B.maxX, B.walk.minZ], [B.maxX, B.walk.maxZ], [B.minX, B.walk.maxZ]], 0.1),
      path: raised([[B.minX + 4, top(B.minX + 4) + 1], [R.minX - 4, B.back - 6], [R.minX - 4, B.back - 3.6], [B.minX + 4, top(B.minX + 4) + 3.4]], 0.11),
      // The Birs: from the street behind down to the Rhine, a gravel head where it meets the river.
      birs: raised([[R.minX, bank(R.minX) - 2], [R.maxX, bank(R.maxX) - 2], [R.maxX, R.maxZ], [R.minX, R.maxZ]], 0.06),
      gravel: raised([[R.minX - 6, bank(R.minX - 6) + 0.5], [R.minX, bank(R.minX) - 1], [R.minX, bank(R.minX) + 6], [R.minX - 6, bank(R.minX - 6) + 4]], 0.12)
    };
  }, [B, R]);

  const geo = useMemo(() => {
    const k: Part[] = [], glow: Part[] = [];
    const box = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, color: string, to = k) =>
      to.push({ geometry: G.box, color, position: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], scale: [x1 - x0, y1 - y0, z1 - z0] });
    const greens = ["#3f7a4a", "#4f8a3c", "#2f6a44", "#5b9a4a"];
    const plane = (x: number, z: number, s: number, g: number) => {
      k.push({ geometry: G.cyl, color: "#8a7a62", position: [x, 1.8 * s, z], scale: [0.32 * s, 3.6 * s, 0.32 * s] });
      k.push({ geometry: G.sphere, color: greens[g % 4]!, position: [x, 5 * s, z], scale: [3.6 * s, 2.8 * s, 3.6 * s] });
      k.push({ geometry: G.sphere, color: greens[(g + 1) % 4]!, position: [x + 1.2 * s, 6 * s, z - 0.8 * s], scale: [2.4 * s, 2 * s, 2.4 * s] });
    };
    const person = (x: number, y: number, z: number, shirt: string, sitting = false) => {
      k.push({ geometry: G.box, color: shirt, position: [x, y + (sitting ? 0.35 : 0.7), z], scale: [0.42, sitting ? 0.7 : 1.2, 0.3] });
      k.push({ geometry: G.sphere, color: "#e0b48a", position: [x, y + (sitting ? 0.95 : 1.55), z], scale: [0.34, 0.34, 0.34] });
    };
    const lamp = (x: number, z: number) => {
      k.push({ geometry: G.cyl, color: "#2b2c33", position: [x, 2.3, z], scale: [0.1, 4.6, 0.1] });
      glow.push({ geometry: G.sphere, color: "#fff2c8", position: [x, 4.7, z], scale: [0.42, 0.42, 0.42] });
    };
    const towel = ["#d0243a", "#f2c94c", "#2f6b9a", "#2f8f4e", "#e86da0", "#f2efe6", "#f28c1a"];
    const shirts = ["#d0243a", "#2f6b9a", "#f2efe6", "#2b2c33", "#f2c94c", "#2f8f4e"];

    // Plane trees: a loose row along the walkway, clusters on the lawn, shade by the buvette.
    for (let x = B.minX + 5, j = 0; x < R.minX - 3; x += 9, j++) plane(x, B.back - 2.5, 0.9 + (j % 3) * 0.1, j);
    for (const [x, z, s] of [[448, -36, 1.2], [456, -30, 1], [474, -40, 1.1], [506, -24, 1.2], [514, -38, 1], [528, -30, 1.1], [535, -44, 0.9], [553, -34, 0.9], [555, -24, 1]] as const) plane(x + O, z, s, Math.round(x));

    // People on towels across the lawn, some sitting, picnic blankets.
    for (let i = 0; i < 26; i++) {
      const x = B.minX + 6 + ((i * 37) % (R.minX - B.minX - 12)), zTop = bank(x) + PROMENADE + 3;
      const z = zTop + ((i * 13) % Math.max(4, Math.floor(B.back - 4 - zTop)));
      box(x - 0.9, x + 0.9, z - 0.5, z + 0.5, 0.09, 0.13, towel[i % 7]!);
      if (i % 3 === 0) person(x, 0.1, z, shirts[i % 6]!, true);
      else if (i % 3 === 1) box(x - 0.8, x + 0.8, z - 0.2, z + 0.2, 0.13, 0.4, "#e0b48a");
    }
    for (const [x0, z] of [[466, -28], [520, -28]] as const) {
      const x = x0 + O;
      box(x - 1.6, x + 1.6, z - 1.2, z + 1.2, 0.09, 0.13, "#e8e2d6");
      box(x - 0.5, x + 0.1, z - 0.3, z + 0.3, 0.13, 0.5, "#8a6a4a");
      person(x - 1.2, 0.1, z + 1.6, "#2f6b9a", true); person(x + 1.2, 0.1, z - 1.6, "#d0243a", true);
    }

    // The buvette: a timber kiosk with a lit hatch, umbrellas and tables in front, the queue.
    {
      const { x, z } = B.buvette;
      box(x - 4, x + 4, z - 2.5, z + 2.5, 0, 3.4, "#a87c52");
      box(x - 4.6, x + 4.6, z - 3.1, z + 3.1, 3.4, 3.8, "#4a4f5c");
      box(x - 2.5, x + 2.5, z - 2.56, z - 2.52, 1.2, 2.6, "#ffe2a0", glow);
      box(x - 3, x + 3, z - 3.6, z - 2.5, 1.1, 1.25, "#e8e2d6");
      for (let i = 0; i < 5; i++) {
        const ux = x - 9 + i * 4.5, uz = z - 8 - (i % 2) * 2.5, c = ["#d0243a", "#f2efe6", "#f2c94c"][i % 3]!;
        k.push({ geometry: G.cyl, color: "#3a3e48", position: [ux, 1.2, uz], scale: [0.06, 2.4, 0.06] });
        k.push({ geometry: G.cone, color: c, position: [ux, 2.6, uz], scale: [2.2, 0.55, 2.2] });
        k.push({ geometry: G.cyl, color: "#e8e2d6", position: [ux, 0.75, uz], scale: [0.8, 0.06, 0.8] });
        person(ux + 1, 0, uz, shirts[i % 6]!, true);
      }
      for (let i = 0; i < 3; i++) person(x - 1 + i * 1.1, 0, z - 4.4 - i * 0.6, shirts[(i + 2) % 6]!);
    }

    // Barbecue, ping-pong table, a slackline between two planes.
    box(462 + O, 463.4 + O, -23, -22, 0, 0.9, "#3a3e48"); glow.push({ geometry: G.box, color: "#ff8a3f", position: [462.7 + O, 0.95, -22.5], scale: [1, 0.06, 0.6] });
    person(464.2 + O, 0, -22.4, "#2b2c33");
    box(537 + O, 539.8 + O, -24, -22.4, 0.7, 0.8, "#2f6b9a"); box(538.35 + O, 538.45 + O, -24, -22.4, 0.8, 0.95, "#f2efe6");
    for (const s of [-1, 1]) k.push({ geometry: G.box, color: "#3a3e48", position: [538.4 + O, 0.35, -23.2 + s * 0.6], scale: [2.4, 0.7, 0.08] });
    person(536.2 + O, 0, -23.2, "#f2c94c"); person(540.6 + O, 0, -23.2, "#d0243a");
    box(506 + O, 514 + O, -24.06, -23.94, 1, 1.06, "#f2c94c"); person(510 + O, 1.0, -24, "#2f8f4e");

    // Benches along the promenade, lamps along the walkway.
    for (let x = B.minX + 6; x < R.minX - 4; x += 14) { const z = bank(x) + PROMENADE + 1; box(x, x + 2.4, z - 0.3, z + 0.3, 0.1, 0.55, "#8a6a4a"); box(x, x + 2.4, z + 0.25, z + 0.35, 0.55, 1.1, "#8a6a4a"); }
    for (let x = B.minX + 2; x < B.maxX; x += 16) lamp(x, B.walk.maxZ + 0.6);
    for (let x = B.minX + 10, i = 0; x < B.maxX; x += 21, i++) person(x, 0.1, B.walk.minZ + 2 + (i % 2) * 2, shirts[i % 6]!);

    // The swimming steps into the Rhine: broad stone treads, people sitting on them, swimmers and
    // their bright Wickelfisch bags drifting downstream.
    {
      const S = B.steps;
      for (let x0 = S.minX; x0 < S.maxX; x0 += 8) {
        const x1 = Math.min(x0 + 8, S.maxX), zb = bank((x0 + x1) / 2);
        for (let i = 0; i < 5; i++) { const z1 = zb - 0.6 - i * 1.2, top = 0.15 - i * 0.42; box(x0, x1, z1 - 1.2, z1 + 0.6, RHINE.bed, top, i % 2 ? "#b9ad98" : "#c6baa4"); }
      }
      for (let i = 0; i < 12; i++) {
        const x = S.minX + 3 + i * 6, row = i % 3, z = bank(x) - 0.3 - row * 1.2, y = 0.15 - row * 0.42;
        box(x - 0.9, x + 0.9, z - 0.5, z + 0.5, y, y + 0.05, towel[i % 7]!);
        if (i % 2 === 0) person(x, y, z, shirts[i % 6]!, true);
      }
      const bag = ["#2f8f4e", "#f2c94c", "#d0243a", "#2f6b9a", "#f28c1a"];
      for (let i = 0; i < 14; i++) {
        const x = 420 + O + i * 10 + (i % 3) * 3, z = bank(x) - 4 - ((i * 7) % 9);
        k.push({ geometry: G.sphere, color: "#e0b48a", position: [x, RHINE.water + 0.2, z], scale: [0.36, 0.36, 0.36] });
        k.push({ geometry: G.sphere, color: bag[i % bag.length]!, position: [x - 0.8, RHINE.water + 0.25, z + 0.4], scale: [1.1, 0.55, 0.7] });
      }
    }

    // The Birs: stone banks, a timber footbridge where the walkway crosses, a few stones in the
    // water, and the road bridge at the back.
    {
      for (const x of [R.minX - 0.4, R.maxX]) box(x, x + 0.4, bank(x) - 1, R.maxZ, -0.2, 0.4, "#a89c86");
      box(R.minX - 1, R.maxX + 1, B.walk.minZ, B.walk.maxZ, 0.9, 1.3, "#8a6a4a");
      for (const z of [B.walk.minZ, B.walk.maxZ]) box(R.minX - 1, R.maxX + 1, z - 0.08, z + 0.08, 1.3, 2.3, "#5d616b");
      box(R.minX - 1, R.maxX + 1, R.maxZ - 6, R.maxZ, 0.4, 1.4, "#9a958c");
      for (const [x, z] of [[544, -40], [548, -30], [546, -4], [549, -52]] as const) k.push({ geometry: G.sphere, color: "#9a958c", position: [x - 542 + R.minX, 0.15, z], scale: [0.9, 0.4, 0.7] });
      person(R.minX - 3, 0.12, bank(R.minX - 3) + 2.5, "#f2efe6", true);
      person(R.minX - 4.4, 0.12, bank(R.minX - 4) + 3.4, "#e86da0", true);
    }
    // Along the railway: the park ends at a low stone retaining wall, the embankment's cut, with
    // a coping on top, ivy down its face and a few people sitting on it.
    {
      const x0 = B.minX - 2.6, x1 = B.minX, z0 = bank(B.minX) + 0.5, z1 = B.walk.maxZ;
      box(x0, x1, z0, z1, -0.2, 2.4, "#b8ad98");
      box(x0 - 0.2, x1 + 0.2, z0, z1, 2.4, 2.7, "#d6cdbb");
      for (let z = z0 + 0.8; z < z1 - 0.5; z += 1.6) box(x1 + 0.01, x1 + 0.03, z, z + 0.08, 0.2, 2.3, "#a39880");
      for (let z = z0 + 3, i = 0; z < z1 - 3; z += 7, i++) box(x1 + 0.02, x1 + 0.14, z, z + 2.4 + (i % 2), 0.4 + (i % 3) * 0.3, 2.3, "#3f7a4a");
      for (const z of [z0 + 8, z0 + 19]) person(x1 - 0.6, 2.7, z, "#2f6b9a", true);
    }
    return { props: kit(k), glow: kit(glow) };
  }, [B, R]);

  return (
    <group>
      <mesh geometry={ground.lawn} material={m.lawn} receiveShadow />
      <mesh geometry={ground.east} material={m.lawn} receiveShadow />
      <mesh geometry={ground.walk} material={m.walk} receiveShadow />
      <mesh geometry={ground.path} material={m.walk} receiveShadow />
      <mesh geometry={ground.birs} material={m.water} receiveShadow />
      <mesh geometry={ground.gravel} material={m.gravel} receiveShadow />
      <Inked geometry={geo.props} material={kitToon} />
      <mesh geometry={geo.glow}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
    </group>
  );
}
