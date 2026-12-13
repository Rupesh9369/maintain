// Speech to text with the Whisper model already on this computer (faster-whisper). Nothing is sent out.
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { AppError, checkOrigin } from "@/lib/auth";
import { fail, sessionUser } from "@/lib/http";

// ffmpeg decodes the audio: faster-whisper's own decoder breaks with some PyAV versions
const SCRIPT = `import sys, subprocess
import numpy as np
from faster_whisper import WhisperModel
m = WhisperModel(sys.argv[2], device="cpu", compute_type="int8", local_files_only=True)
pcm = subprocess.run(["ffmpeg", "-v", "error", "-i", sys.argv[1], "-f", "f32le", "-ac", "1", "-ar", "16000", "-"], capture_output=True, check=True).stdout
segments, _ = m.transcribe(np.frombuffer(pcm, np.float32), vad_filter=True)
print(" ".join(s.text.strip() for s in segments))`;

export async function POST(req: Request) {
  const file = path.join(os.tmpdir(), `pm-voice-${randomBytes(8).toString("hex")}.webm`);
  try {
    checkOrigin(req, "application/octet-stream");
    if (!(await sessionUser())) throw new AppError("Please log in", 401);
    const audio = Buffer.from(await req.arrayBuffer());
    if (!audio.length || audio.length > 25 * 1024 * 1024) throw new AppError("Record between a second and a few minutes");
    writeFileSync(file, audio);
    // ponytail: the model loads on every recording (a few seconds); keep a worker running if that gets slow
    const { stdout } = await promisify(execFile)(process.env.WHISPER_PYTHON || "python", ["-c", SCRIPT, file, process.env.WHISPER_MODEL || "small"],
      { timeout: 180_000, windowsHide: true, env: { ...process.env, PYTHONIOENCODING: "utf-8" } })
      .catch((e) => { console.error(e); throw new AppError("Local Whisper failed. It needs Python with faster-whisper, ffmpeg and a downloaded model."); });
    return Response.json({ text: stdout.trim() });
  } catch (e) {
    return fail(e);
  } finally {
    rmSync(file, { force: true });
  }
}
