#pragma once

#include <memory>
#include <string>
#include <vector>

#include <NitroTgfx/HybridTgfxImageFactorySpec.hpp>
#include "PlatformAsset.hpp"

namespace margelo::nitro::tgfx {

class HybridTgfxImageFactory : public HybridTgfxImageFactorySpec {
 public:
  HybridTgfxImageFactory() {
    tgfxrn::attachPlatform();
  }

  Promise<std::shared_ptr<HybridTgfxImageSpec>> fromFile(const std::string& path) override;
  Promise<std::shared_ptr<HybridTgfxImageSpec>> fromBytes(const ArrayBuffer& bytes) override;
  Promise<std::shared_ptr<HybridTgfxImageSpec>> fromBase64(const std::string& data) override;
  Promise<std::shared_ptr<HybridTgfxImageSpec>> fromSvg(const std::string& markup) override;
  std::shared_ptr<HybridTgfxImageSpec> fromPixels(const ArrayBuffer& pixels, double width,
                                                  double height,
                                                  const std::optional<double>& rowBytes) override;
  std::shared_ptr<HybridTgfxImageSpec> fromNativeBuffer(uint64_t buffer,
                                                        PixelFormat format) override;
  Promise<std::string> toSvg(const ArrayBuffer& words, const std::vector<std::string>& strings,
                             double width, double height, bool textAsPaths) override;
  Promise<void> savePdf(const std::string& path, const std::vector<ArrayBuffer>& pages,
                        const std::vector<std::string>& strings,
                        const std::vector<double>& stringCounts,
                        const std::vector<double>& sizes,
                        const std::vector<std::string>& metadata) override;
  Promise<std::shared_ptr<HybridTgfxImageSpec>> fromScene(
      const ArrayBuffer& words, const std::vector<std::string>& strings,
      double width, double height, double pixelRatio, bool opaque,
      const std::string& colorSpace) override;

  void setCacheLimit(double bytes) override;
  double getCachedBytes() override;
  CacheInfo getCacheInfo() override;
  void purgeCaches() override;
};

}  // namespace margelo::nitro::tgfx
