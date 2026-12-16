# FilaShift test-slice engine target, included at the end of orcaslicer-wasm's wasm/CMakeLists.txt.
# Same compile and link model as upstream's `slicer` target (single-threaded, wasm exceptions),
# with FilaShift's 3MF entry point and its own exports. SPDX-License-Identifier: AGPL-3.0-or-later
add_executable(fs_orca_slice ../bridge/fs_slice.cpp ../bridge/common/cs_fast_strtod.cpp)
set_target_properties(fs_orca_slice PROPERTIES OUTPUT_NAME "fs-orca-slice" SUFFIX ".mjs")
target_include_directories(fs_orca_slice PRIVATE
  ${ORCA_SRC_DIR}/src
  ${ORCA_SRC_DIR}/deps_src
  ${CMAKE_BINARY_DIR}/orca-build/src/libslic3r
  ${CMAKE_CURRENT_LIST_DIR}/../bridge/common)
target_include_directories(fs_orca_slice SYSTEM PRIVATE ${WASM_OCCT_HEADERS})
target_link_libraries(fs_orca_slice PRIVATE libslic3r libslic3r_cgal ${Boost_LIBRARIES}
  "${WASM_DEPS_PREFIX}/lib/libmpfr.a" "${WASM_DEPS_PREFIX}/lib/libgmp.a")
set(_fs_link
  -Wl,--wrap=strtod -Wl,--wrap=strtof
  -sALLOW_MEMORY_GROWTH=1
  -sINITIAL_MEMORY=128MB
  -sMAXIMUM_MEMORY=4GB
  -sSTACK_SIZE=64MB
  -sABORTING_MALLOC=0
  -sMALLOC=dlmalloc
  -sMODULARIZE=1
  -sEXPORT_ES6=1
  -sEXPORT_NAME=FsOrcaSlice
  -sENVIRONMENT=web,worker,node
  -sUSE_ZLIB=1 -sUSE_LIBPNG=1 -sUSE_LIBJPEG=1
  -sFILESYSTEM=1
  -sEXIT_RUNTIME=0
  -O3 -sSTACK_OVERFLOW_CHECK=2
  "-sEXPORTED_RUNTIME_METHODS=['HEAPU8','HEAP32','UTF8ToString','FS']"
  "-sINCOMING_MODULE_JS_API=['locateFile','print','printErr','wasmBinary','instantiateWasm','getPreloadedPackage','onAbort']"
  "-sEXPORTED_FUNCTIONS=['_fs_version','_fs_keep_gcode','_fs_slice_3mf','_fs_free','_malloc','_free']"
  "--preload-file=${ORCA_SRC_DIR}/resources/info@/resources/info"
  "--preload-file=${ORCA_SRC_DIR}/resources/flush@/resources/flush"
  "--preload-file=${ORCA_SRC_DIR}/resources/filament_mixing@/resources/filament_mixing"
)
# Orca 2.5.4 resolves EXPAT_LIBRARIES to a bare `expat`; point the linker at the deps prefix
# where preflight-extras installs libexpat.a.
target_link_directories(fs_orca_slice PRIVATE "${WASM_DEPS_PREFIX}/lib")
target_link_options(fs_orca_slice PRIVATE ${_fs_link})
