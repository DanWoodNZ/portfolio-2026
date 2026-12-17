"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

interface PaperAirplaneSceneProps {
  stageRef: React.RefObject<HTMLDivElement | null>;
  isActive: boolean;
  isExiting: boolean;
  isGameMode: boolean;
  interactive?: boolean;
  planeInteractionRef: React.MutableRefObject<boolean>;
  onHoverChange?: (state: "idle" | "hover" | "grabbed") => void;
  onEnterGameMode?: () => void;
  onShowScoreboard?: () => void;
  onBasketScored?: () => void;
  onBasketMissed?: () => void;
}

/**
 * Thick, softly rounded off-white eggshell 3D folded paper dart.
 */
function createPaperAirplaneMesh(): THREE.Group {
  const group = new THREE.Group();

  const N = new THREE.Vector3(0, 0.04, 1.38);
  const WL = new THREE.Vector3(-1.18, -0.02, -0.96);
  const WR = new THREE.Vector3(1.18, -0.02, -0.96);
  const RL = new THREE.Vector3(-0.11, 0.13, -0.88);
  const RR = new THREE.Vector3(0.11, 0.13, -0.88);
  const KB = new THREE.Vector3(0, -0.52, -0.78);

  const thickness = 0.026;

  const buildPanel = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    colA: THREE.Color,
    colB: THREE.Color,
    colC: THREE.Color
  ) => {
    const ab = new THREE.Vector3().subVectors(b, a);
    const ac = new THREE.Vector3().subVectors(c, a);
    const normal = new THREE.Vector3().crossVectors(ab, ac).normalize();
    const offset = normal.clone().multiplyScalar(thickness * 0.5);

    const a1 = a.clone().add(offset);
    const b1 = b.clone().add(offset);
    const c1 = c.clone().add(offset);
    const a2 = a.clone().sub(offset);
    const b2 = b.clone().sub(offset);
    const c2 = c.clone().sub(offset);

    const positions: number[] = [];
    const colors: number[] = [];

    const pushTri = (
      p1: THREE.Vector3,
      p2: THREE.Vector3,
      p3: THREE.Vector3,
      c1c: THREE.Color,
      c2c: THREE.Color,
      c3c: THREE.Color
    ) => {
      positions.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
      colors.push(c1c.r, c1c.g, c1c.b, c2c.r, c2c.g, c2c.b, c3c.r, c3c.g, c3c.b);
    };

    pushTri(a1, b1, c1, colA, colB, colC);
    const shade = 0.92;
    pushTri(
      a2,
      c2,
      b2,
      colA.clone().multiplyScalar(shade),
      colC.clone().multiplyScalar(shade),
      colB.clone().multiplyScalar(shade)
    );

    const pushQuad = (
      p1: THREE.Vector3,
      p2: THREE.Vector3,
      p3: THREE.Vector3,
      p4: THREE.Vector3,
      qc1: THREE.Color,
      qc2: THREE.Color
    ) => {
      pushTri(p1, p2, p3, qc1, qc2, qc2);
      pushTri(p1, p3, p4, qc1, qc2, qc1);
    };
    pushQuad(a1, a2, b2, b1, colA, colB);
    pushQuad(b1, b2, c2, c1, colB, colC);
    pushQuad(c1, c2, a2, a1, colC, colA);

    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geom.computeVertexNormals();
    return geom;
  };

  const paperMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4efe6,
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.0,
    clearcoat: 0.02,
    sheen: 0.3,
    sheenColor: new THREE.Color(0xfaf6ee),
    envMapIntensity: 0.55,
  });

  const cPure = new THREE.Color(0xf7f2e9);
  const cSoft = new THREE.Color(0xede6d9);
  const cCrease = new THREE.Color(0xdfd6c6);
  const cDeepKeel = new THREE.Color(0xd2c8b6);

  group.add(
    new THREE.Mesh(buildPanel(N, RL, WL, cPure, cSoft, cPure), paperMat),
    new THREE.Mesh(buildPanel(N, WR, RR, cPure, cPure, cSoft), paperMat),
    new THREE.Mesh(buildPanel(N, KB, RL, cPure, cDeepKeel, cCrease), paperMat),
    new THREE.Mesh(buildPanel(N, RR, KB, cPure, cCrease, cDeepKeel), paperMat)
  );

  const addEdgeBead = (
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    rTop: number,
    rBot: number,
    colorHex: number
  ) => {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    const geom = new THREE.CylinderGeometry(rTop, rBot, len, 12, 1);
    const mat = new THREE.MeshPhysicalMaterial({
      color: colorHex,
      roughness: 0.78,
      metalness: 0.0,
      sheen: 0.25,
      sheenColor: new THREE.Color(0xfaf6ee),
      envMapIntensity: 0.5,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    group.add(mesh);
  };

  const addCornerCap = (pos: THREE.Vector3, radius: number, colorHex: number) => {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 14, 14),
      new THREE.MeshPhysicalMaterial({
        color: colorHex,
        roughness: 0.76,
        metalness: 0.0,
        sheen: 0.25,
        sheenColor: new THREE.Color(0xfaf6ee),
        envMapIntensity: 0.5,
      })
    );
    cap.position.copy(pos);
    group.add(cap);
  };

  addEdgeBead(N, RL, 0.024, 0.032, 0xeee7da);
  addEdgeBead(N, RR, 0.024, 0.032, 0xeee7da);
  addEdgeBead(N, KB, 0.026, 0.036, 0xdcd3c3);
  addEdgeBead(N, WL, 0.024, 0.028, 0xf3ede2);
  addEdgeBead(N, WR, 0.024, 0.028, 0xf3ede2);
  addEdgeBead(WL, RL, 0.024, 0.024, 0xf0e9dc);
  addEdgeBead(WR, RR, 0.024, 0.024, 0xf0e9dc);
  addEdgeBead(RL, KB, 0.022, 0.024, 0xe0d7c7);
  addEdgeBead(RR, KB, 0.022, 0.024, 0xe0d7c7);

  addCornerCap(N, 0.044, 0xf6f1e8);
  addCornerCap(WL, 0.046, 0xf4eee3);
  addCornerCap(WR, 0.046, 0xf4eee3);
  addCornerCap(RL, 0.038, 0xeee7da);
  addCornerCap(RR, 0.038, 0xeee7da);
  addCornerCap(KB, 0.048, 0xd8cebe);

  group.scale.setScalar(0.44);
  return group;
}

/**
 * Generates clean matte eggshell paper grain + subtle wrinkle bump texture.
 */
function createPaperTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 512;

  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext("2d")!;

  ctx.fillStyle = "#F4EFE6";
  ctx.fillRect(0, 0, size, size);

  // Subtle matte paper fiber texture
  for (let i = 0; i < 6000; i++) {
    const px = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1) * size;
    const py = Math.abs((Math.sin(i * 78.233) * 43758.5453) % 1) * size;
    ctx.fillStyle = i % 2 === 0 ? "rgba(182, 174, 160, 0.14)" : "rgba(255, 253, 248, 0.22)";
    ctx.fillRect(px, py, 2, 1.5);
  }

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d")!;
  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, size, size);

  // Fine crisp matte paper creases
  for (let i = 0; i < 180; i++) {
    const x1 = Math.abs((Math.sin(i * 45.164) * 19371.1) % 1) * size;
    const y1 = Math.abs((Math.sin(i * 91.732) * 28411.7) % 1) * size;
    const ang = (i * 2.39996) % (Math.PI * 2);
    const len = 30 + (i % 7) * 20;
    bCtx.strokeStyle = i % 2 === 0 ? "rgba(220,220,220,0.22)" : "rgba(40,40,40,0.22)";
    bCtx.lineWidth = 1.2 + (i % 3) * 0.8;
    bCtx.beginPath();
    bCtx.moveTo(x1, y1);
    bCtx.lineTo(x1 + Math.cos(ang) * len, y1 + Math.sin(ang) * len);
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);

  return { map, bumpMap };
}

/**
 * Clean, seamless high-poly crumpled eggshell paper ball using smooth multi-plane
 * folded facets & deep crevice ambient occlusion (no detached flap artifacts).
 */
function createCrumpledPaperBallMesh(): THREE.Mesh {
  const { map, bumpMap } = createPaperTextures();

  let seed = 4242;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Generate 22 soft planar fold orientations distributed around the sphere
  const planes: { normal: THREE.Vector3; dist: number; weight: number }[] = [];
  const goldenRatio = (1 + Math.sqrt(5)) / 2;
  const numPlanes = 22;
  for (let i = 0; i < numPlanes; i++) {
    const theta = (2 * Math.PI * i) / goldenRatio + (rand() - 0.5) * 0.35;
    const phi = Math.acos(1 - (2 * (i + 0.5)) / numPlanes) + (rand() - 0.5) * 0.2;
    const normal = new THREE.Vector3(
      Math.sin(phi) * Math.cos(theta),
      Math.cos(phi),
      Math.sin(phi) * Math.sin(theta)
    ).normalize();
    planes.push({
      normal,
      dist: 0.305 + (rand() - 0.5) * 0.055,
      weight: 0.8 + rand() * 0.4,
    });
  }

  // High-resolution indexed sphere (smoothly merged vertices, no tearing)
  const geom = new THREE.SphereGeometry(0.35, 96, 72);
  const pos = geom.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const dir = new THREE.Vector3();

  const cValley = new THREE.Color(0x9b9487);
  const cMid = new THREE.Color(0xdfd8cc);
  const cPeak = new THREE.Color(0xfcf9f3);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    dir.fromBufferAttribute(pos, i).normalize();

    // Smooth-min intersection of planar paper faces (produces crisp organic folded facets without spiky artifacts)
    let r = 0.42;
    let d1 = Infinity;
    let d2 = Infinity;

    for (let p = 0; p < numPlanes; p++) {
      const pl = planes[p];
      const dot = dir.dot(pl.normal);
      if (dot > 0.32) {
        const planeR = pl.dist / dot;
        if (planeR < d1) {
          d2 = d1;
          d1 = planeR;
        } else if (planeR < d2) {
          d2 = planeR;
        }
        // Smooth minimum keeps creases crisp yet continuous
        const k = 0.018;
        const h = Math.max(k - Math.abs(r - planeR), 0) / k;
        r = Math.min(r, planeR) - h * h * k * 0.25;
      }
    }

    // Add sharp paper fold seams where two planes meet + subtle indented crease lines
    const seamFactor = Math.exp(-Math.max(0, d2 - d1) * 28);
    const foldWave =
      Math.sin(dir.x * 7.5 + dir.y * 5.2 - dir.z * 6.4) * 0.014 +
      Math.cos(dir.x * 13.0 - dir.y * 11.5 + dir.z * 9.8) * 0.007;

    const finalR = THREE.MathUtils.clamp(r + seamFactor * 0.014 + foldWave, 0.25, 0.39);
    pos.setXYZ(i, dir.x * finalR, dir.y * finalR, dir.z * finalR);

    // Rich ambient occlusion inside recessed fold pockets & creases
    const ao = THREE.MathUtils.clamp((finalR - 0.265) / 0.115, 0, 1);
    const aoShaded = THREE.MathUtils.clamp(ao - seamFactor * 0.12, 0, 1);
    if (aoShaded < 0.45) {
      tmpCol.copy(cValley).lerp(cMid, aoShaded / 0.45);
    } else {
      tmpCol.copy(cMid).lerp(cPeak, (aoShaded - 0.45) / 0.55);
    }
    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }

  geom.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geom.computeVertexNormals();

  const mat = new THREE.MeshPhysicalMaterial({
    map,
    bumpMap,
    bumpScale: 0.012,
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.0,
    sheen: 0.35,
    sheenRoughness: 0.85,
    sheenColor: new THREE.Color(0xfcf8f0),
    envMapIntensity: 0.45,
  });

  const mesh = new THREE.Mesh(geom, mat);
  mesh.visible = false;
  return mesh;
}

/**
 * Generates a soft woven braided-cotton rope texture & bump map for the basketball net.
 */
function createSoftNetTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const w = 128;
  const h = 256;

  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = w;
  colorCanvas.height = h;
  const ctx = colorCanvas.getContext("2d")!;

  ctx.fillStyle = "#EFECE4";
  ctx.fillRect(0, 0, w, h);

  // Diagonal braided cotton yarn strands
  ctx.strokeStyle = "rgba(195, 190, 180, 0.45)";
  ctx.lineWidth = 6;
  for (let y = -w; y < h + w; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y + w * 0.75);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(255, 253, 248, 0.5)";
  ctx.lineWidth = 4;
  for (let y = -w; y < h + w; y += 16) {
    ctx.beginPath();
    ctx.moveTo(w, y);
    ctx.lineTo(0, y + w * 0.75);
    ctx.stroke();
  }

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext("2d")!;
  bCtx.fillStyle = "#707070";
  bCtx.fillRect(0, 0, w, h);

  bCtx.strokeStyle = "rgba(235, 235, 235, 0.7)";
  bCtx.lineWidth = 7;
  for (let y = -w; y < h + w; y += 16) {
    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(w, y + w * 0.75);
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 2.5);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1, 2.5);

  return { map, bumpMap };
}

/**
 * Soft radial ground contact shadow disc beneath the paper ball.
 */
function createContactShadowMesh(): THREE.Mesh {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, "rgba(0, 0, 0, 0.62)");
  grad.addColorStop(0.55, "rgba(0, 0, 0, 0.25)");
  grad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  const geo = new THREE.PlaneGeometry(1.15, 1.15);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.visible = false;
  return mesh;
}

interface AnimatedCourtObjects {
  mesh: THREE.Mesh;
  drawProgress: (progress: number) => void;
}

/**
 * Builds a perspective basketball court whose white markings progressively draw into place
 * cleanly with zero overlap during the game-entry sequence.
 */
function createAnimatedCourt(): AnimatedCourtObjects {
  const width = 14.8;
  const depth = 11.8;

  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d")!;

  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  texture.colorSpace = THREE.SRGBColorSpace;

  const padX = 28;
  const padTop = 28;
  const padBottom = 28;
  const courtW = 1024 - padX * 2;
  const courtH = 1024 - padTop - padBottom;
  const lineW = 7;
  const halfLW = lineW / 2;
  const laneW = 340;
  const laneH = 470;
  const laneLeft = 512 - laneW / 2;
  const laneRight = 512 + laneW / 2;
  const ftLineY = padTop + laneH;
  const tickYs = [padTop + 135, padTop + 210, padTop + 305, padTop + 395];

  let lastDrawnP = -1;

  const drawProgress = (rawP: number) => {
    const p = THREE.MathUtils.clamp(rawP, 0, 1);
    if (Math.abs(p - lastDrawnP) < 0.004 && p !== 0 && p !== 1) return;
    lastDrawnP = p;

    ctx.clearRect(0, 0, 1024, 1024);
    if (p <= 0.001) {
      texture.needsUpdate = true;
      return;
    }

    // 1. Modular charcoal court tiles fade in first (p: 0 -> 0.4)
    const tileAlpha = THREE.MathUtils.clamp(p / 0.4, 0, 1);
    ctx.save();
    ctx.beginPath();
    ctx.rect(padX, padTop, courtW, courtH);
    ctx.clip();
    const tilesX = 32;
    const tilesY = 28;
    const tw = courtW / tilesX;
    const th = courtH / tilesY;
    for (let ty = 0; ty < tilesY; ty++) {
      for (let tx = 0; tx < tilesX; tx++) {
        const isDark = (tx + ty) % 2 === 0;
        ctx.fillStyle = isDark
          ? `rgba(18, 21, 25, ${(0.62 * tileAlpha).toFixed(3)})`
          : `rgba(42, 47, 54, ${(0.5 * tileAlpha).toFixed(3)})`;
        ctx.fillRect(padX + tx * tw, padTop + ty * th, tw - 0.8, th - 0.8);
      }
    }
    ctx.restore();

    // 2. Interior court markings clipped cleanly inside outer border (zero overlap!)
    ctx.save();
    ctx.beginPath();
    ctx.rect(padX + halfLW, padTop + halfLW, courtW - lineW, courtH - lineW);
    ctx.clip();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
    ctx.lineWidth = lineW;
    ctx.lineCap = "butt";
    ctx.lineJoin = "miter";

    // Lane lines draw forward from baseline (p: 0.22 -> 0.62)
    const laneP = THREE.MathUtils.clamp((p - 0.22) / 0.4, 0, 1);
    const laneEase = 1 - Math.pow(1 - laneP, 3);
    if (laneEase > 0) {
      const curLaneEnd = padTop + halfLW + (ftLineY + halfLW - (padTop + halfLW)) * laneEase;
      ctx.beginPath();
      ctx.moveTo(laneLeft, padTop + halfLW);
      ctx.lineTo(laneLeft, curLaneEnd);
      ctx.moveTo(laneRight, padTop + halfLW);
      ctx.lineTo(laneRight, curLaneEnd);
      ctx.stroke();
    }

    // Lane ticks pop out sequentially as lane lines pass them (p: 0.34 -> 0.68)
    for (let i = 0; i < tickYs.length; i++) {
      const tp = THREE.MathUtils.clamp((p - (0.34 + i * 0.06)) / 0.16, 0, 1);
      if (tp > 0) {
        const ty = tickYs[i];
        const len = 26 * (1 - Math.pow(1 - tp, 3));
        ctx.lineWidth = i === 0 ? 14 : lineW;
        ctx.beginPath();
        ctx.moveTo(laneLeft - halfLW, ty);
        ctx.lineTo(laneLeft - halfLW - len, ty);
        ctx.moveTo(laneRight + halfLW, ty);
        ctx.lineTo(laneRight + halfLW + len, ty);
        ctx.stroke();
      }
    }
    ctx.lineWidth = lineW;

    // Free-throw horizontal line draws outward from center (p: 0.50 -> 0.76)
    const ftP = THREE.MathUtils.clamp((p - 0.5) / 0.26, 0, 1);
    const ftEase = 1 - Math.pow(1 - ftP, 3);
    if (ftEase > 0) {
      const halfSpan = (laneW / 2 - halfLW) * ftEase;
      ctx.beginPath();
      ctx.moveTo(512 - halfSpan, ftLineY);
      ctx.lineTo(512 + halfSpan, ftLineY);
      ctx.stroke();
    }

    // Free-throw semicircle sweeps smoothly (p: 0.60 -> 0.88)
    const circleP = THREE.MathUtils.clamp((p - 0.6) / 0.28, 0, 1);
    const circleEase = 1 - Math.pow(1 - circleP, 3);
    if (circleEase > 0) {
      const halfArc = (Math.PI / 2) * circleEase;
      ctx.beginPath();
      ctx.arc(512, ftLineY, laneW / 2, Math.PI / 2 - halfArc, Math.PI / 2 + halfArc, false);
      ctx.stroke();
    }

    // Wide 3-point arc sweeps smoothly outward from center to sidelines (p: 0.52 -> 1.0)
    const arcP = THREE.MathUtils.clamp((p - 0.52) / 0.48, 0, 1);
    const arcEase = 1 - Math.pow(1 - arcP, 3);
    if (arcEase > 0) {
      const hoopCanvasY = padTop + 140;
      const threePtRadius = 775;
      const halfSweep = 0.4 * Math.PI * arcEase;
      ctx.beginPath();
      ctx.arc(512, hoopCanvasY, threePtRadius, Math.PI / 2 - halfSweep, Math.PI / 2 + halfSweep, false);
      ctx.stroke();
    }

    ctx.restore();

    // 3. Outer perimeter draws symmetrically from center of baseline around sidelines to center of front edge (p: 0.08 -> 0.85)
    const perimP = THREE.MathUtils.clamp((p - 0.08) / 0.77, 0, 1);
    const perimEase = 1 - Math.pow(1 - perimP, 3);
    if (perimEase > 0) {
      ctx.strokeStyle = "rgba(255, 255, 255, 0.94)";
      ctx.lineWidth = lineW;
      ctx.lineCap = "butt";
      ctx.lineJoin = "miter";

      const seg1 = courtW / 2; // top baseline half
      const seg2 = courtH; // sideline
      const seg3 = courtW / 2; // bottom front edge half
      const totalHalfPerim = seg1 + seg2 + seg3;
      const curLen = totalHalfPerim * perimEase;

      const drawHalfSide = (sign: -1 | 1) => {
        const edgeX = sign === -1 ? padX : padX + courtW;
        ctx.beginPath();
        ctx.moveTo(512, padTop);
        if (curLen <= seg1) {
          ctx.lineTo(512 + sign * curLen, padTop);
        } else if (curLen <= seg1 + seg2) {
          ctx.lineTo(edgeX, padTop);
          ctx.lineTo(edgeX, padTop + (curLen - seg1));
        } else {
          ctx.lineTo(edgeX, padTop);
          ctx.lineTo(edgeX, padTop + courtH);
          const rem = curLen - seg1 - seg2;
          ctx.lineTo(edgeX - sign * rem, padTop + courtH);
        }
        ctx.stroke();
      };

      drawHalfSide(-1);
      drawHalfSide(1);
    }

    texture.needsUpdate = true;
  };

  const geo = new THREE.PlaneGeometry(width, depth);
  geo.rotateX(-Math.PI / 2);

  const mat = new THREE.MeshStandardMaterial({
    map: texture,
    transparent: true,
    opacity: 0.94,
    roughness: 0.56,
    metalness: 0.1,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, -2.35, -2.05);
  mesh.visible = false;

  return { mesh, drawProgress };
}

interface RealisticHoopObjects {
  root: THREE.Group;
  rimCenterWorld: THREE.Vector3;
  rimRadius: number;
  boardPlaneZ: number;
  boardCenterY: number;
  boardHalfW: number;
  boardHalfH: number;
  poleZ: number;
  polePadTopY: number;
  poleTopY: number;
  updateNet: (timeMs: number, swishEnergy: number) => void;
}

/**
 * Highly realistic pro in-ground glass basketball hoop with ultra-clear tempered glass,
 * solid steel post & pad (with real collision bounds), brushed aluminum frame,
 * generous pro orange rim, and soft braided-cotton 3D woven net.
 */
function createRealisticProHoop(): RealisticHoopObjects {
  const root = new THREE.Group();

  const courtY = -2.35;
  const poleZ = -7.35;
  const boardZ = -5.95;
  const boardY = 2.65;
  const boardW = 3.7;
  const boardH = 2.28;
  const rimY = 1.9;
  const rimRadius = 0.62; // Friendly, clean swish opening
  const rimZ = boardZ + rimRadius + 0.22; // -5.11

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x1e2228,
    roughness: 0.42,
    metalness: 0.72,
    envMapIntensity: 0.85,
  });

  const polePadMat = new THREE.MeshStandardMaterial({
    color: 0x16181c,
    roughness: 0.86,
    metalness: 0.05,
    envMapIntensity: 0.4,
  });

  const aluminumFrameMat = new THREE.MeshStandardMaterial({
    color: 0xe2e6ec,
    roughness: 0.24,
    metalness: 0.75,
    envMapIntensity: 1.0,
  });

  // Extra-clear tempered backboard glass
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xeaf4ff,
    roughness: 0.04,
    metalness: 0.04,
    transparent: true,
    opacity: 0.09,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 0.95,
    envMapIntensity: 1.15,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const whitePaintMat = new THREE.MeshStandardMaterial({
    color: 0xf7f8fa,
    roughness: 0.38,
    metalness: 0.04,
  });

  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xe8421e,
    roughness: 0.28,
    metalness: 0.55,
    emissive: 0x2b0a04,
    emissiveIntensity: 0.18,
    envMapIntensity: 0.9,
  });

  // Soft woven braided cotton/nylon rope material (ultra-matte + cloth sheen, zero plastic glare)
  const { map: netMap, bumpMap: netBump } = createSoftNetTextures();
  const softNetMat = new THREE.MeshPhysicalMaterial({
    color: 0xf2efe8,
    map: netMap,
    bumpMap: netBump,
    bumpScale: 0.015,
    roughness: 0.96,
    metalness: 0.0,
    sheen: 0.88,
    sheenRoughness: 0.92,
    sheenColor: new THREE.Color(0xffffff),
    envMapIntensity: 0.32,
  });

  // 1. Heavy vertical black steel pole + lower foam pad
  const poleHeight = boardY - courtY - 0.15;
  const mainPole = new THREE.Mesh(new THREE.BoxGeometry(0.28, poleHeight, 0.28), steelMat);
  mainPole.position.set(0, courtY + poleHeight / 2, poleZ);
  root.add(mainPole);

  const padHeight = 2.45;
  const polePad = new THREE.Mesh(new THREE.BoxGeometry(0.42, padHeight, 0.42), polePadMat);
  polePad.position.set(0, courtY + padHeight / 2 + 0.14, poleZ);
  root.add(polePad);

  const baseFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.4, 0.24, 8), polePadMat);
  baseFlange.position.set(0, courtY + 0.12, poleZ);
  root.add(baseFlange);

  const padLogo = new THREE.Mesh(
    new THREE.PlaneGeometry(0.14, 0.07),
    new THREE.MeshBasicMaterial({ color: 0xe8421e })
  );
  padLogo.position.set(0, courtY + padHeight * 0.72, poleZ + 0.215);
  root.add(padLogo);

  // 2. Angled steel extension arm + Y-frame struts behind the glass backboard
  const addStrut = (p1: THREE.Vector3, p2: THREE.Vector3, w: number, h: number) => {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, len, h), steelMat);
    mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    root.add(mesh);
  };

  addStrut(
    new THREE.Vector3(0, boardY - 0.45, poleZ + 0.05),
    new THREE.Vector3(0, rimY + 0.1, boardZ - 0.12),
    0.22,
    0.16
  );
  addStrut(
    new THREE.Vector3(0, boardY - 1.1, poleZ + 0.05),
    new THREE.Vector3(0, rimY - 0.12, boardZ - 0.12),
    0.16,
    0.12
  );

  const hubPt = new THREE.Vector3(0, rimY + 0.08, boardZ - 0.14);
  addStrut(hubPt, new THREE.Vector3(-boardW * 0.42, boardY + boardH * 0.34, boardZ - 0.06), 0.09, 0.07);
  addStrut(hubPt, new THREE.Vector3(boardW * 0.42, boardY + boardH * 0.34, boardZ - 0.06), 0.09, 0.07);
  addStrut(hubPt, new THREE.Vector3(-boardW * 0.42, boardY - boardH * 0.36, boardZ - 0.06), 0.08, 0.06);
  addStrut(hubPt, new THREE.Vector3(boardW * 0.42, boardY - boardH * 0.36, boardZ - 0.06), 0.08, 0.06);

  // 3. Crystal-clear tempered glass backboard
  const glassPane = new THREE.Mesh(new THREE.BoxGeometry(boardW - 0.12, boardH - 0.12, 0.045), glassMat);
  glassPane.position.set(0, boardY, boardZ);
  root.add(glassPane);

  // Brushed silver-aluminum perimeter frame
  const frameThick = 0.11;
  const frameDepth = 0.11;
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(boardW + 0.04, frameThick, frameDepth), aluminumFrameMat);
  topBar.position.set(0, boardY + boardH / 2, boardZ);
  const botBar = new THREE.Mesh(new THREE.BoxGeometry(boardW + 0.04, frameThick, frameDepth), steelMat);
  botBar.position.set(0, boardY - boardH / 2, boardZ);
  const leftBar = new THREE.Mesh(new THREE.BoxGeometry(frameThick, boardH + 0.04, frameDepth), aluminumFrameMat);
  leftBar.position.set(-boardW / 2, boardY, boardZ);
  const rightBar = new THREE.Mesh(new THREE.BoxGeometry(frameThick, boardH + 0.04, frameDepth), aluminumFrameMat);
  rightBar.position.set(boardW / 2, boardY, boardZ);
  root.add(topBar, botBar, leftBar, rightBar);

  const bumperPad = new THREE.Mesh(new THREE.BoxGeometry(boardW + 0.08, 0.12, 0.15), polePadMat);
  bumperPad.position.set(0, boardY - boardH / 2 - 0.02, boardZ);
  root.add(bumperPad);

  // Clean mitered painted white inner border & shooter's square
  const addPaintedRect = (cx: number, cy: number, rw: number, rh: number, stroke: number) => {
    const zFront = boardZ + 0.032;
    const gTop = new THREE.Mesh(new THREE.BoxGeometry(rw, stroke, 0.008), whitePaintMat);
    gTop.position.set(cx, cy + rh / 2 - stroke / 2, zFront);
    const gBot = new THREE.Mesh(new THREE.BoxGeometry(rw, stroke, 0.008), whitePaintMat);
    gBot.position.set(cx, cy - rh / 2 + stroke / 2, zFront);
    const innerH = rh - stroke * 2;
    const gLeft = new THREE.Mesh(new THREE.BoxGeometry(stroke, innerH, 0.008), whitePaintMat);
    gLeft.position.set(cx - rw / 2 + stroke / 2, cy, zFront);
    const gRight = new THREE.Mesh(new THREE.BoxGeometry(stroke, innerH, 0.008), whitePaintMat);
    gRight.position.set(cx + rw / 2 - stroke / 2, cy, zFront);
    root.add(gTop, gBot, gLeft, gRight);
  };

  addPaintedRect(0, boardY, boardW - 0.24, boardH - 0.24, 0.065);
  addPaintedRect(0, rimY + 0.44, 1.18, 0.88, 0.065);

  // 4. Pro orange breakaway steel rim & mounting spring housing
  const springBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.22), rimMat);
  springBox.position.set(0, rimY - 0.03, boardZ + 0.12);
  root.add(springBox);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(rimRadius, 0.044, 20, 48), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0, rimY, rimZ);
  root.add(rim);

  // 5. Soft woven cotton 3D net (thicker braided cord cylinders + soft fabric knot wraps)
  const netSegments = 12;
  const netRings = 6;
  const netHeight = 1.02;

  const ringNodesBase: THREE.Vector3[][] = [];
  const ringNodesLive: THREE.Vector3[][] = [];

  for (let r = 0; r <= netRings; r++) {
    const t = r / netRings;
    const baseRow: THREE.Vector3[] = [];
    const liveRow: THREE.Vector3[] = [];
    const radius = rimRadius * (0.96 - 0.36 * Math.pow(t, 0.85) + 0.045 * Math.sin(t * Math.PI));
    const y = rimY - t * netHeight - (r === 0 ? 0.032 : 0);
    const phaseShift = r % 2 === 0 ? 0 : 0.5;

    for (let s = 0; s < netSegments; s++) {
      const angle = ((s + phaseShift) / netSegments) * Math.PI * 2;
      const p = new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius + rimZ);
      baseRow.push(p);
      liveRow.push(p.clone());
    }
    ringNodesBase.push(baseRow);
    ringNodesLive.push(liveRow);
  }

  const strandPairs: [number, number, number, number][] = [];
  for (let r = 0; r < netRings; r++) {
    for (let s = 0; s < netSegments; s++) {
      if (r % 2 === 0) {
        strandPairs.push([r, s, r + 1, s]);
        strandPairs.push([r, s, r + 1, (s - 1 + netSegments) % netSegments]);
      } else {
        strandPairs.push([r, s, r + 1, s]);
        strandPairs.push([r, s, r + 1, (s + 1) % netSegments]);
      }
    }
  }

  const cordGeo = new THREE.CylinderGeometry(0.017, 0.017, 1, 8, 1);
  const cordMesh = new THREE.InstancedMesh(cordGeo, softNetMat, strandPairs.length);
  cordMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(cordMesh);

  // Soft woven cotton knot clusters at each diamond intersection
  const knotGeo = new THREE.SphereGeometry(0.025, 8, 8);
  const knotMesh = new THREE.InstancedMesh(knotGeo, softNetMat, netRings * netSegments);
  knotMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(knotMesh);

  const upAxis = new THREE.Vector3(0, 1, 0);
  const midPt = new THREE.Vector3();
  const dirVec = new THREE.Vector3();
  const qRot = new THREE.Quaternion();
  const scaleVec = new THREE.Vector3();
  const mat4 = new THREE.Matrix4();

  const updateNet = (timeMs: number, swishEnergy: number) => {
    const tWave = timeMs * 0.02;
    const idleWave = timeMs * 0.0024;

    for (let r = 0; r <= netRings; r++) {
      const depthFactor = r / netRings;
      for (let s = 0; s < netSegments; s++) {
        const b = ringNodesBase[r][s];
        const live = ringNodesLive[r][s];
        if (r === 0) {
          live.copy(b);
          continue;
        }
        const angle = (s / netSegments) * Math.PI * 2;
        const swishRipple =
          Math.sin(tWave - depthFactor * 4.4 + angle * 0.6) * swishEnergy * 0.25 * depthFactor;
        const swishFlare =
          1 + swishEnergy * 0.4 * depthFactor * Math.sin(tWave * 0.72 - depthFactor * 2.1);
        const softBreeze = Math.sin(idleWave + angle * 0.8 - depthFactor * 1.4) * 0.014 * depthFactor;

        live.set(
          b.x * swishFlare + swishRipple * 0.55 + softBreeze,
          b.y + Math.abs(swishRipple) * 0.26,
          (b.z - rimZ) * swishFlare + rimZ + swishRipple * 0.4
        );
      }
    }

    for (let i = 0; i < strandPairs.length; i++) {
      const [r1, s1, r2, s2] = strandPairs[i];
      const p1 = ringNodesLive[r1][s1];
      const p2 = ringNodesLive[r2][s2];
      midPt.addVectors(p1, p2).multiplyScalar(0.5);
      dirVec.subVectors(p2, p1);
      const len = Math.max(0.001, dirVec.length());
      dirVec.divideScalar(len);
      qRot.setFromUnitVectors(upAxis, dirVec);
      scaleVec.set(1, len, 1);
      mat4.compose(midPt, qRot, scaleVec);
      cordMesh.setMatrixAt(i, mat4);
    }
    cordMesh.instanceMatrix.needsUpdate = true;

    let kIdx = 0;
    scaleVec.set(1, 1.15, 1);
    qRot.identity();
    for (let r = 1; r <= netRings; r++) {
      for (let s = 0; s < netSegments; s++) {
        mat4.compose(ringNodesLive[r][s], qRot, scaleVec);
        knotMesh.setMatrixAt(kIdx++, mat4);
      }
    }
    knotMesh.instanceMatrix.needsUpdate = true;
  };

  updateNet(0, 0);

  root.visible = false;

  return {
    root,
    rimCenterWorld: new THREE.Vector3(0, rimY, rimZ),
    rimRadius,
    boardPlaneZ: boardZ + 0.06,
    boardCenterY: boardY,
    boardHalfW: boardW / 2 + 0.08,
    boardHalfH: boardH / 2 + 0.08,
    poleZ,
    polePadTopY: courtY + padHeight + 0.14,
    poleTopY: boardY - 0.15,
    updateNet,
  };
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export default function PaperAirplaneScene({
  stageRef,
  isActive,
  isExiting,
  isGameMode,
  interactive = false,
  planeInteractionRef,
  onHoverChange,
  onEnterGameMode,
  onShowScoreboard,
  onBasketScored,
  onBasketMissed,
}: PaperAirplaneSceneProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isExitingRef = useRef(isExiting);
  isExitingRef.current = isExiting;
  const isGameModePropRef = useRef(isGameMode);
  isGameModePropRef.current = isGameMode;

  const onHoverChangeRef = useRef(onHoverChange);
  onHoverChangeRef.current = onHoverChange;
  const onEnterGameModeRef = useRef(onEnterGameMode);
  onEnterGameModeRef.current = onEnterGameMode;
  const onShowScoreboardRef = useRef(onShowScoreboard);
  onShowScoreboardRef.current = onShowScoreboard;
  const onBasketScoredRef = useRef(onBasketScored);
  onBasketScoredRef.current = onBasketScored;
  const onBasketMissedRef = useRef(onBasketMissed);
  onBasketMissedRef.current = onBasketMissed;

  useEffect(() => {
    if (!isActive) return;
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const scene = new THREE.Scene();

    // Soft studio Image-Based Lighting (PMREM RoomEnvironment) for realistic paper, cloth, glass & metal
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;

    const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 120);
    camera.position.set(0, 0, 12.5);
    const camLookTarget = new THREE.Vector3(0, 0, 0);

    // Studio + overhead court spotlighting
    const hemiLight = new THREE.HemisphereLight(0xf6f8ff, 0x3b4250, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffaf0, 1.35);
    keyLight.position.set(5, 9, 8);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xc9ddff, 0.5);
    fillLight.position.set(-7, 2, 5);
    scene.add(fillLight);

    const hoopSpot = new THREE.SpotLight(0xfff5e4, 0, 32, Math.PI / 4.2, 0.52, 1.15);
    hoopSpot.position.set(-2.4, 9.8, 1.8);
    hoopSpot.target.position.set(0, 1.6, -5.8);
    scene.add(hoopSpot);
    scene.add(hoopSpot.target);

    const rimHighlight = new THREE.SpotLight(0xdcebff, 0, 24, Math.PI / 4, 0.65, 1.2);
    rimHighlight.position.set(4.5, 7.2, -1.5);
    rimHighlight.target.position.set(0, 2.2, -5.9);
    scene.add(rimHighlight);
    scene.add(rimHighlight.target);

    // Build 3D assets
    const airplane = createPaperAirplaneMesh();
    scene.add(airplane);

    const paperBall = createCrumpledPaperBallMesh();
    scene.add(paperBall);

    const contactShadow = createContactShadowMesh();
    scene.add(contactShadow);

    const court = createAnimatedCourt();
    scene.add(court.mesh);

    const hoop = createRealisticProHoop();
    scene.add(hoop.root);

    // Delicate flight trail for the orbiting airplane
    const TRAIL_LEN = 30;
    const trailPoints: THREE.Vector3[] = Array.from({ length: TRAIL_LEN }, () => new THREE.Vector3());
    const trailPosArr = new Float32Array(TRAIL_LEN * 3);
    const trailColorArr = new Float32Array(TRAIL_LEN * 3);
    const trailGeom = new THREE.BufferGeometry();
    trailGeom.setAttribute("position", new THREE.BufferAttribute(trailPosArr, 3));
    trailGeom.setAttribute("color", new THREE.BufferAttribute(trailColorArr, 3));
    const trailMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const trailLine = new THREE.Line(trailGeom, trailMat);
    scene.add(trailLine);

    // Celebratory swish sparks
    const sparks: SparkParticle[] = [];
    const sparkGeo = new THREE.PlaneGeometry(0.09, 0.15);
    const spawnSwishSparks = (origin: THREE.Vector3) => {
      const palette = [0xffc84a, 0xe5fe8d, 0xffffff, 0xe8421e];
      for (let i = 0; i < 30; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: palette[i % palette.length],
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 1,
        });
        const mesh = new THREE.Mesh(sparkGeo, mat);
        mesh.position.copy(origin);
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.8 + Math.random() * 4.2;
        const vel = new THREE.Vector3(
          Math.cos(angle) * speed,
          1.6 + Math.random() * 4.0,
          Math.sin(angle) * speed * 0.55
        );
        const rotVel = new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        );
        scene.add(mesh);
        sparks.push({ mesh, vel, rotVel, life: 0, maxLife: 0.85 + Math.random() * 0.65 });
      }
    };

    const getOrbitRadii = () => {
      const vHeight = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 12.5;
      const vWidth = vHeight * camera.aspect;
      return {
        rx: Math.min(vWidth * 0.39, 6.2),
        ry: Math.min(vHeight * 0.24, 2.2),
        rz: 2.75,
      };
    };

    const getOrbitPoint = (angle: number, target: THREE.Vector3) => {
      const { rx, ry, rz } = getOrbitRadii();
      target.set(
        rx * Math.cos(angle),
        ry * Math.sin(angle * 2) * 0.62 + Math.sin(angle) * 0.35,
        rz * Math.sin(angle)
      );
      return target;
    };

    // Choreographed Game & Flight State Machine
    type Mode = "orbit" | "introCrumple" | "ready" | "grabbed" | "shot";
    let mode: Mode = "orbit";
    let gameMode = false;

    // Staged intro timeline clock (seconds since first grab)
    // 0.00 - 0.72s: Paper plane visibly crumples into ball + email shrinks & fades out
    // 0.62 - 1.38s: Court lines draw smoothly into place
    // 1.24 - 1.90s: Hoop grows into place with settle shake + net wiggle + scoreboard slides in from left
    let gameIntroTime = 0;
    let exitGameTransition = 0;
    let crumpleStartPos = new THREE.Vector3();
    let scoreboardTriggered = false;
    let hoopLockWiggleTriggered = false;
    let hoopShakeEnergy = 0;

    const COURT_Y = -2.35;
    const BALL_RADIUS = 0.35;
    const READY_POS = new THREE.Vector3(0, -1.18, 3.25);

    let orbitAngle = 0.45;
    let curPos = getOrbitPoint(orbitAngle, new THREE.Vector3());
    let prevPos = curPos.clone();
    let velocity = new THREE.Vector3();
    let angVel = new THREE.Vector3();
    let currentQuat = new THREE.Quaternion();
    let hoverState: "idle" | "hover" | "grabbed" = "idle";

    // Grab / flick state
    let grabTarget = new THREE.Vector3();
    let swipeStartScreen = { x: 0, y: 0, t: 0 };
    let pointerScreenHistory: { x: number; y: number; t: number }[] = [];
    let shotElapsed = 0;
    let firstGroundContactAt: number | null = null;
    let scoredThisShot = false;
    let missedReported = false;
    let readyRespawnScale = 1;
    let hoopSwishEnergy = 0;
    let introProgress = 0;

    for (let i = 0; i < TRAIL_LEN; i++) {
      trailPoints[i].copy(curPos);
    }

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -READY_POS.z);

    const updateNdc = (clientX: number, clientY: number) => {
      pointerNdc.x = (clientX / window.innerWidth) * 2 - 1;
      pointerNdc.y = -(clientY / window.innerHeight) * 2 + 1;
    };

    const isPointerNearActor = (clientX: number, clientY: number) => {
      updateNdc(clientX, clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const radius = mode === "orbit" ? 1.35 : 1.55;
      return raycaster.ray.intersectsSphere(new THREE.Sphere(curPos, radius));
    };

    const projectPointerToPlane = (clientX: number, clientY: number, zPlane: number, out: THREE.Vector3) => {
      updateNdc(clientX, clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      dragPlane.constant = -zPlane;
      raycaster.ray.intersectPlane(dragPlane, out);
      return out;
    };

    const setHover = (next: "idle" | "hover" | "grabbed") => {
      if (hoverState !== next) {
        hoverState = next;
        onHoverChangeRef.current?.(next);
      }
    };

    const resetBallToReady = () => {
      mode = "ready";
      curPos.copy(READY_POS);
      prevPos.copy(READY_POS);
      velocity.set(0, 0, 0);
      angVel.set(0, 0, 0);
      readyRespawnScale = 0.01;
      scoredThisShot = false;
      missedReported = false;
      firstGroundContactAt = null;
      shotElapsed = 0;
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (isExitingRef.current) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("button")) return;

      // First grab of the orbiting airplane triggers the choreographed crumple -> court -> hoop -> scoreboard intro!
      if (mode === "orbit" && isPointerNearActor(e.clientX, e.clientY)) {
        planeInteractionRef.current = true;
        gameMode = true;
        gameIntroTime = 0;
        exitGameTransition = 0;
        scoreboardTriggered = false;
        hoopLockWiggleTriggered = false;
        hoopShakeEnergy = 0;
        crumpleStartPos.copy(curPos);
        mode = "introCrumple";
        setHover("idle");
        onEnterGameModeRef.current?.();
        return;
      }

      // Grabbing the ready crumpled paper ball to shoot
      if (mode === "ready" && isPointerNearActor(e.clientX, e.clientY)) {
        planeInteractionRef.current = true;
        mode = "grabbed";
        scoredThisShot = false;
        missedReported = false;
        firstGroundContactAt = null;
        setHover("grabbed");

        projectPointerToPlane(e.clientX, e.clientY, READY_POS.z, grabTarget);
        grabTarget.x = THREE.MathUtils.clamp(grabTarget.x, -4.5, 4.5);
        grabTarget.y = THREE.MathUtils.clamp(grabTarget.y, COURT_Y + BALL_RADIUS + 0.15, 3.2);

        const now = performance.now();
        swipeStartScreen = { x: e.clientX, y: e.clientY, t: now };
        pointerScreenHistory = [{ x: e.clientX, y: e.clientY, t: now }];
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (isExitingRef.current) return;

      if (mode === "grabbed") {
        projectPointerToPlane(e.clientX, e.clientY, READY_POS.z, grabTarget);
        grabTarget.x = THREE.MathUtils.clamp(grabTarget.x, -4.5, 4.5);
        grabTarget.y = THREE.MathUtils.clamp(grabTarget.y, COURT_Y + BALL_RADIUS + 0.15, 3.4);

        const now = performance.now();
        pointerScreenHistory.push({ x: e.clientX, y: e.clientY, t: now });
        while (pointerScreenHistory.length > 2 && now - pointerScreenHistory[0].t > 110) {
          pointerScreenHistory.shift();
        }
        return;
      }

      const target = e.target as HTMLElement | null;
      if (target?.closest("button")) {
        setHover("idle");
        return;
      }

      if (e.pointerType !== "touch" && (mode === "orbit" || mode === "ready")) {
        setHover(isPointerNearActor(e.clientX, e.clientY) ? "hover" : "idle");
      } else {
        setHover("idle");
      }
    };

    const handlePointerUp = () => {
      if (mode !== "grabbed") return;

      const last = pointerScreenHistory[pointerScreenHistory.length - 1] ?? swipeStartScreen;
      const first = pointerScreenHistory[0] ?? swipeStartScreen;
      const dtRecent = Math.max(0.016, (last.t - first.t) / 1000);

      const recentDyUp = first.y - last.y;
      const totalDyUp = swipeStartScreen.y - last.y;
      const recentDx = last.x - first.x;
      const totalDx = last.x - swipeStartScreen.x;

      const upSpeedPx = recentDyUp / dtRecent;
      const flickUpDist = Math.max(recentDyUp, totalDyUp);

      if (flickUpDist < 24 && upSpeedPx < 150) {
        resetBallToReady();
        setHover("idle");
        window.setTimeout(() => {
          planeInteractionRef.current = false;
        }, 60);
        return;
      }

      // Calibrated for clean swishes right through the center of the rim on straight upward flicks!
      const refSpeed = Math.max(upSpeedPx, flickUpDist * 3.8);
      // Smooth saturation curve centered so natural medium-brisk flicks (900-1750 px/s) land cleanly at ~0.98-1.03 power
      const normPower = THREE.MathUtils.clamp(
        0.74 + 0.36 * (1 - Math.exp(-refSpeed / 1050)),
        0.76,
        1.14
      );

      // Aim target slightly front-of-center inside the rim so straight throws swish cleanly instead of clipping the back rim
      const targetZ = hoop.rimCenterWorld.z + 0.05;
      const dzToRim = targetZ - curPos.z;
      const dyToRim = hoop.rimCenterWorld.y - curPos.y;
      const baseTime = 1.04;
      const gAbs = 22.5;

      const idealVz = dzToRim / baseTime;
      const idealVy = (dyToRim + 0.5 * gAbs * baseTime * baseTime) / baseTime;

      const vz = idealVz * normPower;
      const vy = idealVy * (0.91 + 0.09 * normPower);

      const effectiveDx = recentDx * 0.65 + totalDx * 0.35;
      const effectiveUp = Math.max(70, flickUpDist);
      const aimRatio = THREE.MathUtils.clamp(effectiveDx / effectiveUp, -0.95, 0.95);
      const vx = aimRatio * 6.4 - curPos.x * 0.58;

      velocity.set(vx, vy, vz);
      angVel.set(-10.5 * normPower, (Math.random() - 0.5) * 4.0, -vx * 0.8);
      shotElapsed = 0;
      firstGroundContactAt = null;
      scoredThisShot = false;
      missedReported = false;
      mode = "shot";
      setHover("idle");

      window.setTimeout(() => {
        planeInteractionRef.current = false;
      }, 60);
    };

    if (interactive) {
      stage.addEventListener("pointerdown", handlePointerDown);
      window.addEventListener("pointermove", handlePointerMove);
      window.addEventListener("pointerup", handlePointerUp);
      window.addEventListener("pointercancel", handlePointerUp);
    }

    const handleResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight, false);
    };
    window.addEventListener("resize", handleResize);

    // Scratch vectors
    const tmpNextPos = new THREE.Vector3();
    const tmpTangent = new THREE.Vector3();
    const tmpUp = new THREE.Vector3(0, 1, 0);
    const tmpAltUp = new THREE.Vector3(0, 0, 1);
    const tmpLookMat = new THREE.Matrix4();
    const tmpTargetQuat = new THREE.Quaternion();
    const tmpRollQuat = new THREE.Quaternion();
    const tmpZero = new THREE.Vector3(0, 0, 0);
    const camPosOrbit = new THREE.Vector3(0, 0, 12.5);
    const camPosGame = new THREE.Vector3(0, 1.55, 12.2);
    const lookOrbit = new THREE.Vector3(0, 0, 0);
    const lookGame = new THREE.Vector3(0, 0.3, -2.2);

    let lastTime = performance.now();
    let animFrameId = 0;

    const animate = (now: number) => {
      animFrameId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      // Handle external "Exit game" button cleanly
      if (!isGameModePropRef.current && gameMode) {
        gameMode = false;
        exitGameTransition = 1;
        mode = "orbit";
        scoredThisShot = false;
        missedReported = false;
        firstGroundContactAt = null;
        setHover("idle");
        for (let i = 0; i < TRAIL_LEN; i++) {
          trailPoints[i].copy(curPos);
        }
      }

      if (isExitingRef.current) {
        introProgress = Math.max(0, introProgress - dt * 3.8);
      } else {
        introProgress = Math.min(1, introProgress + dt * 2.4);
      }
      const easeIntro = 1 - Math.pow(1 - introProgress, 3);

      // Advance choreographed game-entry timeline or reverse exit transition
      let crumpleProgress = 0;
      let camBlend = 0;
      let courtDrawP = 0;
      let hoopGrowP = 0;

      if (gameMode) {
        gameIntroTime += dt;
        // Stage 1 (0.00s -> 0.72s): Visible slow crumple from plane into paper ball
        crumpleProgress = THREE.MathUtils.clamp(gameIntroTime / 0.72, 0, 1);

        // Camera smoothly glides to court shooting angle (0.35s -> 1.25s)
        const camRaw = THREE.MathUtils.clamp((gameIntroTime - 0.35) / 0.9, 0, 1);
        camBlend = 1 - Math.pow(1 - camRaw, 3);

        // Stage 2 (0.60s -> 1.38s): Court lines draw cleanly into place once ball is ready
        courtDrawP = THREE.MathUtils.clamp((gameIntroTime - 0.6) / 0.78, 0, 1);

        // Stage 3 (1.22s -> 1.72s): Hoop grows into place with elastic overshoot, settle shake & net wiggle
        hoopGrowP = THREE.MathUtils.clamp((gameIntroTime - 1.22) / 0.5, 0, 1);

        // Stage 4 (~1.32s): Trigger scoreboard slide-in from left as the hoop appears
        if (!scoreboardTriggered && gameIntroTime >= 1.32) {
          scoreboardTriggered = true;
          onShowScoreboardRef.current?.();
        }

        // Trigger tactile hoop settle shake & 3D net wiggle right as the hoop locks into place
        if (!hoopLockWiggleTriggered && gameIntroTime >= 1.54) {
          hoopLockWiggleTriggered = true;
          hoopShakeEnergy = 1.0;
          hoopSwishEnergy = 0.72;
        }
      } else if (exitGameTransition > 0) {
        exitGameTransition = Math.max(0, exitGameTransition - dt * 2.2);
        const e = exitGameTransition;
        crumpleProgress = e;
        camBlend = e;
        courtDrawP = e;
        hoopGrowP = e;
      }

      // Smooth camera transition
      camera.position.lerpVectors(camPosOrbit, camPosGame, camBlend);
      camLookTarget.lerpVectors(lookOrbit, lookGame, camBlend);
      camera.lookAt(camLookTarget);

      // Court progressive line draw & visibility
      if (courtDrawP > 0.005 && easeIntro > 0.01) {
        court.mesh.visible = true;
        court.drawProgress(courtDrawP);
        (court.mesh.material as THREE.MeshStandardMaterial).opacity = 0.94 * easeIntro;
      } else {
        court.mesh.visible = false;
      }

      // Hoop growth with elastic pop, settle shake, and spotlights
      const hoopVis = hoopGrowP * easeIntro;
      hoopSpot.intensity = 42 * hoopVis;
      rimHighlight.intensity = 18 * hoopVis;

      if (hoopGrowP > 0.005 && easeIntro > 0.01) {
        hoop.root.visible = true;
        // Back-out spring scale curve from baseline
        const c1 = 1.70158;
        const c3 = c1 + 1;
        const popScale =
          hoopGrowP >= 1
            ? 1
            : Math.max(0.001, 1 + c3 * Math.pow(hoopGrowP - 1, 3) + c1 * Math.pow(hoopGrowP - 1, 2));

        // Damped settle shake when hoop locks into place
        let shakeX = 0;
        let shakeRotZ = 0;
        if (hoopShakeEnergy > 0.005) {
          hoopShakeEnergy *= Math.exp(-6.5 * dt);
          const w = now * 0.055;
          shakeX = Math.sin(w) * 0.065 * hoopShakeEnergy;
          shakeRotZ = Math.sin(w * 0.9 + 0.5) * 0.022 * hoopShakeEnergy;
        } else {
          hoopShakeEnergy = 0;
        }

        // Grow smoothly upward from court baseline y = -2.35
        hoop.root.scale.setScalar(popScale * easeIntro);
        hoop.root.position.set(shakeX, (1 - popScale) * -2.35, 0);
        hoop.root.rotation.set(0, 0, shakeRotZ);
      } else {
        hoop.root.visible = false;
      }

      prevPos.copy(curPos);

      if (mode === "orbit") {
        if (!prefersReducedMotion) {
          orbitAngle += dt * 0.78;
        }
        getOrbitPoint(orbitAngle, curPos);
        getOrbitPoint(orbitAngle + 0.04, tmpNextPos);
        tmpTangent.subVectors(tmpNextPos, curPos);
        if (tmpTangent.lengthSq() > 1e-6) {
          velocity.copy(tmpTangent).multiplyScalar(1 / 0.04);
        }
      } else if (mode === "introCrumple") {
        // Hold briefly while crumpling so user watches it crumple, then glide smoothly into READY_POS
        const glideRaw = THREE.MathUtils.clamp((gameIntroTime - 0.32) / 0.56, 0, 1);
        const glideEase = 1 - Math.pow(1 - glideRaw, 3);
        curPos.lerpVectors(crumpleStartPos, READY_POS, glideEase);

        // Lively crumple spin as it folds into the paper ball
        paperBall.rotation.x += dt * (4.5 * (1 - glideEase) + 0.4);
        paperBall.rotation.y += dt * (5.2 * (1 - glideEase) + 0.5);

        if (gameIntroTime >= 0.88) {
          mode = "ready";
          readyRespawnScale = 1;
          curPos.copy(READY_POS);
          window.setTimeout(() => {
            planeInteractionRef.current = false;
          }, 50);
        }
      } else if (mode === "ready") {
        readyRespawnScale = Math.min(1, readyRespawnScale + dt * 5.0);
        const bob = prefersReducedMotion ? 0 : Math.sin(now * 0.0034) * 0.05;
        curPos.set(READY_POS.x, READY_POS.y + bob, READY_POS.z);
        paperBall.rotation.y += dt * 0.45;
        paperBall.rotation.x += dt * 0.18;
      } else if (mode === "grabbed") {
        const followLerp = 1 - Math.exp(-24 * dt);
        curPos.lerp(grabTarget, followLerp);
        paperBall.rotation.x += dt * 1.4;
        paperBall.rotation.y += dt * 1.8;
      } else if (mode === "shot") {
        shotElapsed += dt;

        // Crisp realistic gravity
        velocity.y -= 22.5 * dt;
        const airDrag = Math.exp(-0.035 * dt);
        velocity.multiplyScalar(airDrag);
        curPos.addScaledVector(velocity, dt);

        paperBall.rotation.x += angVel.x * dt;
        paperBall.rotation.y += angVel.y * dt;
        paperBall.rotation.z += angVel.z * dt;

        // 1. Tempered glass backboard collision (soft paper thud so bank shots drop cleanly in)
        const boardHitZ = hoop.boardPlaneZ + BALL_RADIUS;
        if (
          prevPos.z >= boardHitZ &&
          curPos.z < boardHitZ &&
          Math.abs(curPos.x) < hoop.boardHalfW &&
          Math.abs(curPos.y - hoop.boardCenterY) < hoop.boardHalfH
        ) {
          curPos.z = boardHitZ;
          velocity.z = Math.abs(velocity.z) * 0.28;
          velocity.x *= 0.62;
          velocity.y *= 0.68;
          angVel.x *= -0.4;
        }

        // 2. Solid hoop pole & padded base collision (so short shots never roll through the pole!)
        if (curPos.y >= COURT_Y && curPos.y <= hoop.poleTopY) {
          const isPadZone = curPos.y <= hoop.polePadTopY;
          const poleHalf = isPadZone ? 0.23 : 0.16;
          const hitDist = poleHalf + BALL_RADIUS;
          const dxPole = curPos.x;
          const dzPole = curPos.z - hoop.poleZ;
          const distPoleXZ = Math.hypot(dxPole, dzPole);
          if (distPoleXZ < hitDist && distPoleXZ > 0.0001) {
            const nx = dxPole / distPoleXZ;
            const nz = dzPole / distPoleXZ;
            curPos.x = nx * hitDist;
            curPos.z = hoop.poleZ + nz * hitDist;
            const vDotN = velocity.x * nx + velocity.z * nz;
            if (vDotN < 0) {
              // Soft, deadened paper bounce off padded pole / steel post
              const bounceFactor = isPadZone ? 1.22 : 1.32;
              velocity.x -= bounceFactor * vDotN * nx;
              velocity.z -= bounceFactor * vDotN * nz;
              velocity.x *= 0.65;
              velocity.z *= 0.65;
            }
          }
        }

        // 3. Pro orange rim collision & swish detection (soft paper rim contact, not rubbery basketball!)
        const dxRim = curPos.x - hoop.rimCenterWorld.x;
        const dzRim = curPos.z - hoop.rimCenterWorld.z;
        const distXZ = Math.hypot(dxRim, dzRim);
        const rimY = hoop.rimCenterWorld.y;

        if (
          !scoredThisShot &&
          prevPos.y > rimY &&
          curPos.y <= rimY &&
          distXZ < hoop.rimRadius * 1.1
        ) {
          // CLEAN SWISH (+3)!
          scoredThisShot = true;
          hoopSwishEnergy = 1.0;
          velocity.x *= 0.28;
          velocity.z *= 0.28;
          velocity.y = Math.max(velocity.y * 0.62, -5.8);
          spawnSwishSparks(hoop.rimCenterWorld);
          onBasketScoredRef.current?.();
        } else if (!scoredThisShot && Math.abs(curPos.y - rimY) < BALL_RADIUS * 0.85) {
          const distFromTube = Math.abs(distXZ - hoop.rimRadius);
          if (distFromTube < BALL_RADIUS * 0.52 && distXZ > 0.01) {
            // Short, light paper bounce off steel rim
            const nx = dxRim / distXZ;
            const nz = dzRim / distXZ;
            const rimPush = distXZ < hoop.rimRadius ? -1 : 1;
            velocity.x = velocity.x * 0.34 + nx * rimPush * 1.15;
            velocity.z = velocity.z * 0.34 + nz * rimPush * 1.15;
            velocity.y = Math.abs(velocity.y) * 0.22 + 0.85;
            curPos.y = rimY + BALL_RADIUS * 0.88;
          }
        }

        // 4. Short, realistic paper bounce & roll on court floor
        const floorY = COURT_Y + BALL_RADIUS;
        if (curPos.y <= floorY) {
          curPos.y = floorY;
          if (firstGroundContactAt === null) {
            firstGroundContactAt = shotElapsed;
            if (!scoredThisShot && !missedReported) {
              missedReported = true;
              onBasketMissedRef.current?.();
            }
          }

          if (Math.abs(velocity.y) > 0.75) {
            // Short light paper bounce
            velocity.y = Math.abs(velocity.y) * 0.28;
            velocity.x *= 0.74;
            velocity.z *= 0.74;
            angVel.multiplyScalar(0.65);
          } else {
            velocity.y = 0;
            const rollDamp = Math.exp(-2.6 * dt);
            velocity.x *= rollDamp;
            velocity.z *= rollDamp;
            angVel.set(velocity.z / BALL_RADIUS, angVel.y * rollDamp, -velocity.x / BALL_RADIUS);
          }
        }

        const outOfBounds = curPos.z < -13.5 || curPos.z > 9.5 || Math.abs(curPos.x) > 11;
        if (outOfBounds && !scoredThisShot && !missedReported) {
          missedReported = true;
          onBasketMissedRef.current?.();
        }

        const timeOnGround = firstGroundContactAt !== null ? shotElapsed - firstGroundContactAt : 0;
        const settledAfterGround = firstGroundContactAt !== null && timeOnGround >= 1.7;

        if (settledAfterGround || outOfBounds || shotElapsed > 4.4) {
          if (!scoredThisShot && !missedReported) {
            missedReported = true;
            onBasketMissedRef.current?.();
          }
          resetBallToReady();
        }
      }

      // Render slowed, clearly visible paper airplane -> crumpled paper ball morph
      if (crumpleProgress < 0.92) {
        airplane.visible = true;
        airplane.position.copy(curPos);

        const speed = velocity.length();
        if (mode === "orbit" && speed > 0.08) {
          const dir = velocity.clone().normalize();
          tmpLookMat.lookAt(dir, tmpZero, Math.abs(dir.y) > 0.97 ? tmpAltUp : tmpUp);
          tmpTargetQuat.setFromRotationMatrix(tmpLookMat);
          const bank = Math.sin(orbitAngle) * 0.48;
          tmpRollQuat.setFromAxisAngle(new THREE.Vector3(0, 0, 1), bank);
          tmpTargetQuat.multiply(tmpRollQuat);
          currentQuat.slerp(tmpTargetQuat, 1 - Math.exp(-9 * dt));
          airplane.quaternion.copy(currentQuat);
        }

        // Deliberate, visible non-uniform crumple squash & twist during Stage 1
        const cEase = Math.pow(crumpleProgress, 1.35);
        const hoverBoost = mode === "orbit" && hoverState === "hover" ? 1.08 : 1.0;
        const baseScale = 0.44 * easeIntro * hoverBoost;
        const sx = Math.max(0.001, baseScale * (1 - cEase * 0.92));
        const sy = Math.max(0.001, baseScale * (1 + Math.sin(crumpleProgress * Math.PI) * 0.35) * (1 - cEase * 0.85));
        const sz = Math.max(0.001, baseScale * (1 - cEase * 0.96));
        airplane.scale.set(sx, sy, sz);

        if (crumpleProgress > 0) {
          airplane.rotation.z += dt * 8.5;
          airplane.rotation.x += dt * 6.0;
        }
      } else {
        airplane.visible = false;
      }

      if (crumpleProgress > 0.22) {
        paperBall.visible = true;
        paperBall.position.copy(curPos);
        const popRaw = THREE.MathUtils.clamp((crumpleProgress - 0.22) / 0.78, 0, 1);
        // Tactile slight overshoot crumple bloom
        const c1 = 1.4;
        const easePop = 1 + (c1 + 1) * Math.pow(popRaw - 1, 3) + c1 * Math.pow(popRaw - 1, 2);
        const respawnEase = 1 - Math.pow(1 - readyRespawnScale, 3);
        const hoverBoost = mode === "grabbed" ? 1.06 : mode === "ready" && hoverState === "hover" ? 1.08 : 1.0;
        // Subtle crumple shudder while morphing
        const shudder = popRaw < 0.95 ? 1 + Math.sin(popRaw * Math.PI * 5) * 0.06 * (1 - popRaw) : 1;
        paperBall.scale.setScalar(Math.max(0.001, easeIntro * easePop * respawnEase * hoverBoost * shudder));

        // Ground contact shadow on court plane
        const heightAboveFloor = Math.max(0, curPos.y - (COURT_Y + BALL_RADIUS));
        const shadowFade = Math.exp(-heightAboveFloor * 0.36) * courtDrawP * easeIntro * respawnEase;
        const onCourtBounds = curPos.z > -8.0 && curPos.z < 3.9 && Math.abs(curPos.x) < 7.4;
        if (shadowFade > 0.02 && onCourtBounds) {
          contactShadow.visible = true;
          contactShadow.position.set(curPos.x, COURT_Y + 0.015, curPos.z);
          contactShadow.scale.setScalar(0.84 + heightAboveFloor * 0.15);
          (contactShadow.material as THREE.MeshBasicMaterial).opacity = shadowFade * 0.85;
        } else {
          contactShadow.visible = false;
        }
      } else {
        paperBall.visible = false;
        contactShadow.visible = false;
      }

      // Dynamic z-index layering relative to email
      const shouldBeInFront = gameMode || exitGameTransition > 0 || curPos.z >= 0;
      const desiredZ = shouldBeInFront ? "30" : "10";
      if (canvas.style.zIndex !== desiredZ) {
        canvas.style.zIndex = desiredZ;
      }

      // Orbit flight trail (fades out cleanly once airplane starts crumpling)
      const trailFadeOut = Math.max(0, 1 - crumpleProgress * 2.5);
      if (trailFadeOut > 0.01) {
        trailLine.visible = true;
        const tailWorld = new THREE.Vector3(0, 0, -0.46)
          .applyQuaternion(airplane.quaternion)
          .add(curPos);
        for (let i = TRAIL_LEN - 1; i > 0; i--) {
          trailPoints[i].copy(trailPoints[i - 1]);
        }
        trailPoints[0].copy(tailWorld);

        const posAttr = trailGeom.attributes.position as THREE.BufferAttribute;
        const colAttr = trailGeom.attributes.color as THREE.BufferAttribute;
        for (let i = 0; i < TRAIL_LEN; i++) {
          const p = trailPoints[i];
          posAttr.setXYZ(i, p.x, p.y, p.z);
          const fade = Math.pow(1 - i / (TRAIL_LEN - 1), 1.8) * 0.72 * easeIntro * trailFadeOut;
          colAttr.setXYZ(i, 0.94 * fade, 0.95 * fade, 0.86 * fade);
        }
        posAttr.needsUpdate = true;
        colAttr.needsUpdate = true;
      } else {
        trailLine.visible = false;
      }

      // Animate soft 3D woven cotton net (wiggle on hoop arrival + swish + soft idle sway)
      if (hoop.root.visible) {
        if (hoopSwishEnergy > 0.005) {
          hoopSwishEnergy *= Math.exp(-2.3 * dt);
        } else {
          hoopSwishEnergy = 0;
        }
        hoop.updateNet(now, hoopSwishEnergy);
      }

      // Update swish sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          scene.remove(sp.mesh);
          (sp.mesh.material as THREE.Material).dispose();
          sparks.splice(i, 1);
          continue;
        }
        sp.vel.y -= 11.5 * dt;
        sp.mesh.position.addScaledVector(sp.vel, dt);
        sp.mesh.rotation.x += sp.rotVel.x * dt;
        sp.mesh.rotation.y += sp.rotVel.y * dt;
        sp.mesh.rotation.z += sp.rotVel.z * dt;
        (sp.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - sp.life / sp.maxLife;
      }

      renderer.render(scene, camera);
    };

    animFrameId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animFrameId);
      if (interactive) {
        stage.removeEventListener("pointerdown", handlePointerDown);
        window.removeEventListener("pointermove", handlePointerMove);
        window.removeEventListener("pointerup", handlePointerUp);
        window.removeEventListener("pointercancel", handlePointerUp);
      }
      window.removeEventListener("resize", handleResize);
      setHover("idle");

      sparks.forEach((sp) => {
        scene.remove(sp.mesh);
        (sp.mesh.material as THREE.Material).dispose();
      });
      sparkGeo.dispose();

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.LineSegments) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            const mat = obj.material as THREE.MeshPhysicalMaterial | undefined;
            mat?.map?.dispose();
            mat?.bumpMap?.dispose();
            mat?.dispose();
          }
        }
      });
      envRT.dispose();
      pmremGenerator.dispose();
      renderer.dispose();
    };
  }, [isActive, interactive, stageRef, planeInteractionRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none"
      style={{ zIndex: 30 }}
    />
  );
}
