// Render-thread cost of a commit: a whole program re-read against a retained
// delta, replaying the commits bench/retained/bench.tsx compiled both ways.
// Every commit is also drawn from both and the pixels compared.
//
//   RetainedBench <fixture.bin>... [--repeat N]
//
// Built with TGFXRN_BASELINE it knows nothing of retained mode and compiles
// against an older engine, to time that engine's whole-program read.
#include <algorithm>
#include <chrono>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <span>
#include <string>
#include <vector>

#include "FontRegistry.hpp"
#include "SceneHash.hpp"
#include "TgfxScene.hpp"
#include "tgfx/core/Canvas.h"
#include "tgfx/core/ImageInfo.h"
#include "tgfx/core/Surface.h"
#include "tgfx/gpu/Context.h"
#include "tgfx/gpu/Device.h"
#include "tgfx/gpu/metal/MetalDevice.h"

namespace {

constexpr int kWidth = 1000;
constexpr int kHeight = 1000;

struct Commit {
  std::vector<double> flat;
  std::vector<std::string> flatStrings;
  /// One number per value slot, as the animation driver would push them.
  std::vector<double> flatValues;
  std::vector<double> delta;
  std::vector<std::string> deltaStrings;
  std::vector<double> deltaValues;
};

struct Reader {
  std::vector<char> bytes;
  size_t at = 0;
  bool ok = true;

  uint32_t u32() {
    uint32_t v = 0;
    if (at + 4 > bytes.size()) {
      ok = false;
      return 0;
    }
    std::memcpy(&v, bytes.data() + at, 4);
    at += 4;
    return v;
  }
  std::vector<double> words() {
    size_t count = u32();
    std::vector<double> out;
    if (!ok || at + count * 8 > bytes.size()) {
      ok = false;
      return out;
    }
    out.resize(count);
    std::memcpy(out.data(), bytes.data() + at, count * 8);
    at += count * 8;
    return out;
  }
  std::vector<std::string> strings() {
    size_t count = u32();
    std::vector<std::string> out;
    for (size_t i = 0; i < count && ok; i++) {
      size_t size = u32();
      if (!ok || at + size > bytes.size()) {
        ok = false;
        break;
      }
      out.emplace_back(bytes.data() + at, size);
      at += size;
    }
    return out;
  }
};

bool load(const std::string& path, std::vector<Commit>& out) {
  std::ifstream file(path, std::ios::binary);
  if (!file) {
    return false;
  }
  Reader reader;
  reader.bytes.assign(std::istreambuf_iterator<char>(file), std::istreambuf_iterator<char>());
  if (reader.u32() != 0x32524754) {
    return false;
  }
  size_t count = reader.u32();
  for (size_t i = 0; i < count && reader.ok; i++) {
    Commit commit;
    commit.flat = reader.words();
    commit.flatStrings = reader.strings();
    commit.flatValues = reader.words();
    commit.delta = reader.words();
    commit.deltaStrings = reader.strings();
    commit.deltaValues = reader.words();
    out.push_back(std::move(commit));
  }
  return reader.ok;
}

double now() {
  using clock = std::chrono::steady_clock;
  return std::chrono::duration<double, std::milli>(clock::now().time_since_epoch()).count();
}

double median(std::vector<double> values) {
  if (values.empty()) {
    return 0;
  }
  std::sort(values.begin(), values.end());
  return values[values.size() / 2];
}

tgfx::Device* device() {
  static auto shared = tgfx::MetalDevice::Make();
  return shared.get();
}

using Pixels = std::vector<uint8_t>;

/// One frame, timed up to the point the commands are handed to the GPU.
double draw(tgfxrn::SceneRenderer& scene, tgfx::Surface* surface, tgfx::Context* context,
            const std::vector<double>& values, Pixels* pixels) {
  double from = now();
  auto* canvas = surface->getCanvas();
  canvas->clear();
  scene.render(canvas, values);
  context->flushAndSubmit(false);
  double took = now() - from;
  if (pixels != nullptr) {
    auto info = tgfx::ImageInfo::Make(kWidth, kHeight, tgfx::ColorType::RGBA_8888);
    pixels->resize(static_cast<size_t>(info.byteSize()));
    surface->readPixels(info, pixels->data());
  }
  return took;
}

struct Totals {
  std::vector<double> flatRead;
  std::vector<double> flatFirstFrame;
  std::vector<double> flatNextFrame;
  std::vector<double> deltaApply;
  std::vector<double> deltaFirstFrame;
  std::vector<double> deltaNextFrame;
  double flatInitial = 0;
  double deltaInitial = 0;
  size_t chunkReads = 0;
  size_t commits = 0;
  size_t chunks = 0;
  size_t mismatches = 0;
};

void run(const std::vector<Commit>& commits, Totals& totals, bool compare) {
  auto* context = device()->lockContext();
  auto surfaceA = tgfx::Surface::Make(context, kWidth, kHeight);
  auto surfaceB = tgfx::Surface::Make(context, kWidth, kHeight);
  tgfxrn::SceneRenderer flat;
  uint64_t flatHash = 0;
#ifndef TGFXRN_BASELINE
  tgfxrn::SceneRenderer retained;
#endif
  Pixels a;
  Pixels b;
  for (size_t i = 0; i < commits.size(); i++) {
    const Commit& commit = commits[i];
    // What TgfxRenderer::setScene does on the way in: hash, skip a repeat, copy.
    double from = now();
    bool flatChanged = false;
    if (!commit.flat.empty()) {
      uint64_t hash = tgfxrn::hashScene(tgfxrn::hashWords(commit.flat),
                                        tgfxrn::hashStrings(commit.flatStrings));
      if (hash != flatHash) {
        flatHash = hash;
        std::vector<double> staged(commit.flat.begin(), commit.flat.end());
        flat.setScene(staged, commit.flatStrings);
        flatChanged = true;
      }
    }
    double flatRead = now() - from;
    double flatFirst =
        draw(flat, surfaceA.get(), context, commit.flatValues, compare ? &a : nullptr);
    double flatNext = draw(flat, surfaceA.get(), context, commit.flatValues, nullptr);
    if (i == 0) {
      totals.flatInitial = flatRead;
    } else {
      totals.flatRead.push_back(flatRead);
      totals.flatFirstFrame.push_back(flatFirst);
      totals.flatNextFrame.push_back(flatNext);
    }
    (void)flatChanged;
#ifndef TGFXRN_BASELINE
    from = now();
    if (!commit.delta.empty()) {
      tgfxrn::RetainedDelta delta;
      if (!delta.merge(commit.delta, commit.deltaStrings, nullptr)) {
        std::fprintf(stderr, "commit %zu: the delta was refused\n", i);
        std::exit(1);
      }
      retained.applyRetained(std::move(delta));
    }
    double apply = now() - from;
    double deltaFirst =
        draw(retained, surfaceB.get(), context, commit.deltaValues, compare ? &b : nullptr);
    double deltaNext = draw(retained, surfaceB.get(), context, commit.deltaValues, nullptr);
    size_t reads = retained.takeRetainedReads();
    if (i == 0) {
      totals.deltaInitial = apply;
    } else {
      totals.deltaApply.push_back(apply);
      totals.deltaFirstFrame.push_back(deltaFirst);
      totals.deltaNextFrame.push_back(deltaNext);
      totals.chunkReads += reads;
      totals.commits++;
    }
    totals.chunks = retained.retainedChunkCount();
    if (compare && a != b) {
      totals.mismatches++;
      size_t differing = 0;
      for (size_t p = 0; p < a.size() && p < b.size(); p += 4) {
        differing += std::memcmp(a.data() + p, b.data() + p, 4) != 0 ? 1 : 0;
      }
      std::fprintf(stderr, "commit %zu: %zu pixels differ between the two paths\n", i,
                   differing);
    }
#endif
  }
  device()->unlock();
}

}  // namespace

int main(int argc, char** argv) {
  int repeat = 15;
  std::vector<std::string> paths;
  for (int i = 1; i < argc; i++) {
    if (std::strcmp(argv[i], "--repeat") == 0 && i + 1 < argc) {
      repeat = std::atoi(argv[++i]);
    } else {
      paths.emplace_back(argv[i]);
    }
  }
  if (paths.empty()) {
    std::fprintf(stderr, "usage: RetainedBench <fixture.bin>... [--repeat N]\n");
    return 2;
  }
  // A warm font cache either way; the first text shaped pays for loading the face.
  tgfxrn::FontRegistry::instance().match("Helvetica", 400, false);
  size_t failures = 0;
  std::printf("scenario,nodes_or_chunks,flat_initial_ms,flat_read_ms,flat_first_frame_ms,"
              "flat_next_frame_ms,delta_initial_ms,delta_apply_ms,delta_first_frame_ms,"
              "delta_next_frame_ms,chunks_read_per_commit,pixel_mismatches\n");
  for (const auto& path : paths) {
    std::vector<Commit> commits;
    if (!load(path, commits) || commits.empty()) {
      std::fprintf(stderr, "could not read %s\n", path.c_str());
      return 2;
    }
    Totals totals;
    // Once comparing pixels, untimed, then the timed passes without the readbacks.
    Totals check;
    run(commits, check, true);
    for (int r = 0; r < repeat; r++) {
      run(commits, totals, false);
    }
    failures += check.mismatches;
    if (repeat == 0) {
      // A check-only run: report what the compared pass saw.
      totals.chunks = check.chunks;
      totals.chunkReads = check.chunkReads;
      totals.commits = check.commits;
    }
    auto name = path.substr(path.find_last_of('/') + 1);
    name = name.substr(0, name.find_last_of('.'));
    std::printf("%s,%zu,%.3f,%.4f,%.4f,%.4f,%.3f,%.4f,%.4f,%.4f,%.1f,%zu\n", name.c_str(),
                totals.chunks, totals.flatInitial, median(totals.flatRead),
                median(totals.flatFirstFrame), median(totals.flatNextFrame), totals.deltaInitial,
                median(totals.deltaApply), median(totals.deltaFirstFrame),
                median(totals.deltaNextFrame),
                totals.commits == 0
                    ? 0.0
                    : static_cast<double>(totals.chunkReads) / static_cast<double>(totals.commits),
                check.mismatches);
  }
  std::fflush(stdout);
  // Skips static destructors, which abort in this harness on macOS for reasons that predate it.
  std::_Exit(failures == 0 ? 0 : 1);
}
