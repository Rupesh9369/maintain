"use client";
// The composer's extras: the thinking-effort slider and voice typing.
import { useEffect, useId, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";

const LEVELS = ["low", "medium", "high", "xhigh", "max"];
/** "Haiku · high" and "Gemini (High)" are one model with an effort level. */
export function splitModel(name: string) {
  const m = /^(.*?)\s*(?:·\s*(\w+)|\((low|medium|high|xhigh|max)\))$/i.exec(name);
  const level = (m?.[2] ?? m?.[3] ?? "").toLowerCase();
  return m && LEVELS.includes(level) ? { base: m[1], level } : { base: name, level: "" };
}
export const byLevel = (a: { level: string }, b: { level: string }) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level);

export function Effort({ options, value, onPick }: { options: { id: string; level: string }[]; value: string; onPick: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  const at = Math.max(0, options.findIndex((o) => o.id === value));
  const top = at === options.length - 1;
  const label = (l: string) => l[0].toUpperCase() + l.slice(1);
  return (
    <>
      <button type="button" className={`chipbtn ${top ? "!text-violet" : ""}`} aria-label="Thinking effort" title="Thinking effort" onClick={(e) => {
        const el = box.current!;
        const r = e.currentTarget.getBoundingClientRect();
        el.togglePopover();
        el.style.left = `${Math.max(8, Math.min(r.left, innerWidth - el.offsetWidth - 8))}px`;
        el.style.top = `${Math.max(8, r.top - el.offsetHeight - 6)}px`;
      }}>{label(options[at].level)}</button>
      <div ref={box} id={id} popover="auto" className={`menu w-60 p-3 ${top ? "effort-top" : ""}`}>
        <p className="text-mut">Effort <b className={top ? "text-violet" : "text-fg"}>{label(options[at].level)}</b></p>
        <p className="mt-2 mb-1 flex justify-between text-xs text-mut"><span>Faster</span><span>Smarter</span></p>
        <div className="effort" style={{ ["--fill" as string]: `${(at / (options.length - 1)) * 100}%` }}>
          <input type="range" min={0} max={options.length - 1} step={1} value={at} aria-label="Effort" aria-valuetext={options[at].level}
            onChange={(e) => onPick(options[Number(e.target.value)].id)} />
          <span aria-hidden className="effort-ticks">{options.map((o) => <i key={o.id} />)}</span>
        </div>
      </div>
    </>
  );
}

const GLYPHS = "01<>/*+=#@$%&{}[]xzvnuaoe";

/** Mic button; while recording, a hill of characters that rises with your voice covers the box. */
export function Voice({ onText, onError }: { onText: (t: string) => void; onError: (m: string) => void }) {
  const [state, setState] = useState<"idle" | "listening" | "thinking">("idle");
  const [seconds, setSeconds] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef<{ recorder: MediaRecorder; stream: MediaStream; audio: AudioContext; drop: boolean } | null>(null);
  const release = () => { live.current?.stream.getTracks().forEach((t) => t.stop()); live.current?.audio.close().catch(() => {}); live.current = null; };
  useEffect(() => () => { if (live.current) live.current.drop = true; release(); }, []);

  async function start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const audio = new AudioContext();
      const session = { recorder, stream, audio, drop: false };
      live.current = session;
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = async () => {
        release();
        if (session.drop) return setState("idle");
        setState("thinking");
        try {
          const r = await fetch("/api/transcribe", { method: "POST", headers: { "content-type": "application/octet-stream" }, body: new Blob(chunks) });
          const data = await r.json();
          if (!r.ok) throw new Error(data.error);
          if (data.text) onText(data.text);
          else onError("I did not hear any words.");
        } catch (e) {
          onError((e as Error).message);
        }
        setState("idle");
      };
      recorder.start();
      setSeconds(0);
      setState("listening");
    } catch {
      release();
      onError("The microphone is not available. Allow it in the browser and try again.");
    }
  }

  useEffect(() => {
    if (state !== "listening") return;
    const started = Date.now();
    const clock = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 500);
    const { stream, audio } = live.current!;
    const analyser = audio.createAnalyser();
    analyser.fftSize = 256;
    audio.createMediaStreamSource(stream).connect(analyser);
    const data = new Uint8Array(analyser.fftSize);
    const el = canvas.current!, ctx = el.getContext("2d")!;
    const w = (el.width = el.clientWidth), h = (el.height = el.clientHeight);
    let level = 0, frame = 0;
    const sparks: { x: number; y: number; life: number }[] = [];
    const draw = () => {
      analyser.getByteTimeDomainData(data);
      const rms = Math.sqrt(data.reduce((sum, v) => sum + (v - 128) ** 2, 0) / data.length) / 40;
      level += (Math.min(1, rms) - level) * 0.25;
      ctx.clearRect(0, 0, w, h);
      ctx.font = "8px monospace";
      for (let x = 0; x < w; x += 5) {
        const hill = Math.exp(-(((x - w / 2) / (w / 6)) ** 2));
        const height = 6 + hill * (10 + level * h * 0.6);
        for (let y = 0; y < height; y += 6) {
          ctx.fillStyle = `rgba(255,255,255,${0.75 - (y / height) * 0.55})`;
          ctx.fillText(GLYPHS[(Math.random() * GLYPHS.length) | 0], x, h - 2 - y);
        }
      }
      // sparks fly from the peak up towards where the words will land
      if (level > 0.12) sparks.push({ x: w / 2 + (Math.random() - 0.5) * 40, y: h - 12 - level * h * 0.5, life: 1 });
      for (const s of sparks) {
        s.x += (24 - s.x) * 0.025;
        s.y += (14 - s.y) * 0.04;
        s.life -= 0.016;
        ctx.fillStyle = `rgba(255,255,255,${Math.max(0, s.life)})`;
        ctx.fillRect(s.x, s.y, 2, 2);
      }
      while (sparks[0]?.life <= 0) sparks.shift();
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => { clearInterval(clock); cancelAnimationFrame(frame); };
  }, [state]);

  const stop = (drop = false) => { if (live.current) { live.current.drop = drop; live.current.recorder.stop(); } };

  return (
    <>
      <button type="button" className="iconbtn size-8 rounded-full" aria-label="Speak" title="Speak (local Whisper)" disabled={state !== "idle"} onClick={(e) => { e.stopPropagation(); start(); }}><Mic size={15} /></button>
      {state !== "idle" && (
        <div className="absolute inset-0 z-10 overflow-hidden rounded-2xl bg-raised" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === "Escape") stop(true); }}>
          <canvas ref={canvas} aria-hidden className="absolute inset-0 h-full w-full" />
          <p role="status" className="absolute top-3 left-4 text-mut">{state === "listening" ? "Listening..." : "Turning speech into text..."}</p>
          <p className="absolute top-3 right-4 text-xs text-mut">● {state === "listening" ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : "thinking"}</p>
          {state === "listening" && (
            <div className="absolute right-3 bottom-3 flex items-center gap-2">
              <button type="button" className="chipbtn" onClick={() => stop(true)}>Cancel</button>
              <button type="button" autoFocus className="grid size-8 cursor-pointer place-items-center rounded-full bg-hover text-fg" aria-label="Stop recording" onClick={() => stop()}><Square size={12} fill="currentColor" /></button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
