// FilaShift test-slice entry point for the OrcaSlicer 2.5.4 libslic3r WebAssembly build.
//
// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Jackson Technology Solutions LLC.
// Built on OrcaSlicer (AGPL-3.0, SoftFever and contributors) and the orcaslicer-wasm
// build by JoshTheDerf (AGPL-3.0); see README.md for the pinned sources.
//
// ABI (all exported with C linkage):
//   const char* fs_version(void)
//   int  fs_slice_3mf(const uint8_t* blob, int blob_len, int plate, char** out_json, int* out_len)
//        plate = 0 slices every plate, n >= 1 slices plate n only. Returns 0 and a JSON report
//        {ok, engine, plates:[{plate, ok, error?, time_s, grams, layers, gcode:{layers,time,grams}, warnings[]}]} in out_json
//        (free with fs_free). A non-zero return means the report itself could not be built.
//   void fs_free(void* p)
//
// The G-code is written to MEMFS only to read its summary lines and is deleted at once; it never
// leaves the engine. Plate handling follows OrcaSlicer's CLI (src/OrcaSlicer.cpp, 2.5.4): each plate's
// instances are printable, everything else is not, the plate's own config is applied over the project
// config, and the plate origin is col * width * 1.2, -row * depth * 1.2 (PartPlateList::compute_origin).

#include <libslic3r/libslic3r.h>
#include <libslic3r/BuildVolume.hpp>
#include <libslic3r/Config.hpp>
#include <libslic3r/CustomGCode.hpp>
#include <libslic3r/GCode/GCodeProcessor.hpp>
#include <libslic3r/Model.hpp>
#include <libslic3r/Format/bbs_3mf.hpp>
#include <libslic3r/Preset.hpp>
#include <libslic3r/Print.hpp>
#include <libslic3r/PrintConfig.hpp>
#include <libslic3r/Utils.hpp>
#include "libslic3r_version.h"

#include <nlohmann/json.hpp>

#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <mutex>
#include <set>
#include <string>
#include <sys/stat.h>
#include <unistd.h>

#include <emscripten/emscripten.h>

using namespace Slic3r;
using json = nlohmann::json;

namespace {

constexpr double PLATE_GAP = 1. / 5.; // LOGICAL_PART_PLATE_GAP

void ensure_runtime_dirs()
{
    static std::once_flag once;
    std::call_once(once, [] {
        ::mkdir("/tmp", 0777);
        ::mkdir("/data", 0777);
        set_resources_dir("/resources"); // resources/info, flush, filament_mixing are preloaded
        set_data_dir("/data");
        set_temporary_dir("/tmp");
        set_logging_level(1);
    });
}

int column_count(int count)
{
    const float v = std::sqrt(float(count));
    const float r = std::round(v);
    return v > r ? int(r) + 1 : int(r);
}

// Summary lines GCodeProcessor writes into the G-code; the gate reads the same lines from native output.
//   "; total layer number: N", "; estimated printing time (normal mode) = 1h 2m 3s", "; total filament used [g] = X"
json gcode_summary(const std::string& path)
{
    std::ifstream in(path);
    std::string line;
    json h = json::object();
    const auto tail = [&](const std::string& key) -> const char* {
        return line.rfind(key, 0) == 0 ? line.c_str() + key.size() : nullptr;
    };
    while (std::getline(in, line)) {
        if (line.empty() || line[0] != ';') continue;
        if (const char* v = tail("; total layer number:")) h["layers"] = std::atoi(v);
        else if (const char* v = tail("; estimated printing time (normal mode) = ")) h["time"] = std::string(v);
        else if (const char* v = tail("; total filament used [g] = ")) h["grams"] = std::atof(v);
        else if (const char* v = tail("; model printing time: ")) {
            const char* label = "; total estimated time: ";
            if (const char* start = std::strstr(v, label))
                h["time"] = std::string(start + std::strlen(label));
        } else if (const char* v = tail("; filament used [g] = ")) {
            double grams = 0.;
            char* end = nullptr;
            do {
                grams += std::strtod(v, &end);
                if (end == v || *end != ',') break;
                v = end + 1;
            } while (*v);
            h["grams"] = grams;
        }
    }
    return h;
}

char* dup_out(const std::string& s, int* len)
{
    char* p = static_cast<char*>(std::malloc(s.size() + 1));
    if (!p) return nullptr;
    std::memcpy(p, s.data(), s.size());
    p[s.size()] = 0;
    if (len) *len = int(s.size());
    return p;
}

bool g_keep_gcode = false;

json slice_plate(const DynamicPrintConfig& project, Model& model, const PlateData* pd, int index, int plate_count)
{
    json r{{"plate", index + 1}, {"ok", false}, {"warnings", json::array()}};

    // Plate membership is positional, as in PartPlateList::reload_all_objects: an instance belongs to the
    // first plate whose build volume (printable_area shifted by the plate origin) its convex-hull box touches.
    BoundingBoxf bed;
    if (const auto* area = project.option<ConfigOptionPoints>("printable_area"))
        for (const Vec2d& p : area->values) bed.merge(p);
    const double w = bed.defined ? bed.size().x() : 0, d = bed.defined ? bed.size().y() : 0;
    const int cols = column_count(plate_count);
    auto plate_origin = [&](int k) { return Vec3d(double(k % cols) * w * (1. + PLATE_GAP), -double(k / cols) * d * (1. + PLATE_GAP), 0.); };
    auto plate_of = [&](const BoundingBoxf3& b) {
        const double eps = BuildVolume::SceneEpsilon;
        for (int k = 0; k < plate_count; ++k) {
            const Vec3d o = plate_origin(k);
            if (b.max.x() >= o.x() + bed.min.x() - eps && b.min.x() <= o.x() + bed.max.x() + eps &&
                b.max.y() >= o.y() + bed.min.y() - eps && b.min.y() <= o.y() + bed.max.y() + eps)
                return k;
        }
        return -1;
    };
    int printable = 0;
    for (size_t o = 0; o < model.objects.size(); ++o)
        for (size_t i = 0; i < model.objects[o]->instances.size(); ++i) {
            ModelInstance* mi = model.objects[o]->instances[i];
            const bool here = !bed.defined || plate_of(model.objects[o]->instance_convex_hull_bounding_box(i)) == index;
            mi->printable = here && mi->printable;
            mi->use_loaded_id_for_label = true;
            if (mi->printable) ++printable;
        }
    if (printable == 0) { r["error"] = "This plate is empty."; return r; }

    DynamicPrintConfig cfg = project;
    if (pd) cfg.apply(pd->config, true);
    const int filament_count = int(cfg.option<ConfigOptionStrings>("filament_colour", true)->values.size());
    {
        auto& maps = cfg.option<ConfigOptionInts>("filament_map", true)->values;
        if (int(maps.size()) < filament_count) maps.resize(filament_count, 1);
        const auto* nd = cfg.option<ConfigOptionFloats>("nozzle_diameter");
        const int extruders = nd ? int(nd->values.size()) : 1;
        if (extruders == 1) for (int& m : maps) m = 1;
        if (!cfg.has("nozzle_volume_type"))
            cfg.option<ConfigOptionEnumsGeneric>("nozzle_volume_type", true)->values.resize(extruders, nvtStandard);
    }

    const Vec3d origin = plate_origin(index);

    // Membership only requires overlap. Like Orca's CLI, also check that
    // printable instances fit the actual plate polygon and print height.
    const auto* area = cfg.option<ConfigOptionPoints>("printable_area");
    if (!area || area->values.size() < 3) { r["error"] = "Missing printable area."; return r; }
    std::vector<Vec2d> shape = area->values;
    for (Vec2d& point : shape) point += Vec2d(origin.x(), origin.y());
    BuildVolume volume(shape, cfg.opt_float("printable_height"), {}, {});
    model.update_print_volume_state(volume);
    for (const ModelObject* object : model.objects)
        for (const ModelInstance* instance : object->instances)
            if (object->printable && instance->printable && instance->print_volume_state == ModelInstancePVS_Partly_Outside) {
                r["error"] = "Some objects are located over the boundary of the heated bed.";
                return r;
            }

    Print print;
    print.set_plate_index(index);
    print.set_plate_origin(origin);
    json& warnings = r["warnings"];
    print.set_status_callback([&warnings](const PrintBase::SlicingStatus& s) {
        if (s.warning_step != -1 && !s.text.empty()) warnings.push_back(s.text);
    });
    print.apply(model, cfg);
    const std::string printer_model = cfg.opt_string("printer_model", true);
    print.is_BBL_printer() = printer_model.rfind("Bambu Lab", 0) == 0;

    std::vector<StringObjectException> vw;
    StringObjectException err = print.validate(&vw);
    if (!err.string.empty()) { r["error"] = err.string; return r; }
    for (const auto& x : vw) if (!x.string.empty()) warnings.push_back(x.string);
    if (print.empty()) { r["error"] = "No object on this plate is fully inside the print volume."; return r; }

    Model::setExtruderParams(cfg, filament_count);
    Model::setPrintSpeedTable(cfg, print.config());
    print.process();

    GCodeProcessorResult result;
    const std::string out = "/tmp/fs_test_slice.gcode";
    ::unlink(out.c_str());
    const std::string written = print.export_gcode(out, &result, nullptr);
    const std::string path = written.empty() ? out : written;
    const json h = gcode_summary(path);
    // Diagnostics only (gate and CI, never the site): keep each plate's G-code in MEMFS for comparison.
    if (g_keep_gcode) ::rename(path.c_str(), ("/tmp/fs_plate_" + std::to_string(index + 1) + ".gcode").c_str());
    else ::unlink(path.c_str());
    r["layers"] = h.value("layers", -1);
    r["gcode"] = h;
    if (result.gcode_check_result.error_code) warnings.push_back("G-code contains moves outside the printable area.");

    const auto& ps = result.print_statistics;
    r["time_s"] = double(ps.modes[static_cast<size_t>(PrintEstimatedStatistics::ETimeMode::Normal)].time);
    r["grams"] = print.print_statistics().total_weight;
    r["ok"] = true;
    return r;
}

} // namespace

extern "C" {

EMSCRIPTEN_KEEPALIVE void fs_keep_gcode(int on) { g_keep_gcode = on != 0; }

EMSCRIPTEN_KEEPALIVE const char* fs_version(void)
{
    static const std::string v = json{{"engine", "orcaslicer"}, {"version", SoftFever_VERSION}, {"abi", 1}}.dump();
    return v.c_str();
}

EMSCRIPTEN_KEEPALIVE int fs_slice_3mf(const uint8_t* blob, int blob_len, int plate, char** out_json, int* out_len)
{
    if (!out_json) return 2;
    *out_json = nullptr;
    json report{{"ok", false}, {"engine", std::string("OrcaSlicer ") + SoftFever_VERSION}, {"plates", json::array()}};
    const std::string in = "/tmp/fs_test_slice.3mf";
    try {
        ensure_runtime_dirs();
        if (!blob || blob_len <= 0) throw std::runtime_error("The file is empty.");
        {
            FILE* f = std::fopen(in.c_str(), "wb");
            if (!f) throw std::runtime_error("Cannot write the temporary file.");
            std::fwrite(blob, 1, size_t(blob_len), f);
            std::fclose(f);
        }
        DynamicPrintConfig config;
        ConfigSubstitutionContext ctxt(ForwardCompatibilitySubstitutionRule::Enable);
        Model model;
        // ~Model would start the backup manager thread (never returns in the single-threaded build).
        struct BackupDirGuard { Model& m; ~BackupDirGuard() { try { m.remove_backup_path_if_exist(); } catch (...) {} } } guard{model};
        PlateDataPtrs plates;
        std::vector<Preset*> presets;
        bool is_bbl = false, is_orca = false;
        Semver version;
        const bool ok = load_bbs_3mf(in.c_str(), &config, &ctxt, &model, &plates, &presets, &is_bbl, &is_orca, &version, nullptr,
                                     LoadStrategy::LoadModel | LoadStrategy::LoadConfig | LoadStrategy::Silence);
        ::unlink(in.c_str());
        if (!ok) throw std::runtime_error("OrcaSlicer could not open this 3MF.");
        if (model.objects.empty()) throw std::runtime_error("The project has no objects.");

        // Start from a full default config so keys a vendor profile omits still have values.
        DynamicPrintConfig full = DynamicPrintConfig::full_print_config();
        full.apply(config, true);

        const int count = std::max(1, int(plates.size()));
        bool all_ok = true;
        for (int i = 0; i < count; ++i) {
            if (plate > 0 && plate != i + 1) continue;
            const PlateData* pd = i < int(plates.size()) ? plates[i] : nullptr;
            // Each plate starts from the loaded printable flags.
            std::vector<bool> saved;
            for (ModelObject* o : model.objects) for (ModelInstance* mi : o->instances) saved.push_back(mi->printable);
            json r;
            try { r = slice_plate(full, model, pd, i, count); }
            catch (const std::exception& e) { r = {{"plate", i + 1}, {"ok", false}, {"error", e.what()}, {"warnings", json::array()}}; }
            size_t k = 0;
            for (ModelObject* o : model.objects) for (ModelInstance* mi : o->instances) mi->printable = saved[k++];
            if (r.value("error", std::string()) == "This plate is empty.") continue;
            all_ok = all_ok && r.value("ok", false);
            report["plates"].push_back(std::move(r));
        }
        release_PlateData_list(plates);
        report["ok"] = all_ok && !report["plates"].empty();
        if (report["plates"].empty()) report["error"] = "No plate has anything to slice.";
    } catch (const std::exception& e) {
        ::unlink(in.c_str());
        report["ok"] = false;
        report["error"] = e.what();
    }
    *out_json = dup_out(report.dump(), out_len);
    return *out_json ? 0 : 1;
}

EMSCRIPTEN_KEEPALIVE void fs_free(void* p) { std::free(p); }

} // extern "C"
