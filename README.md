# blood-ruled

Write the rules of a field once, next to the field. A [Blood](https://github.com/anomalyco/blood) program then reads JSON by them, says everything that is wrong with it, gives them to others as a JSON Schema, and draws test data that keeps to them.

> [!WARNING]
> **Blood is pre-alpha, and so is this.** Version 0.1.0 needs Blood 0.0.28. Each release of Blood can change the language, and then this package needs a new version too.

```text
type Hour = u8 where self <= 23

/// A thing to do.
@derive(ruled.Rules)
struct Task {
    /// What has to be done.
    @ruled.Rules(min_len: 1, max_len: 80)
    title: str,
    /// Hours at which to be reminded.
    @ruled.Rules(max_items: 3)
    remind: Vec<Hour>,
    @ruled.Rules(min: 1, max: 5)
    priority: Option<u8>,
}
```

| You get                               | How                                                                                             |
| ------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Reading that enforces the rules       | `ruled.decode<Task>(text)`, and `std.json.decode<Task>(text)` too                               |
| Every mistake at once, with its place | `ruled.Invalid` holds a list. `remind[1]: expected a number from 0 to 23` is one entry in words |
| A JSON Schema that states the rules   | `Task.json_schema()`, with your doc comments as descriptions                                    |
| Test data that keeps to the rules     | `std.Draw.draw<Task>(mut tape)`, often right at a limit                                         |

The derive writes Blood's own `std.Json`, `std.JsonSchema` and `std.Draw`. So a library that has never heard of this package obeys your rules as well. Blood's `http.Api` answers 422 to a body that breaks one.

## Try it

You need Git, [Blood 0.0.28](https://github.com/anomalyco/blood/releases/tag/v0.0.28) and Clang 16 or newer. [start/start.blood](start/start.blood) is a whole program around the `Task` above.

```console
$ git clone --branch v0.1.0 https://github.com/MaxFabian25/blood-ruled.git
$ cp -r blood-ruled/start task && cd task
$ blood pkg lock
$ blood build start.main -o task
$ ./task '{"title":"milk","remind":[8,20],"priority":2}'
ok: milk
$ ./task '{"title":"","remind":[8,24],"priority":9,"colour":"red"}'
colour: isn't a field here
title: expected 1 to 80 characters, found 0
remind[1]: expected a number from 0 to 23
priority: expected a number from 1 to 5
```

Without an argument, it prints the schema.

## What it replaces

With Blood's standard library alone, the same limits stand in three places. `std.Json` reads the fields. A function of yours checks each length and range. The schema that you show to others is text that you keep in step by hand, because `std.JsonSchema` leaves out every rule: an `Hour` comes out as 0 to 255. Reading also ends at the first mistake, and names only the last part of its place.

## Add it to a project

This line goes into `package.blood`:

```text
deps: [
    Dep { name: "ruled", source: .Git { url: "https://github.com/MaxFabian25/blood-ruled.git", tag: "v0.1.0", path: "ruled" } }
]
```

It needs no access to files, the network or anything else outside the program.

## The rules

| Rule                     | Goes on              | Meaning                                                                                       |
| ------------------------ | -------------------- | --------------------------------------------------------------------------------------------- |
| `min`, `max`             | a number             | The least and the greatest value, as whole numbers                                            |
| `min_len`, `max_len`     | a text               | How many characters. An emoji can be several, as in JSON Schema. `min_len` goes up to 100,000 |
| `min_items`, `max_items` | a list               | How many items. `min_items` goes up to 100,000                                                |
| `pattern`                | a text               | A regular expression that has to match somewhere in it. Needs an `example`                    |
| `example`                | a number or a text   | A value that keeps the rules. Test data uses it, and the schema shows it                      |
| `rename`                 | a field or a variant | Its name in JSON                                                                              |
| `not_null`               | an `Option`          | The field may be missing, but not `null`                                                      |
| `open`                   | the struct           | Skip a key that no field has. Without it, such a key is a mistake                             |

- **A rule on a list or an `Option` holds for what is inside.** `@ruled.Rules(max_items: 3, max_len: 20) tags: Vec<str>` limits both.
- **A type with a rule of its own works too,** alone, in a `Vec` and in an `Option`. Its least and greatest number reach the schema. For any other rule, such as `self % 2 == 0`, give an `example`. The schema can't state that one.
- **Rules that make no sense don't compile.** `min: 5` with `max: 4`, a `max: 256` on a `u8` and an `example` that breaks its own pattern each get a message that says so.
- **A type can contain itself.** Its schema then uses `$defs` and `$ref`.
- **A pattern means the same in the schema and here.** `\d` is `0` to `9` in both, though Blood's own `regex` also takes the digits of other scripts. What can't be made to agree is refused: `\b`, `\p{L}`, `\0`, `\x41`, `\u0041`, `\1`, `[^]`, `[\D]`, and everything after `(?` except `:`.
- **For your own wording,** match on `ruled.Problem`. It has a variant for each kind of mistake, with the limit in it.
- **For texts from an older program,** `ruled.decode_with` skips unknown keys with `skip_unknown: true`. `ruled.decode_node` reads one part of a larger message.

## Limits of this version

- **These are refused while compiling:** a field with a default, a `Map`, a `Box`, an `f32`, a tuple, a variant with fields, a generic type, and `min` or `max` with decimals. A struct or enum inside another one needs the derive too.
- **A length rule in the type itself doesn't reach the schema.** Blood hands a derive an empty text for `type Name = str where self.len() >= 1` ([blood#7896](https://github.com/anomalyco/blood/issues/7896)). Reading still enforces it. Put `min_len: 1` on the field as well, or in its place.
- **`@std.Json(..)` and `@std.JsonSchema(..)` on a field aren't seen.** A derive reads only its own attribute, so use `rename` here.
- **Two mistakes show up only when test data is drawn,** and stop the test: an `example` that breaks a rule such as `self % 2 == 0`, and two types that each must hold the other, so that no value ends.
- **Test data reaches a `max_len` or `max_items` of up to 100,000.** With a higher one, it stays near the least.
- **A type nested about 20 levels deep doesn't compile.** Blood's own `@derive(std.Json)` stops there too, with `linear_not_consumed`.
- **It is slower than `std.Json`.** A text of 100 KB with 1,000 items took 0.81 ms. `std.Json` and checks written by hand took 0.38 ms. Both are medians of 9 runs on a busy Linux computer. The difference comes from reading the whole text into a tree first, which is what lets it go on after a mistake.
- **`std.json.decode` gives one error only,** as its type allows. It then holds every mistake in its text. `ruled.decode` gives the list.

## Other packages

We read these and didn't run them. They looked like this on 31 December 2026.

- [hyper-blood](https://github.com/tunnckoCoreHQ/hyper-blood) also has rules on fields, all mistakes with their places, a description and test data. They belong to its web framework. Take it when you want the framework.
- [blood-schema](https://github.com/abaciarda/blood-schema) and [validate](https://github.com/sv1ffff/validate) build the rules while the program runs, beside the type. Take one when the rules aren't known before.
- [sera](https://github.com/m-srk/sera) reads and writes five formats, without rules so far.
- `jsonschema` from Blood's own team checks a value against a finished schema. It was merged on 31 December and isn't in a release yet. It doesn't make the schema from your type.
- [jsonschema-blood](https://github.com/Hebilicious/jsonschema-blood) does the same as a package of its own.

## Licence

[MIT](LICENSE)
