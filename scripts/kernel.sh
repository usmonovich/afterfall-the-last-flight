#!/bin/sh
# Optional. Rebuild the checked-in software rendering kernel with Zig 0.14.1.
set -eu
f=$(mktemp)
trap 'rm -f "$f"' EXIT
"${ZIG:-zig}" cc -target wasm32-freestanding -O3 -ffast-math -nostdlib \
 -Wl,--no-entry -Wl,--export=__heap_base -Wl,--export-memory -Wl,--strip-all \
 -o "$f" native/raster.c
node --input-type=module - "$f" <<'JS'
import {readFileSync,writeFileSync} from 'node:fs'
const bytes=readFileSync(process.argv[2])
const instance=new WebAssembly.Instance(new WebAssembly.Module(bytes))
if (!instance.exports.batch || !instance.exports.begin) throw Error('Missing kernel exports')
writeFileSync('dist/kernel.js',"// Generated from native/raster.c with scripts/kernel.sh\nexport const binary='"+bytes.toString('base64')+"'\n")
JS
