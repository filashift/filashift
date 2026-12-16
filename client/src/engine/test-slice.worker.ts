import manifest from "../../../wasm/orca-slice/manifest.json";
import { resolveTestSlice } from "./test-slice-resolve";
import type { SliceInput, SlicePlate, SliceState } from "../lib/test-slice";

const send = (state:SliceState) => self.postMessage(state);
const url = (f:typeof manifest.presets) => "/engine/" + f.sha256 + "." + f.name.split(".").pop();
async function load(bambu:boolean) {
  const file = (suffix:string) => manifest.files.find(f => f.name.endsWith(suffix))!;
  const wasm = file(".wasm"), data = file(".data");
  const total = wasm.size + data.size + (bambu ? manifest.presets.size : 0);
  let received = 0;
  async function bytes(f:typeof wasm) {
    const res = await fetch(url(f));
    if (!res.ok || !res.body) throw Error("engine");
    const reader = res.body.getReader(), result = new Uint8Array(f.size);
    let offset = 0;
    while (true) {
      const {value, done} = await reader.read();
      if (done) break;
      result.set(value, offset);
      offset += value.length;
      received += value.length;
      send({phase:"loading", percent:Math.floor(100 * received / total)});
    }
    if (offset !== f.size) throw Error("incomplete");
    return result;
  }
  const moduleUrl = url(file(".mjs"));
  const [factory, binary, pack, table] = await Promise.all([
    import(/* @vite-ignore */ moduleUrl), bytes(wasm), bytes(data), bambu ? bytes(manifest.presets) : undefined
  ]);
  const M = await factory.default({wasmBinary:binary, getPreloadedPackage:()=>pack.buffer,
    locateFile:(name:string)=>url(file(name)), print:()=>{}, printErr:()=>{}});
  const version = JSON.parse(M.UTF8ToString(M._fs_version()));
  if (version.version !== manifest.orcaslicer || version.abi !== 1) throw Error("version");
  return {M, library:table ? JSON.parse(new TextDecoder().decode(table)) : {profiles:{},values:[]}};
}

function run(M:any, bytes:Uint8Array) {
  const ptr = M._malloc(bytes.length), out = M._malloc(8);
  if (!ptr || !out) throw new RangeError();
  try {
    M.HEAPU8.set(bytes, ptr);
    if (M._fs_slice_3mf(ptr, bytes.length, 0, out, out + 4)) throw Error("slice");
    const report = M.HEAP32[out >> 2];
    if (!report) throw Error("result");
    try { return JSON.parse(M.UTF8ToString(report)); } finally { M._fs_free(report); }
  } finally { M._free(ptr); M._free(out); }
}

self.onmessage = async ({data:{files,profile}}: MessageEvent<SliceInput>) => {
  try {
    const {M, library} = await load(profile.vendor === "Bambu Lab");
    send({phase:"slicing"});
    const plates:SlicePlate[] = [];
    for (const f of files) {
      const input = new Uint8Array(await f.blob.arrayBuffer());
      const result = run(M, resolveTestSlice(input, profile, library));
      const rows = result.plates?.length ? result.plates : [{plate:1,ok:false,error:result.error}];
      for (const p of rows) {
        if (library.profiles[profile.machine]?.exportId && /machine_start_gcode Parsing error/i.test(p.error || "")) {
          send({phase:"incompatible"}); return;
        }
        plates.push({plate:f.plate ?? p.plate, ok:p.ok, error:p.error,
          time:p.gcode?.time || Math.round(p.time_s || 0) + " s",
          grams:p.gcode?.grams ?? p.grams, layers:p.gcode?.layers ?? p.layers});
      }
    }
    send({phase:"done", plates});
  } catch (e) { send({phase:e instanceof RangeError ? "large" : "failed"}); }
};
