cmake_minimum_required(VERSION 3.22.1)
project(velo_android LANGUAGES CXX)

get_filename_component(VELO_REPOSITORY_ROOT "\${CMAKE_CURRENT_LIST_DIR}/../../../../.." ABSOLUTE)

add_library(velo SHARED velo_jni.cpp)
target_include_directories(velo PRIVATE "\${VELO_REPOSITORY_ROOT}")
target_compile_features(velo PRIVATE cxx_std_20)
target_compile_options(velo PRIVATE -O3 -DNDEBUG -Wall -Wextra -Wno-unused-parameter)
target_link_libraries(velo PRIVATE log)
