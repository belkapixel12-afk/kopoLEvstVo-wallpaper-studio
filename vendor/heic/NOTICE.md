# HEIC encoder notices and source

The separately loaded, replaceable Emscripten module `heic-encoder.mjs` and
`heic-encoder.wasm` are distributed by https://convertheic.org/software-notices.txt
and are unmodified. They contain libheif 1.23.7 (LGPL-3.0, see
LIBHEIF-LGPL-3.0.txt) and Kvazaar 2.3.2 (BSD-3-Clause, see
KVAZAAR-BSD-3-Clause.txt). The wrapper's complete source, the libraries'
corresponding sources including modifications and build recipe are provided in
`corresponding-source.tar.gz`; see its `encoder.cpp` and `build.sh`. Upstream
identifies emscripten/emsdk:4.0.19 and CMake 3.31.6. Rebuild and replace the
separate JS/WASM module to use modified library versions. Reverse engineering
for debugging modifications to LGPL-covered portions is permitted. Provided
without warranty; see the license texts. HEVC may be subject to separate
patent licensing; these open-source licenses do not grant patent clearance.

Upstream commits: libheif `12a259a5882dd99d45ec5fc77e296a3b620d1e2e`,
Kvazaar `6040962bed5cc68c5ad01234c38c08b8b2822068`.
SHA-256: mjs `3d1de236b7bff58f8a6bc7bd0c1022d341e1200e5503884e523377fd17e583ad`,
wasm `3aea7028380f29ca7ac27bbf45385ce137b88799d583d1beda85365158930563`,
source `3da218116253f1513d856b786f4d3312ef70970067f630db802bad6bf4fa4e3d`.
