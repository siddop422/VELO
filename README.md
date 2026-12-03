# VELO — Language & Compiler Studio

VELO is an experimental, open-source systems-oriented programming language and integrated development environment. This repository contains its C++20 compiler, bytecode virtual machine, native C++ code generator, React Studio, local compiler service, and platform packaging projects.

**Project goal:** make systems-style programming easier to approach while retaining a path to native C++20 output. Performance claims should be judged using repeatable published benchmarks; this project does not claim Rust or C++ performance parity across workloads.

**Documentation:** [VELO Language Reference](docs/LANGUAGE_REFERENCE.md) — syntax, types, arrays, structs, control flow, built-ins, tests, 2D game API, compiler pipeline, platform behavior, and current limitations.

## Repository layout

- `compiler/velo.cpp` — C++20 lexer, parser, type checker, bytecode compiler, VM, game-loop runtime, and C++ source generator.
- `server/compilerRunner.ts` — compiler process management, VM execution, native C++ builds, test runner, and persistent game sessions.
- `server/projectBundler.ts` — validates workspace module names and resolves local `.vl` imports.
- `src/` — VELO Studio: editor, workspace explorer, autocomplete, examples, language guide, compiler source viewer, and output inspector.
- `server.ts` — Express API used by the browser and Windows desktop package.
- `electron/` — Windows desktop application shell.
- `android/` — Android WebView app and JNI bridge that runs the same C++ compiler/VM on the device.
- `.github/workflows/` — continuous integration and release automation.

The original uploaded ZIP is retained in the repository as an archival snapshot; source files are also checked in individually.

## Implemented language features

- Functions with typed parameters and return values.
- Primitive types: `i64`, `f64`, `bool`, `str`, and `void`.
- Mutable and immutable bindings with `mut` and `let`.
- Arrays, indexing, structs, and mutable array operations.
- `if/else`, `while`, `for`, `break`, and `continue`.
- `match` dispatch with fallback branches.
- Multi-file workspaces and local `import "module.vl"` statements.
- Built-in tests using `test`, `assert`, and `assert_eq`.
- Standard functions for output, string processing, arrays, conversion, maths, random numbers, and monotonic clocks.
- A 2D drawing/game API with `start()`, `update(key)`, and `draw()` lifecycle functions.
- Diagnostic reporting with source positions and hints.

The current type checker enforces the type and mutability rules implemented by the compiler. VELO is not yet a Rust-style ownership/borrow-checking language: lifetimes, traits, generics, async/await, and a production-complete standard library are not implemented.

## Compiler architecture

1. **Lexer** converts source text into tokens and source locations.
2. **Parser** builds the program syntax tree.
3. **Type checker** validates supported types, mutability, function calls, and expressions.
4. **Bytecode compiler** emits compact VM instructions.
5. **VELO VM** executes programs, unit tests, and the 2D game loop.
6. **C++20 code generator** lowers valid VELO programs to readable C++20.
7. **Native build path** uses a host C++ compiler (GCC/MinGW) with optimization flags to create standalone executables.

The Studio can show diagnostics, tokens, AST symbols, bytecode, generated C++20, tests, and compiler timing counters. VM execution is the portable default. Standalone native compilation requires a compatible C++20 host toolchain.

## Quick start — web Studio

Requirements: Node.js 24 or newer, npm, and a C++20 compiler such as GCC.

```bash
npm install
g++ -O3 -std=c++20 -Wall -Wextra compiler/velo.cpp -o compiler/velo
npm run dev
```

Open `http://localhost:3000`.

```bash
npm run lint       # TypeScript check
npm test           # compiler, VM, bundler and editor utility tests
npm run build      # production web assets
npm start          # production Express server
```

For the Studio's native execution and standalone binary export options, `g++` must be available on `PATH`.

## Windows compressed installer

The automated Windows build now produces `VELO-Studio-0.1.1-Windows-x64-Setup.exe`, a maximum-compression, per-user NSIS installer. Install VELO once; subsequent launches run from the installed app folder instead of extracting the entire application again as the previous portable EXE did. The installer creates Start Menu and desktop shortcuts.

The Studio's React/Vite assets are already compiled into `dist/`, and the Express backend is bundled into a single production server file. Build-time packages are not shipped as application runtime dependencies. The bundled Windows C++20 compiler is stripped and statically linked. Native program export still requires a host C++20 toolchain.

Local Windows packaging:

```powershell
npm install
g++ -O2 -s -std=c++20 compiler/velo.cpp -o compiler/velo.exe
npm run build
npm run build:server
npx electron-builder --win nsis --x64
```

## Android APK

The Android Studio app packages the UI assets locally and links the same C++ compiler and VM through JNI. It targets ARM64 Android devices and x86-64 emulators.

The APK supports the offline editor, local workspace, language guide, examples, bytecode VM execution, unit tests, compiler-source inspection, and the 2D game preview. It does not need a hosted compiler server.

Android does not ship a desktop MinGW/GCC toolchain, so exporting and running desktop native executables is not supported in the APK. The automated workflow generates a debug-signed APK for sideload testing. A Play Store distribution should use a separately managed release signing key.

## GitHub Actions and releases

- **VELO CI** runs the TypeScript check, compiler/VM tests, web production build, Windows installer packaging, and Android JNI/APK build on pushes and pull requests.
- Successful CI runs upload the Windows setup EXE and Android APK as downloadable Actions artifacts.
- A successful push to `main` publishes the versioned release `v0.1.1` with the Windows installer and Android APK.
- The separate **Build and publish VELO** workflow can still be run manually for a custom version tag.

The Android artifact is debug-signed for testing/sideloading, not Play Store-signed. See [the language reference](docs/LANGUAGE_REFERENCE.md) for syntax examples, built-ins, and platform limits.

## Example program

```velo
fn fib(n: i64) -> i64 {
    if n <= 1 {
        return n
    }
    return fib(n - 1) + fib(n - 2)
}

fn main() {
    let answer = fib(10)
    println("fib(10) =", answer)
}
```

## License

MIT. See [LICENSE](LICENSE).
