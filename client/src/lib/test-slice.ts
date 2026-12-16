import type { PrinterProfile } from "@/engine/types";

export type SliceInput = { profile: PrinterProfile; files: {blob: Blob; plate?: number}[] };
export type SlicePlate = {plate: number; ok: boolean; time?: string; grams?: number; layers?: number; error?: string};
export type SliceState =
  | {phase:"loading"; percent:number}
  | {phase:"slicing" | "timeout" | "large" | "failed" | "incompatible"}
  | {phase:"done"; plates:SlicePlate[]};

export function testSlice(input: SliceInput, update: (s:SliceState)=>void) {
  if (input.files.some(f => f.blob.size > 64 * 1024 * 1024)) {
    update({phase:"large"});
    return () => {};
  }
  update({phase:"loading", percent:0});
  const worker = new Worker(new URL("../engine/test-slice.worker.ts", import.meta.url), {type:"module"});
  let stopped = false;
  const timer = setTimeout(() => finish({phase:"timeout"}), 120000);
  function stop() {
    stopped = true;
    clearTimeout(timer);
    worker.terminate();
  }
  function finish(state:SliceState) {
    if (stopped) return;
    stop();
    update(state);
  }
  worker.onerror = worker.onmessageerror = () => finish({phase:"failed"});
  worker.onmessage = ({data}: MessageEvent<SliceState>) => {
    if (stopped) return;
    if (data.phase === "loading" || data.phase === "slicing") update(data);
    else finish(data);
  };
  // Structured-cloned immutable blobs let the worker read a single plate at a time.
  try { worker.postMessage(input); } catch { finish({phase:"failed"}); }
  return stop;
}
