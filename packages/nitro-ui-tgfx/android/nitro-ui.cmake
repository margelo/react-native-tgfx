set(TGFX_CORE "${CMAKE_CURRENT_LIST_DIR}/../core")

option(TGFX_RN_VULKAN "Use the Vulkan backend instead of OpenGL ES" ON)
if(TGFX_RN_VULKAN)
  set(TGFX_LIB "${TGFX_CORE}/android/libs-vulkan/${ANDROID_ABI}/libtgfx.a")
else()
  set(TGFX_LIB "${TGFX_CORE}/android/libs/${ANDROID_ABI}/libtgfx.a")
endif()
if(NOT EXISTS "${TGFX_LIB}")
  message(FATAL_ERROR "${TGFX_LIB} is missing. Run `bun run bootstrap` from the repository root.")
endif()
add_library(tgfx STATIC IMPORTED)
set_target_properties(tgfx PROPERTIES IMPORTED_LOCATION "${TGFX_LIB}")

set(TGFX_ENGINE_AREAS Buffers Core Export Image Offscreen Path Render Scene TextLayout)
set(TGFX_ENGINE_SOURCES)
foreach(area ${TGFX_ENGINE_AREAS})
  file(GLOB area_sources CONFIGURE_DEPENDS "${TGFX_CORE}/cpp/${area}/*.cpp")
  list(APPEND TGFX_ENGINE_SOURCES ${area_sources})
  target_include_directories(NitroTgfx PRIVATE "${TGFX_CORE}/cpp/${area}")
endforeach()
file(GLOB TGFX_PLATFORM_SOURCES CONFIGURE_DEPENDS "${TGFX_CORE}/android/src/main/cpp/*.cpp")
target_sources(NitroTgfx PRIVATE ${TGFX_ENGINE_SOURCES} ${TGFX_PLATFORM_SOURCES})

target_include_directories(NitroTgfx PRIVATE
  "${TGFX_CORE}/cpp"
  "${TGFX_CORE}/android/src/main/cpp"
  "${TGFX_CORE}/cpp/third_party/harfbuzz"
  "${TGFX_CORE}/cpp/third_party/tgfx/include"
)

if(TGFX_RN_VULKAN)
  target_compile_definitions(NitroTgfx PRIVATE TGFX_RN_VULKAN)
  target_link_libraries(NitroTgfx mediandk)
endif()

target_link_libraries(NitroTgfx log android EGL GLESv2 GLESv3 jnigraphics tgfx)

target_link_options(NitroTgfx INTERFACE "LINKER:--undefined-glob=Java_com_margelo_nitro_tgfx_*")
