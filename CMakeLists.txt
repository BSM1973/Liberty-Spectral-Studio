cmake_minimum_required(VERSION 3.22)
project(LibertySpectralStudio VERSION 0.1.3 LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_POSITION_INDEPENDENT_CODE ON)

option(LIBERTY_CORE_TESTS_ONLY "Build the dependency-free native audio tests only" OFF)
include(CTest)
if(BUILD_TESTING)
    add_executable(liberty_native_audio_tests tests/native_audio_test.cpp)
    target_include_directories(liberty_native_audio_tests PRIVATE Source)
    add_test(NAME native_audio COMMAND liberty_native_audio_tests)
endif()
if(LIBERTY_CORE_TESTS_ONLY)
    return()
endif()

find_package(Python3 REQUIRED COMPONENTS Interpreter)
set(JUCE_SOURCE_DIR "" CACHE PATH "Optional existing JUCE 8.0.6 source checkout")
if(JUCE_SOURCE_DIR)
    add_subdirectory("${JUCE_SOURCE_DIR}" "${CMAKE_BINARY_DIR}/JUCE")
else()
    include(FetchContent)
    # Keep the shallow download small and verify the tag's resolved commit.
    FetchContent_Declare(JUCE
        GIT_REPOSITORY https://github.com/juce-framework/JUCE.git
        GIT_TAG 8.0.6
        GIT_SHALLOW TRUE)
    FetchContent_MakeAvailable(JUCE)
    execute_process(COMMAND git rev-parse HEAD WORKING_DIRECTORY "${juce_SOURCE_DIR}"
        OUTPUT_VARIABLE JUCE_ACTUAL_REV OUTPUT_STRIP_TRAILING_WHITESPACE
        COMMAND_ERROR_IS_FATAL ANY)
    if(NOT JUCE_ACTUAL_REV STREQUAL "51a8a6d7aeae7326956d747737ccf1575e61e209")
        message(FATAL_ERROR "JUCE 8.0.6 resolved to an unexpected commit: ${JUCE_ACTUAL_REV}")
    endif()
endif()

set(LIBERTY_FORMATS VST3 Standalone)
if(APPLE)
    list(APPEND LIBERTY_FORMATS AU)
endif()

# JUCE generates the native .icns/.ico at configure time. Regenerate it when
# either source artwork changes during an incremental local build.
set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS
    "${CMAKE_CURRENT_SOURCE_DIR}/assets/app-icon.png"
    "${CMAKE_CURRENT_SOURCE_DIR}/assets/app-icon-small.png")

juce_add_plugin(LibertySpectralStudio
    COMPANY_NAME "Liberty Music Software"
    BUNDLE_ID "com.libertymusicsoftware.spectralstudio"
    PLUGIN_MANUFACTURER_CODE Lbms
    PLUGIN_CODE Lssp
    PRODUCT_NAME "Liberty Spectral Studio"
    ICON_BIG "${CMAKE_CURRENT_SOURCE_DIR}/assets/app-icon.png"
    ICON_SMALL "${CMAKE_CURRENT_SOURCE_DIR}/assets/app-icon-small.png"
    DESCRIPTION "Spectral audio editing and restoration"
    FORMATS ${LIBERTY_FORMATS}
    IS_SYNTH FALSE
    NEEDS_MIDI_INPUT FALSE
    NEEDS_MIDI_OUTPUT FALSE
    IS_MIDI_EFFECT FALSE
    EDITOR_WANTS_KEYBOARD_FOCUS TRUE
    COPY_PLUGIN_AFTER_BUILD FALSE
    NEEDS_WEBVIEW2 TRUE
    VST3_CATEGORIES Fx Restoration
    AU_MAIN_TYPE kAudioUnitType_Effect
    MICROPHONE_PERMISSION_ENABLED TRUE
    MICROPHONE_PERMISSION_TEXT "Capture input audio for spectral editing and restoration.")

file(GLOB_RECURSE LIBERTY_WEB_ASSETS CONFIGURE_DEPENDS "${CMAKE_CURRENT_SOURCE_DIR}/web/*")
set(LIBERTY_RESOURCE_HEADER "${CMAKE_CURRENT_BINARY_DIR}/generated/WebResources.h")
add_custom_command(OUTPUT "${LIBERTY_RESOURCE_HEADER}"
    COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/scripts/embed_web.py"
        "${CMAKE_CURRENT_SOURCE_DIR}/web" "${LIBERTY_RESOURCE_HEADER}"
    DEPENDS ${LIBERTY_WEB_ASSETS} "${CMAKE_CURRENT_SOURCE_DIR}/scripts/embed_web.py"
    VERBATIM COMMENT "Embedding the spectral editor interface")
target_sources(LibertySpectralStudio PRIVATE
    Source/PluginProcessor.cpp Source/PluginProcessor.h
    Source/PluginEditor.cpp Source/PluginEditor.h Source/AudioCore.h
    Source/StandaloneWindowPresentation.h
    "${LIBERTY_RESOURCE_HEADER}")
target_include_directories(LibertySpectralStudio PRIVATE "${CMAKE_CURRENT_BINARY_DIR}/generated")
juce_generate_juce_header(LibertySpectralStudio)

target_compile_definitions(LibertySpectralStudio PUBLIC
    JUCE_WEB_BROWSER=1
    JUCE_USE_CURL=0
    JUCE_VST3_CAN_REPLACE_VST2=0
    JUCE_DISPLAY_SPLASH_SCREEN=0
    JUCE_REPORT_APP_USAGE=0
    $<$<PLATFORM_ID:Windows>:JUCE_GUI_BASICS_INCLUDE_SCOPED_THREAD_DPI_AWARENESS_SETTER=1>
    $<$<PLATFORM_ID:Windows>:JUCE_USE_WIN_WEBVIEW2_WITH_STATIC_LINKING=1>)
target_link_libraries(LibertySpectralStudio PRIVATE
    juce::juce_audio_utils juce::juce_gui_extra
    PUBLIC juce::juce_recommended_config_flags juce::juce_recommended_warning_flags)

if(MSVC)
    target_compile_options(LibertySpectralStudio PRIVATE /utf-8 /bigobj)
endif()
