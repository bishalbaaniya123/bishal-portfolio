// The background: clear, folded glass drawn with one small shader.
// It renders at low resolution and a gentle frame rate so scrolling always comes first,
// pauses when hidden, and holds still for people who prefer less motion.
export function startFluid(canvas, still) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) {
    canvas.remove();
    return () => {};
  }

  const vertex = 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }';
  const fragment = `
    precision highp float;
    uniform vec2 size;
    uniform float time, scroll, dark;

    vec2 warp(vec2 p) {
      for (int i = 1; i < 5; i++) {
        float f = float(i);
        p.x += .60 / f * sin(f * 1.2 * p.y + time * .22 + f * 1.7);
        p.y += .54 / f * cos(f * 1.1 * p.x - time * .18 + f * 2.3);
      }
      return p;
    }
    float height(vec2 p) {
      vec2 q = warp(p);
      return sin(q.x * 1.5) * .5 + cos(q.y * 1.3 + q.x * .5) * .5;
    }

    void main() {
      vec2 p = (gl_FragCoord.xy / size - .5) * vec2(size.x / size.y, 1.) * 2.;
      p.y -= scroll * .30;

      float e = .014;
      float h = height(p);
      vec3 n = normalize(vec3(h - height(p + vec2(e, 0.)), h - height(p + vec2(0., e)), e * 1.7));
      float light = dot(n, normalize(vec3(-.45, .7, .55)));
      float sheen = pow(max(light, 0.), 26.);
      float slope = 1. - n.z;

      // Nearly colorless, with a trace of the rainbow that clear glass shows at its edges.
      vec3 prism = .5 + .5 * cos(6.283 * (h * .9 + vec3(0., .33, .67)));
      vec3 day = vec3(.950, .951, .960) - slope * .21 + max(light - .55, 0.) * .05 + sheen * .22;
      day += (prism - .5) * slope * .10;
      vec3 night = vec3(.034, .034, .039) + slope * .125 + sheen * .27;
      night += (prism - .5) * slope * .08;

      vec3 color = mix(day, night, dark);
      float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;
      gl_FragColor = vec4(color + grain * .006, 1.);
    }`;

  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  };
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'a');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const at = Object.fromEntries(['size', 'time', 'scroll', 'dark'].map((n) => [n, gl.getUniformLocation(program, n)]));

  let dark = 0;
  let darkTo = 0;
  let scroll = 0;
  let clock = 9;
  let last = 0;

  const resize = () => {
    const width = Math.max(2, Math.round(canvas.clientWidth * 0.4));
    const height = Math.max(2, Math.round(canvas.clientHeight * 0.4));
    // Phones report a resize whenever the address bar hides, in the middle of a scroll.
    if (canvas.width === width && canvas.height === height) return;
    canvas.width = width;
    canvas.height = height;
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  const paint = () => {
    gl.uniform2f(at.size, canvas.width, canvas.height);
    gl.uniform1f(at.time, clock);
    gl.uniform1f(at.scroll, scroll);
    gl.uniform1f(at.dark, dark);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  let seen = false;
  let waiting = 0;
  const frame = (now) => {
    waiting = seen ? requestAnimationFrame(frame) : 0;
    if (document.hidden || now - last < 30) return;
    const step = Math.min(now - last, 60) / 1000;
    last = now;
    clock += step;
    dark += (darkTo - dark) * Math.min(1, step * 6);
    scroll += (scrollY / innerHeight - scroll) * Math.min(1, step * 5);
    paint();
  };

  addEventListener('resize', () => { resize(); paint(); });
  resize();
  paint();
  if (!still) {
    new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      if (seen && !waiting) waiting = requestAnimationFrame(frame);
    }).observe(canvas);
  }

  return (isDark, instant) => {
    darkTo = isDark ? 1 : 0;
    if (instant || still) dark = darkTo;
    paint();
  };
}
