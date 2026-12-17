const {
  Cam, circ, clamp, facing, fit, prism, proj, rad, rings, seg, spring, stepS,
  flatDot, mk, place, pointer, put, register, disposer, solid,
} = HL;

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  const C = Cam(45, 0.5, 1.84);
  fit(C, [[-64, -64, 0], [64, 64, -35], [-64, 64, 0], [64, -64, 0],
    [-22, -22, 25]], 200, 166);
  const P = proj(C), front = facing(C);
  const g = mk("g", {}, svg);

  function plate(pair, bottom, top) {
    put(solid(g), prism(P, front, pair[0], pair[1], bottom, top));
  }
  function disk(radius, bottom, top) {
    plate([circ(radius, 96), circ(radius - 1.6, 96)], bottom, top);
  }

  // A recessed seam separates the steel door from its frame.
  plate(rings(-64, -64, 64, 64, 16, 2), -35, -12);
  plate(rings(-61, -61, 61, 61, 14, 1), -12, -9);
  plate(rings(-64, -64, 64, 64, 16, 2), -9, 0);
  for (const x of [-48, 48]) {
    for (const y of [-48, 48]) {
      plate(rings(x - 4, y - 4, x + 4, y + 4, 4, 1), 0, 1.5);
      mk("path", { class: "nf lo", d: seg(P(x - 2, y, 1.5), P(x + 2, y, 1.5)) }, g);
    }
  }

  disk(55, 0, 5);
  // Zero faces the far corner. Positive angles turn clockwise on screen.
  function dialPoint(angle, radius, z) {
    const a = rad(angle - 135);
    return P(radius * Math.cos(a), radius * Math.sin(a), z);
  }
  let ticks = "";
  for (let i = 0; i < 48; i++) {
    const angle = i * 7.5;
    ticks += seg(dialPoint(angle, i % 4 ? 48 : 43, 5), dialPoint(angle, 51, 5));
  }
  mk("path", { class: "nf", d: ticks }, g);
  disk(39, 5, 13);
  disk(34, 13, 17);

  const handle = solid(g);
  handle.sil.classList.add("hi");
  const mark = flatDot(g, C, 3, "dot");
  const grip = rings(-8, -25, 8, 32, 8, 1.6);
  const rest = -38, turn = spring(rest);
  let limit = value, position = null, drawn = NaN;

  function draw() {
    const angle = clamp(turn.x, -150, 150);
    if (angle === drawn) return;
    drawn = angle;
    const a = rad(angle - 225), c = Math.cos(a), s = Math.sin(a);
    const rotate = ring => ring.map(({ u, v, nu, nv }) => ({
      u: u * c - v * s, v: u * s + v * c,
      nu: nu * c - nv * s, nv: nu * s + nv * c,
    }));
    put(handle, prism(P, front, rotate(grip[0]), rotate(grip[1]), 17, 25));
    place(mark, dialPoint(angle, 24, 25));
    if (position !== null) read.textContent = Math.round(angle) + "°";
  }
  draw();
  const loop = register(stage, dt => {
    const moving = stepS(turn, dt);
    draw();
    return moving;
  });
  bag.add(loop.unregister);
  function aim(x) {
    position = x;
    turn.t = x === null ? rest : clamp((x - 200) / 145, -1, 1) * limit;
    read.textContent = x === null ? "rest" : Math.round(drawn) + "°";
    loop.wake();
  }
  bag.add(pointer(stage, { move: p => aim(p[0]), leave: () => aim(null) }));
  bag.add(() => svg.replaceChildren());
  return {
    set(v) { limit = v; aim(position); },
    destroy: bag.dispose,
  };
}

hairline({
  name: "vault-dial",
  means: "Move left or right to turn the vault dial. Lift away and the handle settles back into place.",
  rules: [1, 3, 4, 5, 8, 9],
  range: [60, 105, 150],
  tour: [[80, 143], [200, 108], [320, 143], null],
  mount,
});
