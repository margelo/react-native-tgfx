#include <jni.h>
#include <fbjni/fbjni.h>
#include <tgfx/platform/android/JNIEnvironment.h>

#include <mutex>

#include "PlatformAsset.hpp"

namespace tgfxrn {
void setPlatformAssetVm(JavaVM* vm);
}

void tgfxrn::attachPlatform() {
  static std::once_flag once;
  std::call_once(once, [] {
    JavaVM* vm = nullptr;
    facebook::jni::Environment::current()->GetJavaVM(&vm);
    tgfx::JNIEnvironment::SetJavaVM(vm);
    tgfxrn::setPlatformAssetVm(vm);
  });
}
