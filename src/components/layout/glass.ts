// Orthographic glass surface. Blend the distance fields before computing
// normals so the reflections flow across the joins between drops.
const fragment = `
precision highp float;
varying vec2 uv;
uniform float time;

float merge(float a, float b) {
  float k = .24;
  float h = max(k - abs(a-b), 0.) / k;
  return min(a,b) - h*h*k*.25;
}

// Mirror the 64-unit VaultMarkPaths geometry. The inner arch grows
// through the drop, leaving the keyhole suspended in the opening.
float emblem(vec2 p, float t) {
  vec2 q = vec2(abs(p.x), -p.y) * 50. + vec2(0.,32.);
  float radius = length(vec2(q.x, min(q.y-31., 0.)));
  float arch = max(radius-27., q.y-62.);
  float opening = radius - mix(-5.,17.,t);
  float split = 9.5 - (q.y-5.73)*.256 - q.x;
  arch = max(max(arch, -opening), split - 20.*(1.-t));
  float crown = max(abs(q.y-7.75)-5.75, q.x-7.+(q.y-2.)*.278);
  float key = min(length(q-vec2(0.,35.))-4.5, max(q.x-2.,abs(q.y-41.)-5.));
  return min(min(arch,crown),key)*.02;
}

// Fold the rotating door into identical sectors for the locking bolts
// and the three arms of the handle. The studio lights stay stationary.
vec2 sector(vec2 p, float count, float turn) {
  float stepAngle = 6.2831853 / count;
  float a = mod(atan(p.y,p.x) + turn + .5*stepAngle, stepAngle) - .5*stepAngle;
  return length(p) * vec2(cos(a),sin(a));
}

float door(vec2 p) {
  // The wheel eases through half a turn. The bolts slide under the
  // bezel as the wheel settles into its final position.
  float turn = 3.14159265*smoothstep(2.49,4.43,time);
  float retract = smoothstep(3.57,4.14,time);
  float radius = length(p);
  float rim = abs(radius-.57)-.064;
  vec2 bolt = sector(p,10.,turn);
  float bolts = max(abs(bolt.x-.64+.078*retract)-.055,abs(bolt.y)-.046)-.014+.019*retract;
  vec2 arm = sector(p,3.,turn-1.57);
  float bar = length(arm-vec2(clamp(arm.x,0.,.365),0.))-.039;
  float grip = length(arm-vec2(.365,0.))-.066;
  float wheel = min(abs(radius-.36)-.026,min(bar,grip));
  return min(min(rim,bolts),min(wheel,radius-.137));
}

float surface(vec2 p) {
  if (time >= 2.62) return door(p);
  if (time >= 1.74 && time <= 2.03) return emblem(p, 1.);
  float join = smoothstep(.12, 1.16, time);
  float spread = 1. - join;
  float angle = time * 1.65 - .39;
  vec2 axis = vec2(cos(angle), sin(angle));
  float core = length(p + axis*.19*spread) - mix(.36,.615,join);
  float a = length(p - axis*.73*spread) - .225;
  float b = length(p + vec2(axis.y,-axis.x)*.73*spread) - .14;
  float wave = sin(p.x*6. + time*5.) * cos(p.y*5. - time*4.);
  float drop = merge(merge(core,a),b) + wave*.028;
  float form = smoothstep(.87,1.52,time);
  float logo = mix(drop, emblem(p,smoothstep(1.05,1.74,time)), form);
  if (time <= 2.03) return logo;
  float morph = smoothstep(2.03,2.62,time);
  // Extra material keeps the arch connected while its feet curl into the rim.
  return mix(logo,door(p),morph) - .32*morph*(1.-morph);
}

float glow(float d, float width) {
  return 1. / (1. + d*d*width);
}

// Curved strips of warm key light and cool reflected light.
vec3 studio(vec2 p) {
  float y = p.y - .42*sin(p.x*2.1 + time*1.45) + p.x*.27;
  vec3 c = vec3(.024,.031,.048);
  c += vec3(.42,.58,.79)*glow(y+.42,17.);
  c += vec3(1.,.71,.39)*glow(y-.46,26.);
  c += vec3(1.,.92,.79)*glow(y-.38,690.);
  c += vec3(.64,.82,1.)*glow(y+.59,430.);
  return c;
}

void main() {
  vec2 p = uv;
  if (time >= 2.62 && dot(p,p) > .53) { gl_FragColor = vec4(0.); return; }
  float d = surface(p);
  float pixel = .006;
  float face = smoothstep(2.31,2.64,time) * (1.-smoothstep(.58,.59,length(p)));
  if (d > pixel && face == 0.) { gl_FragColor = vec4(0.); return; }
  vec2 grad = vec2(surface(p+vec2(.002,0.)),surface(p+vec2(0.,.002))) - d;
  float edge = exp(mix(5.8,18.,smoothstep(1.,1.6,time))*min(0.,d));
  vec2 n = normalize(grad + .000001);
  vec2 lens = p - n * (.18 + 1.45*edge) * edge;
  vec3 color = studio(lens)*(.47+.51*edge);
  vec2 r = n * (1. - 2.*edge);
  float light = dot(n,vec2(-.62,.785));
  color += studio(r*1.8 + p)*(.84*edge);
  color += vec3(1.,.95,.85)*glow(light-.88,190.)*glow(edge-.56,42.);
  color += vec3(.7,.85,1.)*glow(light+.94,240.)*glow(edge-.68,80.);
  color += vec3(1.,.95,.88)*pow(edge,18.)*(.38+light*light);
  color *= .64 + .36*smoothstep(.1,.52,edge);
  float alpha = 1.-smoothstep(-pixel,pixel,d);

  vec3 plate = vec3(.045,.056,.078) + studio(p)*.23;
  plate += vec3(.95,.74,.45)*glow(length(p)-.457,48000.);
  // Engraved minute marks catch the light as it crosses the face.
  vec2 tick = sector(p,60.,0.);
  float engraving = (1.-smoothstep(.003,.009,abs(tick.y)))
                  * (1.-smoothstep(.009,.015,abs(tick.x-.48)));
  plate += vec3(.70,.55,.32)*engraving;
  float sweep = dot(p,vec2(.88,.48))-mix(-1.,1.,smoothstep(2.72,4.12,time));
  vec3 sheen = vec3(1.,.85,.59)*smoothstep(2.57,2.85,time);
  color += sheen*(.32*glow(sweep,45.)+.53*glow(sweep,740.))*(.22+edge);
  plate += sheen*.23*glow(sweep,55.);
  plate *= .58 + .42*smoothstep(0.,.06,d);
  gl_FragColor = vec4(color*alpha + plate*face*(1.-alpha), alpha + face*(1.-alpha));
}
`;

export function drawGlass(canvas: HTMLCanvasElement, begin: () => Animation | undefined) {
  const gl = canvas.getContext("webgl", { antialias: false, depth: false });
  if (!gl) return;

  const program = gl.createProgram();
  const buffer = gl.createBuffer();
  if (!program || !buffer) return;

  function attach(type: number, source: string) {
    const shader = gl?.createShader(type);
    if (!gl || !shader) return;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }

  attach(gl.VERTEX_SHADER, `
    attribute vec2 position;
    varying vec2 uv;
    void main() {
      uv = position;
      gl_Position = vec4(position, 0., 1.);
    }
  `);
  attach(gl.FRAGMENT_SHADER, fragment);
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  gl.linkProgram(program);
  let frame = 0;
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    cancelAnimationFrame(frame);
    delete canvas.dataset.ready;
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
  };

  function prepare() {
    if (!gl || released) return;
    // Checking LINK_STATUS immediately after linking can block the main thread.
    if (parallel && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) {
      frame = requestAnimationFrame(prepare);
      return;
    }
    if (gl.isContextLost() || !gl.getProgramParameter(program, gl.LINK_STATUS)) {
      release();
      begin();
      return;
    }
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "position");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const time = gl.getUniformLocation(program, "time");

    // Pay for the driver's first draw before starting the visible timeline.
    gl.uniform1f(time, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    frame = requestAnimationFrame(() => {
      const timeline = begin();
      if (!timeline) return release();
      canvas.dataset.ready = "true";
      const render = () => {
        if (released || gl.isContextLost()) return;
        const elapsed = Number(timeline.currentTime ?? 0);
        gl.uniform1f(time, elapsed / 1000);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (elapsed < 4880) frame = requestAnimationFrame(render);
      };
      render();
    });
  }

  frame = requestAnimationFrame(prepare);
  return release;
}
