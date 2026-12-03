# VELO Language Reference

VELO (`.vl`) is an experimental, statically typed, semicolon-free systems-oriented language with a C++20 compiler, bytecode virtual machine, native C++20 lowering, and a built-in 2D drawing runtime. This reference describes the implementation in this repository; it is not a promise that unimplemented Rust, C++, or general-purpose language features are available.

## 1. A first program

```velo
fn main() {
    let answer = 40 + 2
    println("The answer is", answer)
}
```

Save the source as `main.vl`. VELO statements do not require trailing semicolons. The normal entry point for a command-line program is `fn main()`.

## 2. Types and bindings

The implemented primitive types are:

| Type | Meaning |
| --- | --- |
| `i64` | 64-bit signed integer |
| `f64` | 64-bit floating-point number |
| `bool` | `true` or `false` |
| `str` | String |
| `void` | No return value |

Bindings are immutable by default. Use `let` for a binding that cannot be reassigned and `mut` when reassignment or mutation is required.

```velo
fn main() {
    let title: str = "VELO"
    let initial = 10

    mut score: i64 = initial
    score += 5

    println(title, score)
}
```

The compiler checks supported type and mutability rules and reports source locations and hints for errors. The `mut` marker can also be used on function parameters that are intended to mutate an array or struct value:

```velo
fn add_bonus(mut points: [i64]) {
    push(points, 100)
}
```

This is a deliberately smaller model than Rust's ownership and borrowing system. It does not implement Rust-style lifetimes or a general borrow checker.

## 3. Functions and return values

Functions declare typed parameters and an optional return type.

```velo
fn square(value: i64) -> i64 {
    return value * value
}

fn announce(name: str) {
    println("Hello,", name)
}

fn main() {
    announce("VELO")
    println(square(9))
}
```

Use `return` to return a value from a function. Functions without an explicit value return use the `void` behavior.

## 4. Structs

Structs group named, typed fields. Struct values are created with named field initializers.

```velo
struct Vec2 {
    x: f64,
    y: f64
}

fn length(v: Vec2) -> f64 {
    return sqrt(v.x * v.x + v.y * v.y)
}

fn main() {
    mut position = Vec2 { x: 3.0, y: 4.0 }
    position.x = 6.0
    println("length =", length(position))
}
```

A field update requires a mutable binding when the current type checker treats that value as mutable state.

## 5. Arrays

Arrays support indexing, iteration, and the built-in mutation helpers.

```velo
fn main() {
    mut scores: [i64] = [12, 30, 18]
    push(scores, 25)
    insert(scores, 1, 99)

    sort(scores)
    reverse(scores)

    println("count =", len(scores))
    println("scores =", scores)
    println("contains 99 =", contains(scores, 99))
}
```

Implemented array helpers include:

- `len(array)` — number of elements.
- `push(array, value)`, `pop(array)` — append or remove the final element.
- `insert(array, index, value)`, `remove_at(array, index)` — modify a position.
- `clear(array)` — remove all elements.
- `contains(array, value)` — check for an element.
- `sort(array)`, `reverse(array)` — sort ascending or reverse in place.

Use a mutable binding for operations that change an array.

## 6. Conditions, loops, and matching

VELO supports `if/else`, `while`, range-based `for`, collection `for`, `break`, and `continue`.

```velo
fn main() {
    mut total = 0

    for value in 1..=5 {
        if value == 3 {
            continue
        }
        total += value
    }

    mut remaining = 3
    while remaining > 0 {
        println("remaining:", remaining)
        remaining -= 1
    }

    println("total =", total)
}
```

A range written `start..end` excludes its end; `start..=end` includes it. Collection loops iterate over the values in an array.

`match` supports value patterns, comma-separated alternatives, and an `else` fallback:

```velo
fn classify(code: i64) -> str {
    match code {
        200 => return "ok"
        401, 403 => return "denied"
        404 => return "missing"
        else => return "other"
    }
}
```

## 7. Modules and workspace imports

A workspace can contain multiple `.vl` files. Import a local module using its filename:

```velo
import "math_kit.vl"

fn main() {
    println(manhattan_distance(2, 5, 8, 1))
}
```

The Studio's project bundler validates module filenames and resolves local imports before the compiler runs. This is a local workspace import mechanism, not a package registry or remote dependency manager.

## 8. Built-in tests

Tests are declared in source using a named `test` block and executed with **Run Tests** in the Studio.

```velo
fn add(a: i64, b: i64) -> i64 {
    return a + b
}

test "addition" {
    assert(add(2, 3) == 5, "two plus three should equal five")
    assert_eq(add(10, 5), 15)
}
```

The test runner reports the result, output, timing, and compiler diagnostics. The compiler also provides `assert` and `assert_eq` helpers for assertions.

## 9. Standard built-ins

The current compiler implements the following built-in groups. Signatures are summarized here; the compiler's type checker is the authority for the exact accepted argument types.

| Group | Built-ins | Purpose |
| --- | --- | --- |
| Output and tests | `print`, `println`, `assert`, `assert_eq` | Output values and verify conditions |
| Arrays | `len`, `push`, `pop`, `insert`, `remove_at`, `clear`, `contains`, `sort`, `reverse` | Inspect and mutate arrays |
| Strings | `trim`, `upper`, `lower`, `starts_with`, `ends_with`, `split`, `join`, `replace`, `str_at`, `substr` | Process and inspect strings |
| Conversion | `to_str`, `to_i64`, `to_f64` | Convert supported primitive values |
| Mathematics | `sqrt`, `pow`, `sin`, `cos`, `tan`, `atan2`, `floor`, `ceil`, `round`, `abs`, `min`, `max`, `clamp` | Numeric and trigonometric operations |
| Random numbers | `seed_rand`, `rand_int`, `rand_f64` | Seed and generate pseudo-random values |
| Timing | `clock_ns`, `clock_ms` | Read a monotonic clock |

These are compiler/VM built-ins, not imports from an independently versioned standard-library package.

## 10. Built-in 2D game and drawing API

VELO includes a small 2D canvas runtime. Define any of the following lifecycle functions:

- `fn start()` — optional one-time initialization before the first frame.
- `fn update(key: str)` — update game state for an input tick; the preview forwards key names such as `ArrowUp` and WASD characters.
- `fn draw()` — emit drawing commands for the current frame.

Available drawing helpers:

| Built-in | Purpose |
| --- | --- |
| `canvas_init(width, height)` | Set canvas dimensions |
| `clear_screen(r, g, b)` | Clear the frame to an RGB color |
| `draw_rect(x, y, width, height, r, g, b)` | Draw a filled rectangle |
| `draw_circle(cx, cy, radius, r, g, b)` | Draw a filled circle |
| `draw_line(x1, y1, x2, y2, r, g, b)` | Draw a line |
| `draw_text(text, x, y, size, r, g, b)` | Draw HUD or label text |

The game preview is a 2D drawing surface driven by the VELO VM. It is not a 3D engine or a replacement for a full graphics framework. The repository includes a playable Snake example that uses the lifecycle hooks, keyboard input, arrays, random numbers, and drawing built-ins.

## 11. Compiler pipeline and Studio

The compiler is implemented in `compiler/velo.cpp` as a C++20 program. Its main stages are:

1. **Lexing:** tokenize the source while retaining line and column positions.
2. **Parsing:** build the program representation from declarations and statements.
3. **Type and mutability checking:** validate the type rules implemented by the current compiler.
4. **Bytecode generation:** produce instructions for the VELO virtual machine.
5. **VM execution:** run programs, tests, and the 2D game lifecycle.
6. **Native lowering:** generate readable C++20 from supported VELO programs.
7. **Native build:** use a host C++20 compiler to turn generated C++ into a native executable.

VELO Studio is a React application with a local Express compiler service. Its workspace includes a code editor, autocomplete, sample programs, language guide, compiler-source viewer, and an inspector for diagnostics, tokens, AST symbols, bytecode, generated C++, test output, and timing counters.

The Studio exposes VM execution, native execution, and a comparison mode where the same supported program can be run through both paths. Native builds require a compatible host compiler such as GCC or MinGW; the VM is the portable default.

## 12. Build and run the project

Requirements for local development:

- Node.js 24 or newer and npm.
- A C++20 compiler such as GCC for the compiler executable and native output.
- Android SDK/NDK and Java/Gradle for Android builds.

Web Studio:

```bash
npm install
g++ -O3 -std=c++20 -Wall -Wextra compiler/velo.cpp -o compiler/velo
npm run dev
```

Open `http://localhost:3000`. Useful checks and production build commands:

```bash
npm run lint
npm test
npm run build
npm run build:server
npm start
```

Windows portable desktop development:

```powershell
npm install
g++ -O3 -std=c++20 compiler/velo.cpp -o compiler/velo.exe
npm run desktop:dev
```

The release workflow builds a portable x64 Windows Electron executable and an Android APK. The packaged Windows Studio includes its own compiler executable. The generated standalone programs users export from VELO still need a compatible C++ toolchain on the machine doing that export.

## 13. Android behavior and limitations

The Android application packages the Studio's built web assets locally in an Android WebView and connects JavaScript to the C++ compiler/VM through JNI. The editor, workspace, guide, examples, VM execution, tests, source inspection, and 2D preview are designed to work without a hosted compiler server.

The APK currently includes native libraries for `arm64-v8a` and `x86_64`. It does not bundle a desktop GCC/MinGW toolchain, so standalone Windows/Linux executable generation is not available from the Android app. CI produces a debug-signed APK for sideload testing; Play Store distribution requires a separately managed signing configuration.

## 14. Current scope and known limitations

VELO is experimental. In particular:

- It is not yet a Rust-style ownership/borrowing language.
- Lifetimes, traits, generics, and async/await are not implemented.
- The standard library is a set of built-ins and is not production-complete.
- The game API is a compact 2D drawing/runtime layer, not a 3D engine.
- Generated native programs require a host C++20 toolchain.
- No claim of universal Rust/C++ performance parity is made. Publish and compare repeatable benchmarks before drawing performance conclusions.

For the project overview, build matrix, release workflow, and repository map, see the main [README](../README.md).
