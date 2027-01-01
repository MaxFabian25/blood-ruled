# blood-ruled

The [README](README.md) says what the package gives and where it stops. Blood is younger than any model's training data, so read `share/skill/SKILL.md` in the folder of the pinned compiler under `~/.cache/blood-toolchain` before you change a `.blood` file. Before you write TypeScript, read `node_modules/effect/AGENTS.md`.

Verify changes with `bun run verify`. The first run downloads the pinned compiler and Zig, 190 MB.

## Boundaries

| Place                                                                           | What belongs there                                                                                                                                                          |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ruled/ruled.blood`                                                             | Everything that a user calls or matches on, and the trait with its derive                                                                                                   |
| `ruled/derive.blood`                                                            | The code that runs while compiling and reads the rules. It refuses those that make no sense                                                                                 |
| `ruled/build.blood`                                                             | The code that runs while compiling and writes the impls. Structs and variants share one path                                                                                |
| `ruled/types.blood`                                                             | The impls for numbers, texts, lists, maps and the other built-in types                                                                                                      |
| `ruled/pattern.blood`                                                           | The translation of a pattern from JSON Schema's regular expressions to Blood's                                                                                              |
| `ruled/format.blood`                                                            | Each format: its whole grammar, texts that have it and texts that nearly do                                                                                                 |
| `ruled/spoil.blood`                                                             | Test data that breaks one rule                                                                                                                                              |
| `ruled/settled.blood`                                                           | What the constant of each type proves while compiling: that its defaults and examples keep the rules                                                                        |
| `ruled/convert.blood`                                                           | The way between a type with a rule and its plain type                                                                                                                       |
| `ruled/read.blood`, `write.blood`, `schema.blood`, `draw.blood`, `limits.blood` | What the generated code calls. It is public only because generated code stands in the user's package                                                                        |
| `tests/`                                                                        | What a user sees. `shapes.blood` holds the types of more than one file, and a file about one feature holds its own. `first_version_tests.blood` has to compile as it stands |
| `refused/`                                                                      | Types that must not compile, each under a comment with the expected message. `tests/refused.test.ts` compiles them                                                          |
| `refused_values/`                                                               | Defaults and examples that only running code can refuse, which Blood does in a constant                                                                                     |
| `start/`                                                                        | A project of its own, outside the workspace. `tests/outside.test.ts` builds it with the package fetched from a Git repository                                               |
| `scripts/blood.ts`                                                              | The pinned compiler. A program moves the line `const BLOOD = "…";` and the checksums to a new release, so keep their form                                                   |

## Rules

- **One rule, four places.** A new rule reaches reading, the schema and test data, right and nearly right, in the same change, and the derive refuses it where it makes no sense. Each of the four needs a test.
- **What the schema refuses, reading refuses, and the other way round.** Where a schema can't state a rule, the README says so.
- **Each value that is drawn keeps the rules.** The tests write it and read it again.
- **`ruled.Problem` gets no new variant.** An exhaustive `match` in a program would stop compiling. A new field with a default doesn't do that.
- **`caps: []` stays.** The package reaches nothing outside the program.
- **When Blood's standard library does a part of this, use that part** and delete ours.
- **A release changes three things together:** `version` in `ruled/package.blood`, the tag in `README.md` and `start/package.blood`, and the tag `vX.Y.Z` in Git after the merge. `tests/outside.test.ts` compares the first two.
- **Everybody can read this repository.** Name no private project, person or computer in code, commits, issues or pull requests.
- **CI runs on GitHub's own machines only.** Never give it a runner of one's own or a secret, because a stranger's pull request runs code there.

## What the compiler doesn't tell you

- **A type with a rule gets no impl of a trait.** The generated code works on the plain type and converts, with a loop for each `Vec`, `Map` and `Option` on the way.
- **A derive can't write a closure, a `match` or an `is`.** `quote` takes `if`, `while`, calls and assignments. A local that a splice shares with the quote around it needs `std.meta.let_expr`.
- **An attribute takes a text, `true`, a whole number or a function, and no number with decimals.** A function can't be about a generic type such as `Vec<u8>`.
- **Blood works out a constant only when something leads to it.** So reading and drawing hold a way to `{T}_RULED_VALUES` that they never take.
- **Every function that `outputs:` names has to come out for every type.**
- **Every function that generated code calls has to stand in `uses:`.**
- **`bun run blood` runs in this folder,** also when you call it from another one.

## Design principles

[PRINCIPLES.md](PRINCIPLES.md) says what this project builds and what it gives up for that. Read it before you choose between two ways or propose new work.
