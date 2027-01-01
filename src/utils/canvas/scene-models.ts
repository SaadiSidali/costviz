import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { services } from "../../config/catalog";
import type { Kind } from "../../config/catalog";

export function serviceModelShape(kind: Kind) {
  const service = services[kind];
  if (kind === "users" || service.billing === "seats") return "clients";
  if (service.billing === "llm") return "ai";
  if (service.billing === "cluster") return "cluster";
  if (["fargate", "containerapps", "cloudruninstance", "cloudrun"].includes(kind)) return "containers";
  if (["lambda", "workers", "serverless"].includes(service.billing)) return "function";
  if (["cloudfront", "cfcdn", "frontdoor", "cloudcdn"].includes(kind)) return "edge";
  switch (service.category) {
    case "Database": return "database";
    case "Storage": return ["s3", "r2", "object"].includes(service.billing) ? "bucket" : "disks";
    case "Cache": return "memory";
    case "Messaging": return "queue";
    case "Search": return "search";
    case "Analytics": return "analytics";
    case "Observability": return "monitor";
    case "DNS & discovery": return "globe";
    case "Networking":
    case "Private network": return "router";
    default: return "server";
  }
}

export function createServiceModel(kind: Kind, id: string, color: string, tint: string, role?: string) {
  const shape = serviceModelShape(kind);
  const model = new THREE.Group();
  model.name = shape;
  const materials = {
    shell: new THREE.MeshStandardMaterial({ color: "#dbe3eb", metalness: 0.38, roughness: 0.38 }),
    dark: new THREE.MeshStandardMaterial({ color: "#172947", metalness: 0.25, roughness: 0.55 }),
    accent: new THREE.MeshStandardMaterial({ color, emissive:color,emissiveIntensity:.28, metalness: 0.18, roughness: 0.4 }),
    soft: new THREE.MeshStandardMaterial({ color: tint, roughness: 0.55 }),
    light: new THREE.MeshStandardMaterial({ color: "#f9fcff", roughness: 0.45 }),
    led: new THREE.MeshStandardMaterial({ color: role === "standby" ? "#f3bd58" : "#72e4c1", emissive: role === "standby" ? "#73501d" : "#184b41", emissiveIntensity: 1.4 }),
  };
  const parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const part = (geometry: THREE.BufferGeometry, material: keyof typeof materials, x = 0, y = 0, z = 0) => {
    geometry.translate(x, y, z);
    const key = materials[material];
    const geometries = parts.get(key) ?? [];
    geometries.push(geometry);
    parts.set(key, geometries);
  };
  const box = (w: number, h: number, d: number) => Math.min(w,h,d)>=.09?new RoundedBoxGeometry(w,h,d,1,.075):new THREE.BoxGeometry(w, h, d);
  const cylinder = (r: number, h: number) => new THREE.CylinderGeometry(r, r, h, 40);
  const sphere = (r: number) => new THREE.SphereGeometry(r, 32, 18);
  const ring = (r: number, tube = 0.035) => new THREE.TorusGeometry(r, tube, 8, 40);
  const stroke = (x1: number, y1: number, x2: number, y2: number, z: number, material: keyof typeof materials) => {
    part(box(Math.hypot(x2 - x1, y2 - y1), 0.045, 0.045).rotateZ(Math.atan2(y2 - y1, x2 - x1)), material, (x1 + x2) / 2, (y1 + y2) / 2, z);
  };
  part(box(2.65,.14,1.7),"dark",0,.09);
part(box(2.56,.036,1.60),"accent",0,.165);
part(box(2.52,.10,1.56),"dark",0,.218);
for(const x of [-1.1,1.1]) part(box(.045,.012,.96),"led",x,.27);
for(let i=0;i<4;i++)part(box(.1,.032,.02),"led",.57+i*.16,.09,.85);

  switch (shape) {
    case "server": {
      part(box(1.55, 1.55, 1.05), "shell", 0, 0.95);
      part(box(1.34, 1.32, 0.06), "dark", 0, 0.98, 0.56);
      for (let i = 0; i < 4; i++) {
        const y = 0.49 + i * 0.32;
        part(box(1.15, 0.23, 0.07), "accent", 0, y, 0.61);
        part(box(0.57, 0.075, 0.025), "dark", -0.14, y, 0.66);
        part(sphere(0.035), "led", 0.45, y, 0.67);
      }
      break;
    }
    case "database": {
      for (let i = 0; i < 3; i++) {
        const y = 0.44 + i * 0.38;
        part(cylinder(.72,.33),"accent",0,y);
part(cylinder(.70,.07),"dark",0,y+.19);
for(let j=0;j<3;j++)part(sphere(.034),"led",.10*j,y,.72-.014*j);
        part(ring(0.72,.024).rotateX(Math.PI / 2), "shell", 0, y + 0.16);
      }
      part(cylinder(0.62, 0.035), "soft", 0, 1.4);
      part(sphere(0.055), "led", 0.38, 0.47, 0.63);
      if (role === "read-replica" || role === "standby")
        part(box(0.28, 0.12, 0.06), "accent", -0.28, 0.47, 0.7);
      break;
    }
    case "bucket": {
      part(new THREE.CylinderGeometry(.78,.59,1.05,40),"accent",0,.79);
part(cylinder(.75,.03),"dark",0,1.32);
for(const y of [.42,1.19])part(ring(.6+(y-.27)*.18,.025).rotateX(Math.PI/2),"shell",0,y);
      part(ring(0.78, 0.055).rotateX(Math.PI / 2), "light", 0, 1.32);
      part(box(0.55, 0.55, 0.1).rotateZ(-0.18), "light", -0.17, 1.49);
      part(box(0.45, 0.45, 0.1).rotateZ(0.22), "shell", 0.24, 1.43, 0.11);
      part(box(0.32, 0.17, 0.025), "accent", 0.24, 1.51, 0.18);
      break;
    }
    case "disks": {
      part(box(1.95, 0.9, 1.1), "shell", 0, 0.67);
      for (let i = 0; i < 3; i++) {
        const x = (i - 1) * 0.57;
        part(box(0.44, 0.67, 0.08), "dark", x, 0.7, 0.59);
        part(box(0.3, 0.07, 0.06), "accent", x, 0.5, 0.66);
        part(sphere(0.03), "led", x, 0.9, 0.66);
      }
      break;
    }
    case "memory":
    case "ai": {
      part(box(1.85, 0.13, 1.1), "accent", 0, 0.4);
      for (let i = 0; i < 8; i++)
        for (const z of [-0.58, 0.58]) part(box(0.1, 0.05, 0.15), "shell", -0.73 + i * 0.21, 0.37, z);
      if (shape === "memory") {
        for (let i = 0; i < 4; i++) part(box(0.32, 0.2, 0.55), "dark", -0.63 + i * 0.42, 0.57);
      } else {
        part(box(0.95, 0.34, 0.8), "dark", 0, 0.63);
        part(box(0.72, 0.06, 0.58), "shell", 0, 0.83);
        part(sphere(0.15), "led", 0, 0.99);
        for (const x of [-0.67, 0.67])
          for (const z of [-0.32, 0.32]) part(cylinder(0.09, 0.08), "led", x, 0.53, z);
      }
      break;
    }
    case "queue": {
      for (const z of [-0.3, 0.3]) part(box(2.1, 0.12, 0.08), "dark", 0, 0.4, z);
      for (let i = 0; i < 3; i++) {
        const x = (i - 1) * 0.65;
        part(box(0.53, 0.66, 0.18), "shell", x, 0.82);
        part(box(0.48, 0.57, 0.03), "light", x, 0.82, 0.11);
        stroke(x - 0.2, 1.05, x, 0.86, 0.14, "accent");
        stroke(x, 0.86, x + 0.2, 1.05, 0.14, "accent");
      }
      break;
    }
    case "router": {
      part(box(1.95, 0.46, 1.05), "shell", 0, 0.49);
      part(box(1.82, 0.3, 0.04), "accent", 0, 0.5, 0.55);
      for (let i = 0; i < 6; i++) part(box(0.18, 0.14, 0.06), "dark", -0.64 + i * 0.25, 0.52, 0.59);
      for (const x of [-0.72, 0.72]) {
        part(cylinder(0.035, 0.7), "dark", x, 1.03, -0.34);
        part(sphere(0.055), "accent", x, 1.4, -0.34);
      }
      break;
    }
    case "globe":
    case "edge": {
      if (shape === "globe") {
        part(sphere(0.6), "soft", 0, 1);
        part(ring(0.61).rotateX(Math.PI / 2), "accent", 0, 1);
        part(ring(0.61), "accent", 0, 1);
        part(ring(0.61).rotateY(Math.PI / 2), "accent", 0, 1);
      } else {
        part(cylinder(.59,.14),"accent",0,.34);
part(sphere(.61),"accent",0,1.08);
for(let i=0;i<5;i++)part(ring(.62,.013).rotateY(i*Math.PI/5),"soft",0,1.08);
for(const h of [-.30,0,.30])part(ring(Math.sqrt(.62**2-h**2),.016).rotateX(Math.PI/2),"light",0,1.08+h);
part(ring(.91,.022).rotateX(1.12).rotateZ(.35),"led",0,1.08);
for(const sign of [-1,1])part(sphere(.091),"light",sign*.855,1.08+sign*.31);
}
part(cylinder(0.08, 0.4), "dark", 0, 0.45);
      break;
    }
    case "containers":
    case "cluster": {
      const pods = shape === "cluster" ? [[-0.6, -0.35], [0.6, -0.35], [0, 0.36]] : [[-0.53, 0], [0.53, 0]];
      for (const [x, z] of pods) {
        part(box(0.82, 0.72, 0.59), "shell", x, 0.69, z);
        part(box(0.72, 0.55, 0.035), "accent", x, 0.7, z + 0.32);
        for (let i = 0; i < 3; i++) part(box(0.035, 0.41, 0.025), "soft", x - 0.2 + i * 0.2, 0.7, z + 0.35);
      }
      if (shape === "containers") part(box(0.82, 0.57, 0.59), "accent", 0, 1.34);
      else part(sphere(0.13), "led", 0, 1.38);
      break;
    }
    case "function": {
      part(box(1.16, 0.85, 0.5), "dark", 0, 0.75);
      for (let i = 0; i < 4; i++)
        for (const x of [-0.68, 0.68]) part(box(0.21, 0.07, 0.16), "shell", x, 0.44 + i * 0.2);
      const bolt = new THREE.Shape();
      bolt.moveTo(0.12, 0.48); bolt.lineTo(-0.27, -0.02); bolt.lineTo(-0.02, -0.02);
      bolt.lineTo(-0.12, -0.46); bolt.lineTo(0.28, 0.09); bolt.lineTo(0.05, 0.09); bolt.closePath();
      part(new THREE.ExtrudeGeometry(bolt, { depth: 0.07, bevelEnabled: false }), "accent", 0, 0.79, 0.29);
      break;
    }
    case "search": {
      for (let i = 0; i < 3; i++) part(box(0.6, 0.85, 0.08), "shell", -0.46 + i * 0.12, 0.79, -0.25 + i * 0.12);
      part(ring(0.38, 0.075), "accent", 0.33, 1.09, 0.29);
      part(box(0.14, 0.57, 0.14).rotateZ(0.65), "dark", 0.65, 0.61, 0.29);
      break;
    }
    case "analytics": {
      for (let i = 0; i < 4; i++) {
        const height = 0.35 + i * 0.3;
        part(box(0.34, height, 0.55), i % 2 ? "accent" : "shell", -0.75 + i * 0.5, 0.23 + height / 2);
      }
      break;
    }
    case "monitor":
    case "clients": {
      const x = shape === "clients" ? -0.32 : 0;
      part(box(1.53, 0.96, 0.14), "shell", x, 1.06, -0.12);
      part(box(1.34, 0.76, 0.04), "dark", x, 1.07, -0.02);
      part(box(0.12, 0.37, 0.14), "accent", x, 0.43, -0.12);
      part(box(0.74, 0.08, 0.42), "shell", x, 0.23);
      if (shape === "monitor") {
        const points = [[-0.56, 1.01], [-0.25, 1.01], [-0.1, 1.3], [0.08, 0.84], [0.25, 1.12], [0.55, 1.12]];
        for (let i = 1; i < points.length; i++) stroke(...points[i - 1] as [number, number], ...points[i] as [number, number], 0.02, "led");
      } else {
        for(let i=0;i<6;i++){
const h=[.19,.31,.23,.41,.33,.52][i];
part(box(.125,h,.02),i>3?"led":"accent",x-.5+i*.2,.78+h/2,.02);
}
part(box(.53,.93,.14),"shell",.75,.745,.24);
part(box(.44,.79,.025),"accent",.75,.75,.32);
for(let j=0;j<3;j++)part(box(.3,.055,.015),"light",.75,.94-j*.12,.34);
part(box(.88,.05,.32),"shell",x,.31,.47);
for(let i=0;i<3;i++)part(box(.77,.015,.04),"dark",x,.34,.38+i*.085);
      }
      break;
    }
  }

  // Batch decorative parts by material so detail does not add a draw call per vent or light.
  for (const [material, geometries] of parts) {
    const flat = geometries.map((g) => g.index ? g.toNonIndexed() : g);
    const geometry = mergeGeometries(flat);
    for (const g of new Set([...geometries, ...flat])) g.dispose();
    if (!geometry) throw Error(`Could not build the ${shape} service model.`);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.userData.id = id;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    model.add(mesh);
  }
  for (const material of Object.values(materials)) if (!parts.has(material)) material.dispose();
  return model;
}
