package com.siddop422.velo

import android.content.Context
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject

class VeloBridge(private val context: Context) {
    companion object {
        private const val GAME_SESSION_ID = "android-velo-game"
        init {
            System.loadLibrary("velo")
        }
    }

    private external fun nativeCompile(source: String, mode: String): String
    private external fun nativeGameStart(source: String): String
    private external fun nativeGameTick(key: String): String
    private external fun nativeGameReset(): String
    private external fun nativeGameStop()

    @JavascriptInterface
    fun request(pathValue: String, payloadValue: String): String {
        return try {
            val path = pathValue.substringBefore("?")
            val payload = if (payloadValue.isBlank()) JSONObject() else JSONObject(payloadValue)
            val result = when (path) {
                "/api/health" -> JSONObject()
                    .put("status", "ok")
                    .put("compiler", "velo-cpp20-android")

                "/api/compile" -> compile(payload)
                "/api/test" -> runTests(payload)

                "/api/compiler-source" -> {
                    val source = context.assets.open("compiler/velo.cpp")
                        .bufferedReader(Charsets.UTF_8).use { it.readText() }
                    JSONObject()
                        .put("filename", "compiler/velo.cpp")
                        .put("source", source)
                }

                "/api/build-binary" -> buildBinary(payload)

                "/api/game/start" -> {
                    val frame = JSONObject(nativeGameStart(payload.optString("code")))
                    if (frame.optBoolean("ok")) frame.put("sessionId", GAME_SESSION_ID)
                    frame
                }

                "/api/game/tick" -> {
                    if (payload.optString("sessionId") != GAME_SESSION_ID) {
                        return envelope(404, JSONObject().put("error", "Game session not found"))
                    }
                    val frame = JSONObject(nativeGameTick(payload.optString("key")))
                    frame.put("sessionId", GAME_SESSION_ID)
                    frame
                }

                "/api/game/reset" -> {
                    if (payload.optString("sessionId") != GAME_SESSION_ID) {
                        return envelope(404, JSONObject().put("error", "Game session not found"))
                    }
                    val frame = JSONObject(nativeGameReset())
                    frame.put("sessionId", GAME_SESSION_ID)
                    frame
                }

                "/api/game/stop" -> {
                    nativeGameStop()
                    JSONObject().put("ok", true).put("stopped", true)
                }

                else -> return envelope(404, JSONObject().put("error", "Unknown VELO API endpoint"))
            }
            envelope(200, result)
        } catch (error: Throwable) {
            envelope(500, JSONObject().put(
                "error",
                error.message ?: "The Android VELO compiler bridge failed"
            ))
        }
    }

    private fun compile(payload: JSONObject): JSONObject {
        val mode = payload.optString("mode", "vm")
        val compilerMode = if (mode == "native") "native" else "vm"
        val result = JSONObject(nativeCompile(payload.optString("code"), compilerMode))
        result.put("mode", mode)
        if (mode != "vm") {
            result.put(
                "nativeError",
                "Android executes VELO bytecode in its native C++ VM. Running generated desktop C++ binaries requires a desktop C++ toolchain."
            )
        }
        return result
    }

    private fun runTests(payload: JSONObject): JSONObject {
        val result = JSONObject(nativeCompile(payload.optString("code"), "test"))
        val tests = result.optJSONArray("testResults") ?: JSONArray()
        var passed = 0
        var totalMicros = 0L
        for (index in 0 until tests.length()) {
            val test = tests.optJSONObject(index) ?: continue
            if (test.optBoolean("passed")) passed += 1
            totalMicros += test.optLong("durationUs")
        }
        result.put("passedCount", passed)
        result.put("failedCount", tests.length() - passed)
        result.put("totalUs", totalMicros)
        return result
    }

    private fun buildBinary(payload: JSONObject): JSONObject {
        val compiled = JSONObject(nativeCompile(payload.optString("code"), "native"))
        val fileName = payload.optString("targetName", "velo_app")
            .replace(Regex("[^A-Za-z0-9_-]"), "_")
        val diagnostic = JSONObject()
            .put("severity", "error")
            .put("line", 1)
            .put("column", 1)
            .put(
                "message",
                "The Android Studio app compiles and runs VELO bytecode, but does not bundle a desktop C++ toolchain for standalone executable export."
            )
            .put("hint", "Use VELO Studio on Windows or Linux to export a native binary.")
        return JSONObject()
            .put("ok", false)
            .put("filename", fileName)
            .put("binaryBase64", "")
            .put("binarySizeBytes", 0)
            .put("nativeCompileUs", 0)
            .put("target", "android")
            .put("stripped", false)
            .put("cppCode", compiled.optString("cppCode"))
            .put("diagnostics", JSONArray().put(diagnostic))
    }

    private fun envelope(status: Int, body: JSONObject): String {
        return JSONObject().put("status", status).put("body", body).toString()
    }
}
