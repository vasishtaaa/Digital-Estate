import sharp from "sharp";
import { readFile } from "node:fs/promises";

// Render the decorative sign-in medallion once, outside the browser.
const emblem = (await readFile("public/brand/digitalestate-mark.svg", "utf8")).match(/<path[^>]+>/g).join("");
const circle = (radius, fill, stroke = "none", width = 1) =>
  `<circle r="${radius}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
const repeat = (n, f) => Array.from({length:n}, (_,i) =>
  `<g transform="rotate(${i*360/n})">${f(i)}</g>`).join("");
const gradient = (id, colors, x2="80%", y2="100%") =>
  `<linearGradient id="${id}" x2="${x2}" y2="${y2}">${colors.split(" ").map((c,i,a) =>
    `<stop offset="${i/(a.length-1)}" stop-color="#${c}"/>`).join("")}</linearGradient>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-500 -500 1000 1000" width="2800" height="2800">
<defs>
  ${gradient("gold","80501e dca765 fff4ce e9bd7c 96612e 553113 efbf79 ffeac2 946332")}
  ${gradient("brass","372313 936333 fcd193 a87540 3e2511 211508 bd8751")}
  ${gradient("edge","ffffff c4b599 49423a 161414 020202 161410 756249")}
  ${gradient("steel","151310 544737 2c2925 161514 090908 020202 29251f")}
  ${gradient("black","38332b 171615 0d0d0c 050505 0c0b0a")}
  ${gradient("leather","151310 332c23 191714 0c0b0a 080707 191612")}
  <radialGradient id="vignette"><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".82"/></radialGradient>
  <radialGradient id="shade"><stop offset=".72" stop-color="#000"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
</defs>
<rect x="-500" y="-500" width="1000" height="1000" fill="url(#leather)"/>
${[452,458,467].map(r=>circle(r,"none","url(#steel)",2)).join("")}
<g transform="translate(38 62)">${circle(420,"url(#shade)")}</g>
${circle(354,"#040403","url(#edge)",2)}
${circle(346,"url(#steel)","url(#brass)",3)}
${circle(333,"url(#black)","#090705",2)}
${circle(329,"none","url(#edge)",1.5)}
${circle(309,"#030302","url(#brass)",2)}
${circle(302,"url(#steel)","url(#gold)",4)}
${circle(293,"url(#black)","#060504",2)}
${circle(287,"none","url(#brass)",1)}
${repeat(120,i=>`<path d="M0 -279v${i%10===0?27:i%5===0?21:11}" stroke="${i%5===0?"#f4c886":"#ad946e"}" stroke-width="${i%5===0?3:1.4}"/>`)}
${repeat(12,i=>`<text x="0" y="-229" font-family="Arial" fill="#e0bf8e" font-size="15" letter-spacing="2" text-anchor="middle">${String(i*5).padStart(2,"0")}</text>`)}
<path d="M-10 -324H10L0 -310Z" fill="url(#gold)"/>
${circle(213,"#030302","url(#brass)",2)}
<g transform="translate(10 12)">${circle(210,"url(#shade)")}</g>
${circle(199,"url(#steel)","url(#edge)",3)}
${repeat(144,()=>'<path d="M0 -198v21" stroke="#040303" stroke-width="4"/><path d="M2 -198v21" stroke="#958168" stroke-width="1.3"/>')}
${circle(182,"url(#steel)","url(#gold)",4)}
${circle(172,"url(#brass)","#070605",2)}
${circle(168,"url(#black)","url(#gold)",2)}
${circle(157,"none","url(#brass)",1)}
${repeat(96,()=>'<path d="M0 -151v2" stroke="#b69460" stroke-width="2"/>')}
<g transform="translate(-72 -67) scale(2.35)" fill="#000">${emblem}</g>
<g transform="translate(-75 -75) scale(2.35)" fill="url(#gold)" stroke="url(#brass)" stroke-width=".5">${emblem}</g>
<rect x="-500" y="-500" width="1000" height="1000" fill="url(#vignette)"/>
</svg>`;
const size = 1600;
const pixels = await sharp(Buffer.from(svg)).resize(size).removeAlpha().raw().toBuffer();
let seed = 710;
for (let i=0; i<size*size; i++) {
  const x=i%size-size/2, y=Math.floor(i/size)-size/2;
  const radius=Math.hypot(x,y)/1.6;
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  const grain=(seed/4294967296-.5)*(radius>354 ? 0.68 : 0.20);
  const brushed=radius<354 ? Math.sin(radius*3.3)*.047 : 0;
  for (let c=0; c<3; c++) {
    const j=i*3+c;
    pixels[j]=Math.min(255,Math.round(pixels[j]*(1+grain+brushed)));
  }
}
await sharp(pixels,{raw:{width:size,height:size,channels:3}}).webp({quality:91}).toFile("public/brand/vault-seal.webp");
