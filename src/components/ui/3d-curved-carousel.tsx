"use client"

import * as React from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"

// A photo carousel seen through a curved lens. The cards sit on one WebGL canvas:
// the middle one reads flat, and the further a card travels from the centre, the
// taller and more bent it grows, with a fringe of chromatic split at the rim.
// Drag, flick, arrow keys or the buttons; it settles on a spring and loops.

export type LensSlide = {
  title: string
  /** Small line above the title, e.g. a place or a category. */
  kicker?: string
  /** One short line under the title. */
  caption?: string
  /** Photo URL. Portrait (about 4:5) reads best. Remote URLs need CORS. */
  image: string
  alt?: string
}

export type CurvedLensCarouselProps = {
  slides: LensSlide[]
  /** Small label, top left. */
  label?: React.ReactNode
  /** How hard the lens bends the outer cards. 0 is flat. */
  bend?: number
  /** Stage colour behind the cards. */
  background?: string
  /** Text colour on the stage. */
  ink?: string
  /** Stage height. Keep it a definite length; percentages collapse once installed. */
  height?: string
  className?: string
  onChange?: (index: number) => void
}

// #region motion
/** Wraps any index into 0..n-1. */
export function wrap(i: number, n: number): number {
  return n > 0 ? ((i % n) + n) % n : 0
}

/** Signed distance of slide i from the scroll position, taking the short way round a loop of n. */
export function offsetOf(i: number, pos: number, n: number): number {
  if (n <= 0) return 0
  const d = wrap(i - pos + n / 2, n) - n / 2
  return d
}

/** Where a flick comes to rest: the nearest whole slide past the release, at most `max` away. */
export function restFor(pos: number, velocity: number, max = 3): number {
  const throwTo = pos + Math.max(-max, Math.min(max, velocity * 0.18))
  return Math.round(throwTo)
}

/** One step of a critically damped spring (slides, slides/s, seconds). */
export function springStep(pos: number, vel: number, target: number, dt: number, omega = 11): [number, number] {
  const a = (target - pos) * omega * omega - vel * 2 * omega
  const v = vel + a * dt
  return [pos + v * dt, v]
}

/** Card size in px for a stage of w × h: portrait cards, smaller share of a wide stage. */
export function cardSize(w: number, h: number): [number, number] {
  const cw = Math.min(w < 640 ? w * 0.56 : w * 0.22, h * 0.34)
  return [Math.round(cw), Math.round(cw * 1.25)]
}

/** "01" style counter. */
export function pad2(n: number): string {
  return n < 10 ? "0" + n : String(n)
}
// #endregion

const VERT =
  "attribute vec2 aPos;" +
  "uniform vec2 uRes;uniform vec2 uSize;uniform float uX;uniform float uBend;uniform float uVel;uniform float uIntro;uniform float uLift;" +
  "varying vec2 vUv;varying float vX;" +
  "void main(){" +
  "vec2 p=vec2(uX+(aPos.x-.5)*uSize.x,(aPos.y-.5)*uSize.y);" +
  "p.y-=(1.-uIntro)*uSize.y*.9;" +
  "vec2 n=p/(uRes*.5);" +
  "float x=clamp(n.x,-1.4,1.4);" +
  "n.y*=1.+uBend*x*x;" +
  "n.y+=uVel*.05*sin(aPos.x*3.14159)*(aPos.y-.5);" +
  "n.x*=1.-.06*uBend*x*x;n.y+=uLift;" +
  "vUv=aPos;vX=x;" +
  "gl_Position=vec4(n,0.,1.);}"

const FRAG =
  "precision highp float;" +
  "uniform sampler2D uTex;uniform vec2 uSize;uniform float uAspect;uniform float uVel;uniform float uIntro;uniform float uShift;uniform float uReady;" +
  "varying vec2 vUv;varying float vX;" +
  "float box(vec2 q,vec2 b,float r){vec2 d=abs(q)-b+r;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}" +
  "void main(){" +
  "float a=uSize.x/uSize.y;vec2 uv=vUv-.5;" +
  "if(uAspect>a)uv.x*=a/uAspect;else uv.y*=uAspect/a;" +
  "uv=uv/1.12+.5;uv.x+=uShift;" +
  "float ca=(.0012+.0045*vX*vX)*(1.+abs(uVel)*1.2);" +
  "vec3 c=vec3(texture2D(uTex,uv+vec2(ca,0.)).r,texture2D(uTex,uv).g,texture2D(uTex,uv-vec2(ca,0.)).b);" +
  "c=mix(vec3(.11,.11,.12),c,uReady);" +
  "c*=1.-.42*min(1.,vX*vX);" +
  "float d=box((vUv-.5)*uSize,uSize*.5,14.);" +
  "float rim=smoothstep(-5.,0.,d);" +
  "c+=rim*.10;" +
  "c+=.07*smoothstep(.55,1.,vUv.y)*(1.-abs(vX));" +
  "float al=smoothstep(.75,-.75,d)*uIntro;" +
  "gl_FragColor=vec4(c*al,al);}"

type TextureEntry = {
  tex: WebGLTexture | null
  aspect: number
  ready: number
}

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type)
  if (!s) return null
  gl.shaderSource(s, src)
  gl.compileShader(s)
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s)
    return null
  }
  return s
}

export function CurvedLensCarousel({
  slides,
  label = "SHOWCASE",
  bend = 0.42,
  background = "#0b0c0e",
  ink = "#f4f3ef",
  height = "620px",
  className = "",
  onChange,
}: CurvedLensCarouselProps) {
  const n = slides.length
  const stageRef = React.useRef<HTMLDivElement>(null)
  const canvasRef = React.useRef<HTMLCanvasElement>(null)

  const [active, setActive] = React.useState(0)
  const [noGL, setNoGL] = React.useState(false)
  const [dragging, setDragging] = React.useState(false)

  // Mutable animation state kept outside React renders for 60/120fps WebGL loop.
  const stateRef = React.useRef({
    pos: 0,
    vel: 0,
    target: 0,
    intro: 0,
    isDown: false,
    startX: 0,
    lastX: 0,
    lastTime: 0,
    moved: false,
    width: 1200,
    height: 620,
    activeIndex: 0,
  })

  const onChangeRef = React.useRef(onChange)
  onChangeRef.current = onChange

  const goTo = React.useCallback(
    (nextTarget: number) => {
      if (n <= 0) return
      stateRef.current.target = nextTarget
      const nextIdx = wrap(Math.round(nextTarget), n)
      if (nextIdx !== stateRef.current.activeIndex) {
        stateRef.current.activeIndex = nextIdx
        setActive(nextIdx)
        onChangeRef.current?.(nextIdx)
      }
    },
    [n],
  )

  const stepBy = React.useCallback(
    (delta: number) => {
      goTo(Math.round(stateRef.current.target) + delta)
    },
    [goTo],
  )

  // Reset if slide count shrinks below current active index.
  React.useEffect(() => {
    if (n > 0 && stateRef.current.activeIndex >= n) {
      stateRef.current.activeIndex = 0
      stateRef.current.pos = 0
      stateRef.current.target = 0
      setActive(0)
    }
  }, [n])

  // WebGL render loop + texture management.
  React.useEffect(() => {
    const stage = stageRef.current
    const canvas = canvasRef.current
    if (!stage || !canvas || n === 0) return

    const gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: true,
      powerPreference: "high-performance",
      premultipliedAlpha: true,
    })
    if (!gl) {
      setNoGL(true)
      return
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT)
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG)
    if (!vs || !fs) {
      setNoGL(true)
      return
    }

    const prog = gl.createProgram()
    if (!prog) {
      setNoGL(true)
      return
    }
    gl.attachShader(prog, vs)
    gl.attachShader(prog, fs)
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog)
      gl.deleteShader(vs)
      gl.deleteShader(fs)
      setNoGL(true)
      return
    }

    gl.useProgram(prog)

    // Unit quad (triangle strip)
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)

    const aPos = gl.getAttribLocation(prog, "aPos")
    gl.enableVertexAttribArray(aPos)
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

    const uRes = gl.getUniformLocation(prog, "uRes")
    const uSize = gl.getUniformLocation(prog, "uSize")
    const uX = gl.getUniformLocation(prog, "uX")
    const uBend = gl.getUniformLocation(prog, "uBend")
    const uVel = gl.getUniformLocation(prog, "uVel")
    const uIntro = gl.getUniformLocation(prog, "uIntro")
    const uLift = gl.getUniformLocation(prog, "uLift")
    const uTex = gl.getUniformLocation(prog, "uTex")
    const uAspect = gl.getUniformLocation(prog, "uAspect")
    const uShift = gl.getUniformLocation(prog, "uShift")
    const uReady = gl.getUniformLocation(prog, "uReady")

    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

    // Placeholder 1x1 dark pixel while images load
    const entries: TextureEntry[] = slides.map(() => {
      const tex = gl.createTexture()
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([28, 28, 30, 255]))
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      return { tex, aspect: 0.8, ready: 0 }
    })

    let cancelled = false
    slides.forEach((slide, idx) => {
      const img = new Image()
      if (/^https?:\/\//i.test(slide.image)) {
        img.crossOrigin = "anonymous"
      }
      img.onload = () => {
        if (cancelled) return
        const entry = entries[idx]
        if (!entry || !entry.tex) return
        gl.bindTexture(gl.TEXTURE_2D, entry.tex)
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
        entry.aspect = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 0.8
        entry.ready = 1
      }
      img.src = slide.image
    })

    const updateSize = () => {
      const rect = stage.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = Math.max(1, Math.round(rect.width))
      const h = Math.max(1, Math.round(rect.height))
      stateRef.current.width = w
      stateRef.current.height = h
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      gl.viewport(0, 0, canvas.width, canvas.height)
    }

    updateSize()
    const ro = new ResizeObserver(updateSize)
    ro.observe(stage)

    const onContextLost = (e: Event) => {
      e.preventDefault()
      setNoGL(true)
    }
    canvas.addEventListener("webglcontextlost", onContextLost)

    let rafId = 0
    let prevTime = performance.now()

    const render = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000))
      prevTime = now

      const st = stateRef.current
      st.intro = Math.min(1, st.intro + dt * 2.2)
      const introEase = 1 - Math.pow(1 - st.intro, 3)

      if (!st.isDown) {
        const [nextPos, nextVel] = springStep(st.pos, st.vel, st.target, dt)
        st.pos = nextPos
        st.vel = nextVel
        const nearest = wrap(Math.round(st.pos), n)
        if (nearest !== st.activeIndex && Math.abs(st.target - st.pos) < 0.6) {
          st.activeIndex = nearest
          setActive(nearest)
          onChangeRef.current?.(nearest)
        }
      }

      const [cw, ch] = cardSize(st.width, st.height)
      const gap = Math.max(18, cw * 0.14)
      const stride = cw + gap

      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.useProgram(prog)
      gl.uniform2f(uRes, st.width, st.height)
      gl.uniform2f(uSize, cw, ch)
      gl.uniform1f(uBend, bend)
      gl.uniform1f(uVel, Math.max(-2.5, Math.min(2.5, st.vel * 0.18)))
      gl.uniform1f(uIntro, introEase)
      gl.uniform1i(uTex, 0)

      // Draw outer cards first, centre card last so overlap reads cleanly.
      const order = entries
        .map((_, idx) => ({ idx, off: offsetOf(idx, st.pos, n) }))
        .sort((a, b) => Math.abs(b.off) - Math.abs(a.off))

      for (const { idx, off } of order) {
        if (Math.abs(off) > 3.6) continue
        const entry = entries[idx]
        const xPx = off * stride
        const lift = Math.max(0, 1 - Math.abs(off) * 1.4) * 0.015
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, entry.tex)
        gl.uniform1f(uX, xPx)
        gl.uniform1f(uLift, lift)
        gl.uniform1f(uAspect, entry.aspect)
        gl.uniform1f(uShift, Math.max(-0.08, Math.min(0.08, -off * 0.018)))
        gl.uniform1f(uReady, entry.ready)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      }

      rafId = requestAnimationFrame(render)
    }

    rafId = requestAnimationFrame(render)

    return () => {
      cancelled = true
      cancelAnimationFrame(rafId)
      ro.disconnect()
      canvas.removeEventListener("webglcontextlost", onContextLost)
      entries.forEach((e) => {
        if (e.tex) gl.deleteTexture(e.tex)
      })
      gl.deleteBuffer(buf)
      gl.deleteProgram(prog)
      gl.deleteShader(vs)
      gl.deleteShader(fs)
    }
  }, [slides, n, bend])

  // Pointer drag / flick
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (n <= 1) return
    if ((e.target as HTMLElement).closest("button, a")) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const st = stateRef.current
    st.isDown = true
    st.startX = e.clientX
    st.lastX = e.clientX
    st.lastTime = performance.now()
    st.moved = false
    st.vel = 0
    setDragging(true)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = stateRef.current
    if (!st.isDown) return
    const now = performance.now()
    const dx = e.clientX - st.lastX
    if (Math.abs(e.clientX - st.startX) > 6) st.moved = true
    const [cw] = cardSize(st.width, st.height)
    const stride = cw + Math.max(18, cw * 0.14)
    const deltaSlides = -dx / Math.max(120, stride)
    const dt = Math.max(0.004, (now - st.lastTime) / 1000)
    st.pos += deltaSlides
    st.vel = deltaSlides / dt
    st.lastX = e.clientX
    st.lastTime = now
  }

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = stateRef.current
    if (!st.isDown) return
    st.isDown = false
    setDragging(false)
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    if (!st.moved) {
      // Click left/right of centre card to step
      const rect = e.currentTarget.getBoundingClientRect()
      const relX = e.clientX - rect.left - rect.width / 2
      const [cw] = cardSize(st.width, st.height)
      if (Math.abs(relX) > cw * 0.55) {
        stepBy(relX > 0 ? 1 : -1)
        return
      }
    }
    goTo(restFor(st.pos, st.vel))
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault()
      stepBy(-1)
    } else if (e.key === "ArrowRight") {
      e.preventDefault()
      stepBy(1)
    }
  }

  const current = slides[active]
  const progressPct = n > 0 ? ((active + 1) / n) * 100 : 0

  return (
    <div
      ref={stageRef}
      tabIndex={0}
      role="region"
      aria-roledescription="carousel"
      aria-label={typeof label === "string" ? label : "Curved lens carousel"}
      onKeyDown={handleKeyDown}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      style={{ background, color: ink, height }}
      className={[
        "relative w-full overflow-hidden select-none outline-none",
        dragging ? "cursor-grabbing" : "cursor-grab",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {/* WebGL Curved Lens Canvas */}
      {!noGL ? (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full block"
        />
      ) : (
        /* Graceful fallback when WebGL is unavailable */
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center gap-4 px-6">
          {[-1, 0, 1].map((off) => {
            const idx = wrap(active + off, n)
            const slide = slides[idx]
            if (!slide) return null
            const isCenter = off === 0
            return (
              <div
                key={`${idx}-${off}`}
                className="overflow-hidden rounded-2xl border border-white/10 bg-neutral-900 shadow-2xl transition-all duration-300"
                style={{
                  width: isCenter ? 240 : 190,
                  height: isCenter ? 300 : 250,
                  opacity: isCenter ? 1 : 0.45,
                  transform: `scale(${isCenter ? 1 : 0.92})`,
                }}
              >
                <img
                  src={slide.image}
                  alt={slide.alt || slide.title}
                  className="h-full w-full object-cover"
                />
              </div>
            )
          })}
        </div>
      )}

      {/* Top HUD */}
      <div className="pointer-events-none relative z-10 flex items-center justify-between px-6 pt-6 sm:px-10 sm:pt-8 text-[10px] sm:text-[11px] font-medium uppercase tracking-[0.22em] opacity-70">
        <div>{label}</div>
        <div className="hidden sm:block">DRAG TO WANDER</div>
      </div>

      {/* Bottom HUD */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col gap-5 px-6 pb-6 sm:flex-row sm:items-end sm:justify-between sm:px-10 sm:pb-8 bg-gradient-to-t from-black/75 via-black/30 to-transparent pt-20">
        {/* Slide Metadata */}
        <div className="max-w-md text-left">
          {current?.kicker && (
            <div className="mb-1.5 text-[10px] sm:text-[11px] font-medium uppercase tracking-[0.22em] opacity-65">
              {current.kicker}
            </div>
          )}
          <h3 className="font-serif text-3xl sm:text-5xl font-normal tracking-tight leading-[1.02]">
            {current?.title ?? ""}
          </h3>
          {current?.caption && (
            <p className="mt-2 text-xs sm:text-sm leading-relaxed opacity-70">
              {current.caption}
            </p>
          )}
        </div>

        {/* Counter + Progress + Controls */}
        <div className="pointer-events-auto flex flex-col items-start sm:items-end gap-3">
          <div className="flex items-center gap-3 text-[11px] font-mono tracking-widest opacity-80">
            <span>
              {pad2(active + 1)} <span className="opacity-45">/ {pad2(n)}</span>
            </span>
          </div>
          <div className="h-[2px] w-28 sm:w-32 overflow-hidden rounded-full bg-white/20">
            <div
              className="h-full bg-white transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => stepBy(-1)}
              aria-label="Previous slide"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white backdrop-blur-md transition hover:bg-white/20 active:scale-95"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => stepBy(1)}
              aria-label="Next slide"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white backdrop-blur-md transition hover:bg-white/20 active:scale-95"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default CurvedLensCarousel
