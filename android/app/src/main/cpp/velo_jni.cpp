#include <jni.h>
#include <chrono>
#include <memory>
#include <mutex>
#include <sstream>
#include <string>
#include <vector>

#define main velo_cli_main
#include "compiler/velo.cpp"
#undef main

namespace {
std::mutex engineMutex;
std::unique_ptr<velo::VeloVM> gameVm;
std::unique_ptr<velo::BytecodeModule> gameModule;

std::string fromJava(JNIEnv* env, jstring value) {
    if (!value) return {};
    const char* chars = env->GetStringUTFChars(value, nullptr);
    if (!chars) return {};
    std::string result(chars);
    env->ReleaseStringUTFChars(value, chars);
    return result;
}

jstring toJava(JNIEnv* env, const std::string& value) {
    return env->NewStringUTF(value.c_str());
}

std::string runCli(const std::string& source, const std::string& mode) {
    std::lock_guard<std::mutex> guard(engineMutex);
    std::istringstream input(source);
    std::ostringstream output;
    std::ostringstream errors;

    auto* oldIn = std::cin.rdbuf(input.rdbuf());
    auto* oldOut = std::cout.rdbuf(output.rdbuf());
    auto* oldErr = std::cerr.rdbuf(errors.rdbuf());
    std::cin.clear();
    std::cout.clear();
    std::cerr.clear();

    std::vector<std::string> storage{"velo"};
    if (mode == "test") storage.emplace_back("--test");
    else if (mode == "native") storage.emplace_back("--no-run");

    std::vector<char*> argv;
    argv.reserve(storage.size());
    for (auto& item : storage) argv.push_back(const_cast<char*>(item.c_str()));

    int exitCode = 0;
    try {
        exitCode = velo_cli_main(static_cast<int>(argv.size()), argv.data());
        std::cout.flush();
        std::cerr.flush();
    } catch (const std::exception& error) {
        errors << error.what();
        exitCode = 1;
    } catch (...) {
        errors << "Unknown exception inside VELO compiler";
        exitCode = 1;
    }

    std::cin.rdbuf(oldIn);
    std::cout.rdbuf(oldOut);
    std::cerr.rdbuf(oldErr);
    std::cin.clear();
    std::cout.clear();
    std::cerr.clear();

    const std::string result = output.str();
    if (!result.empty()) return result;

    std::ostringstream fallback;
    fallback << "{\"ok\":false,\"diagnostics\":[{\"severity\":\"error\",\"line\":1,\"column\":1,\"message\":\""
             << velo::jsonEscape(errors.str().empty() ? "VELO compiler exited without output" : errors.str())
             << "\",\"hint\":\"Check the VELO source and try again.\"}],\"exitCode\":" << exitCode << "}";
    return fallback.str();
}

std::string diagnosticsJson(const std::vector<velo::Diagnostic>& diagnostics) {
    std::ostringstream out;
    out << "[";
    for (size_t i = 0; i < diagnostics.size(); ++i) {
        if (i) out << ",";
        const auto& d = diagnostics[i];
        out << "{\"severity\":\"" << velo::jsonEscape(d.severity)
            << "\",\"line\":" << d.line
            << ",\"column\":" << d.column
            << ",\"message\":\"" << velo::jsonEscape(d.message)
            << "\",\"hint\":\"" << velo::jsonEscape(d.hint) << "\"}";
    }
    out << "]";
    return out.str();
}

std::string gameFrameJson(const std::string& output,
                          const std::vector<velo::Diagnostic>& diagnostics,
                          int64_t elapsedUs) {
    if (!gameVm) {
        return "{\"ok\":false,\"width\":400,\"height\":400,\"commands\":[],\"stdout\":\"\",\"execUs\":0,\"vmSteps\":0,\"error\":\"Game VM is not initialized\"}";
    }
    std::ostringstream out;
    out << "{\"ok\":" << (diagnostics.empty() ? "true" : "false")
        << ",\"width\":" << gameVm->canvasW
        << ",\"height\":" << gameVm->canvasH
        << ",\"commands\":";
    velo::printDrawCmdsJson(out, gameVm->drawCmds);
    out << ",\"stdout\":\"" << velo::jsonEscape(output)
        << "\",\"execUs\":" << elapsedUs
        << ",\"vmSteps\":" << gameVm->stepsExecuted;
    if (!diagnostics.empty()) {
        out << ",\"error\":\"" << velo::jsonEscape(diagnostics.front().message)
            << "\",\"diagnostics\":" << diagnosticsJson(diagnostics);
    }
    out << "}";
    return out.str();
}
} // namespace

extern "C" JNIEXPORT jstring JNICALL
Java_com_siddop422_velo_VeloBridge_nativeCompile(JNIEnv* env, jobject,
                                                  jstring sourceValue, jstring modeValue) {
    return toJava(env, runCli(fromJava(env, sourceValue), fromJava(env, modeValue)));
}

extern "C" JNIEXPORT jstring JNICALL
Java_com_siddop422_velo_VeloBridge_nativeGameStart(JNIEnv* env, jobject,
                                                    jstring sourceValue) {
    std::lock_guard<std::mutex> guard(engineMutex);
    const std::string source = fromJava(env, sourceValue);
    std::vector<velo::Diagnostic> diagnostics;
    try {
        velo::Lexer lexer(source);
        auto tokens = lexer.tokenize(diagnostics);
        velo::Parser parser(tokens);
        velo::Program program = parser.parse(diagnostics);
        velo::TypeChecker checker;
        if (diagnostics.empty()) checker.check(program, diagnostics);
        if (!diagnostics.empty()) {
            return toJava(env, "{\"ok\":false,\"width\":400,\"height\":400,\"commands\":[],\"stdout\":\"\",\"execUs\":0,\"vmSteps\":0,\"diagnostics\":" + diagnosticsJson(diagnostics) + "}");
        }

        velo::BytecodeCompiler compiler;
        gameModule = std::make_unique<velo::BytecodeModule>(compiler.compile(program));
        gameVm = std::make_unique<velo::VeloVM>();
        const auto start = std::chrono::steady_clock::now();
        const std::string output = gameVm->initGame(*gameModule, diagnostics);
        const auto end = std::chrono::steady_clock::now();
        const auto elapsed = std::chrono::duration_cast<std::chrono::microseconds>(end - start).count();
        return toJava(env, gameFrameJson(output, diagnostics, elapsed));
    } catch (const std::exception& error) {
        gameVm.reset();
        gameModule.reset();
        return toJava(env, "{\"ok\":false,\"width\":400,\"height\":400,\"commands\":[],\"stdout\":\"\",\"execUs\":0,\"vmSteps\":0,\"error\":\"" + velo::jsonEscape(error.what()) + "\"}");
    }
}

extern "C" JNIEXPORT jstring JNICALL
Java_com_siddop422_velo_VeloBridge_nativeGameTick(JNIEnv* env, jobject, jstring keyValue) {
    std::lock_guard<std::mutex> guard(engineMutex);
    if (!gameVm || !gameModule) {
        return toJava(env, "{\"ok\":false,\"error\":\"Game session not found\"}");
    }
    std::vector<velo::Diagnostic> diagnostics;
    const std::string key = fromJava(env, keyValue);
    const auto start = std::chrono::steady_clock::now();
    const std::string output = gameVm->tickGame(*gameModule, key, diagnostics);
    const auto end = std::chrono::steady_clock::now();
    const auto elapsed = std::chrono::duration_cast<std::chrono::microseconds>(end - start).count();
    return toJava(env, gameFrameJson(output, diagnostics, elapsed));
}

extern "C" JNIEXPORT jstring JNICALL
Java_com_siddop422_velo_VeloBridge_nativeGameReset(JNIEnv* env, jobject) {
    std::lock_guard<std::mutex> guard(engineMutex);
    if (!gameVm || !gameModule) {
        return toJava(env, "{\"ok\":false,\"error\":\"Game session not found\"}");
    }
    std::vector<velo::Diagnostic> diagnostics;
    const auto start = std::chrono::steady_clock::now();
    const std::string output = gameVm->initGame(*gameModule, diagnostics);
    const auto end = std::chrono::steady_clock::now();
    const auto elapsed = std::chrono::duration_cast<std::chrono::microseconds>(end - start).count();
    return toJava(env, gameFrameJson(output, diagnostics, elapsed));
}

extern "C" JNIEXPORT void JNICALL
Java_com_siddop422_velo_VeloBridge_nativeGameStop(JNIEnv*, jobject) {
    std::lock_guard<std::mutex> guard(engineMutex);
    gameVm.reset();
    gameModule.reset();
}
