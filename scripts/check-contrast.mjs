import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/styles/tokens.css", import.meta.url), "utf8");
const surfaces = ["bg", "surface", "surface-muted", "surface-raised"];
const statuses = ["accent", "brass", "danger", "info"];
const failures = [];
let checks = 0;

function declarations(selector) {
  const body = css.split(`${selector} {`)[1]?.split("}")[0];
  if (!body) throw new Error(`Missing palette for ${selector}`);
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value]));
}

function channels(value) {
  if (/^#[\da-f]{6}$/i.test(value)) {
    return [...value.slice(1).matchAll(/../g)].map(([channel]) => Number.parseInt(channel, 16));
  }
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(value);
  if (rgb) return rgb.slice(1).filter((channel) => channel !== undefined).map(Number);
  throw new Error(`Unsupported color value: ${value}`);
}

function composite(foreground, background) {
  const alpha = foreground[3] ?? 1;
  return background.map((base, index) => foreground[index] * alpha + base * (1 - alpha));
}

function luminance(color) {
  const linear = color.map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

function check(theme, palette, foreground, background, minimum, underlay = "bg") {
  const base = channels(palette[underlay]);
  const back = composite(channels(palette[background]), base);
  const front = composite(channels(palette[foreground]), back);
  const levels = [luminance(front), luminance(back)];
  const ratio = (Math.max(...levels) + 0.05) / (Math.min(...levels) + 0.05);
  checks++;
  if (ratio < minimum) {
    failures.push(`${theme}: ${foreground} on ${background} over ${underlay} = ${ratio.toFixed(2)} (requires ${minimum}:1)`);
  }
}

const light = declarations(":root");
const dark = declarations(':root[data-theme="dark"]');
const systemDark = declarations(":root:not([data-theme])");

for (const [name, value] of Object.entries(dark)) {
  if (systemDark[name] !== value) failures.push(`System dark theme differs at --${name}`);
}

for (const [theme, palette] of [["Light", light], ["Dark", dark]]) {
  for (const surface of surfaces) {
    for (const foreground of ["ink", "ink-muted", ...statuses, "accent-hover"]) {
      check(theme, palette, foreground, surface, 4.5);
    }
    for (const indicator of ["focus", "line-strong", "danger"]) {
      check(theme, palette, indicator, surface, 3);
    }
    for (const status of statuses) {
      check(theme, palette, status, `${status}-soft`, 4.5, surface);
      check(theme, palette, "ink", `${status}-soft`, 4.5, surface);
      check(theme, palette, "ink-muted", `${status}-soft`, 4.5, surface);
    }
  }
  check(theme, palette, "on-accent", "accent", 4.5);
  check(theme, palette, "on-accent", "accent-hover", 4.5);
  check(theme, palette, "on-accent", "accent-pressed", 4.5);
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
} else {
  console.log(`${checks} WCAG contrast checks passed in light and dark themes.`);
}
