#include <jni.h>
#include <fbjni/fbjni.h>
#include <tgfx/platform/android/JNIEnvironment.h>
#include <NitroTgfx/private/NitroTgfxOnLoad.hpp>

#include "PlatformAsset.hpp"

namespace tgfxrn {
void setPlatformAssetVm(JavaVM* vm);
}

void tgfxrn::attachPlatform() {}

JNIEXPORT jint JNICALL JNI_OnLoad(JavaVM* vm, void*) {
  return facebook::jni::initialize(vm, [vm]() {
    tgfx::JNIEnvironment::SetJavaVM(vm);
    tgfxrn::setPlatformAssetVm(vm);
    margelo::nitro::tgfx::registerAllNatives();
  });
}
