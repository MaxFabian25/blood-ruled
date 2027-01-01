# blood-ruled

Write the rules of a field once, next to the field. A [Blood](https://github.com/anomalyco/blood) program then reads JSON by them, says everything that is wrong with it, gives them to others as a JSON Schema, and draws test data that keeps to them.

> [!WARNING]
> **Blood is pre-alpha, and so is this.** Version 0.2.0 needs Blood 0.0.30. Each release of Blood can change the language, and then this package needs a new version too.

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
| Test data that breaks one rule        | `ruled.draw_broken<Task>(mut tape)`, with the mistake that a program has to find                |

The derive writes Blood's own `std.Json`, `std.JsonSchema` and `std.Draw`. So a library that has never heard of this package obeys your rules as well. Blood's `http.Api` answers 422 to a body that breaks one.

## Try it

You need Git, [Blood 0.0.30](https://github.com/anomalyco/blood/releases/tag/v0.0.30) and Clang 16 or newer. [start/start.blood](start/start.blood) is a whole program around the `Task` above.

```console
$ git clone --branch v0.2.0 https://github.com/MaxFabian25/blood-ruled.git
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
    Dep { name: "ruled", source: .Git { url: "https://github.com/MaxFabian25/blood-ruled.git", tag: "v0.2.0", path: "ruled" } }
]
```

It needs no access to files, the network or anything else outside the program.

## The rules

| Rule                         | Goes on                            | Meaning                                                                                                                   |
| ---------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `min`, `max`                 | a number                           | The least and the greatest value, as whole numbers                                                                        |
| `min_decimal`, `max_decimal` | an `f64`                           | The same with decimals, as text: `min_decimal: "0.5"`. Blood takes no such number in an attribute                         |
| `min_len`, `max_len`         | a text                             | How many characters. An emoji can be several, as in JSON Schema. `min_len` goes up to 100,000                             |
| `min_items`, `max_items`     | a list                             | How many items. `min_items` goes up to 100,000                                                                            |
| `min_entries`, `max_entries` | a map                              | How many entries. `min_entries` goes up to 100,000                                                                        |
| `format`                     | a text                             | `"date"`, `"date-time"`, `"email"`, `"uri"` or `"uuid"`                                                                   |
| `check`, `says`              | a field or a type                  | A function of yours that says whether a value is right, and your words for when it isn't. Needs an `example`              |
| `pattern`                    | a text                             | A regular expression that has to match somewhere in it. Needs an `example`                                                |
| `example`                    | a number or a text                 | A value that keeps the rules. Test data uses it, and the schema shows it. Beside a `check` on a type of yours, it is JSON |
| `rename`                     | a field or a variant               | Its name in JSON                                                                                                          |
| `not_null`                   | an `Option`                        | The field may be missing, but not `null`                                                                                  |
| `open`                       | a struct, or a variant with fields | Skip a key that no field has. Without it, such a key is a mistake                                                         |

- **A rule on a list, a map or an `Option` holds for what is inside.** `@ruled.Rules(max_items: 3, max_len: 20) tags: Vec<str>` limits both.
- **A type with a rule of its own works too,** alone, in a `Vec`, in a `Map` and in an `Option`. Its least and greatest number reach the schema. For any other rule, such as `self % 2 == 0`, give an `example`. The schema can't state that one.
- **A limit on an `f64` is exact.** `0.49999999999999999999` is less than `0.5`, though an `f64` rounds it to that. A limit that an `f64` writes as another number doesn't compile, such as `9007199254740993`.
- **Rules that make no sense don't compile.** `min: 5` with `max: 4`, a `max: 256` on a `u8` and an `example` that breaks its own pattern each get a message that says so.
- **A type can contain itself.** Its schema then uses `$defs` and `$ref`.
- **A pattern means the same in the schema and here.** `\d` is `0` to `9` in both, though Blood's own `regex` also takes the digits of other scripts. What can't be made to agree is refused: `\b`, `\p{L}`, `\0`, `\x41`, `\u0041`, `\1`, `[^]`, `[\D]`, and everything after `(?` except `:`.
- **For your own wording,** match on `ruled.Problem`. It has a variant for each kind of mistake, with the limit in it.
- **For texts from an older program,** `ruled.decode_with` skips unknown keys with `skip_unknown: true`. `ruled.decode_node` reads one part of a larger message.

### Defaults

A field with a default may be left out. Reading then takes the default, and the schema states it.

```text
@ruled.Rules(min: 1) pub count: u8 = 3,
pub tags: Vec<str> = [],
```

**A default that breaks a rule doesn't compile.** For a number or a text, the message names it and says that it breaks the rules beside it. Any other default, such as a list, or one that only a `check` refuses, is worked out while compiling. The message is then shorter. It says `invalid_const_expression: assertion_failed`, and names the type with `_RULED_VALUES` behind it. The commands `blood check`, `blood build` and `blood test` all stop there.

Inside a variant, a default has to be a number, a text, `true` or `false`. On an `Option` with `not_null`, it has to be `.None`, and the schema leaves it out, because JSON has no value for it.

### Maps

A `Map` from `str` to any supported type is an object. A mistake in a value names its key, such as `prices.tea: expected a number of at least 0`. A key that is there twice is a mistake, as with a field, and counts as one entry.

### Variants with fields

They look in JSON as Blood's own `@derive(std.Json)` writes them, and the fields take the same rules as those of a struct.

```text
@derive(ruled.Rules)
enum Shape {
    Nothing,                                      // "Nothing"
    Circle { @ruled.Rules(min: 1) radius: u8 },   // {"Circle":{"radius":1}}
    Pair(u8, u8),                                 // {"Pair":{"0":1,"1":2}}
}
```

A rule needs a field with a name, because Blood allows no attribute on `u8` in `Pair(u8, u8)`. Like `std.Json`, reading takes `{"Nothing":{}}` too, and the schema says so. A key that no field has is a mistake, as in a struct, where `std.Json` skips it. `@ruled.Rules(open)` on the variant skips it here as well.

### Formats

Reading checks the whole grammar behind the name in JSON Schema 2020-12, so it lets in what the schema promises:

- **`date` and `date-time`** follow RFC 3339. `date-time` needs a zone, and takes the second 60 only in the last minute of a month in UTC.
- **`email`** is a mailbox of RFC 5321, so `"a b"@c` and `ada@[127.0.0.1]` are fine and `Ada <ada@example.org>` isn't. It doesn't check the lengths that mail servers set.
- **`uri`** is a URI of RFC 3986, so it has a scheme and is in ASCII. `/a/b` is none.
- **`uuid`** follows RFC 4122, in any version and in either case.

Any other format is refused while compiling. Many JSON Schema tools only show a format and check nothing. These mistakes are a `ruled.Problem.Pattern` whose `format` has the name.

### A check of your own

```text
@derive(ruled.Rules)
@ruled.Rules(check: in_order, says: "has to begin before it ends", example: "{\"from\":1,\"to\":2}")
struct Span { from: u8, to: u8 }

fn in_order(s: Span) -> bool { s.from <= s.to }
```

- **On a type,** the mistake stands at the place of the whole value. **On a field,** it stands at the field.
- **It runs once the value keeps all other rules,** so the function never sees a wrong one.
- **The schema can't state it.** Another program that reads the schema alone doesn't know about it. The schema shows the `example`.
- **Test data keeps to it.** It draws until the check says yes, and after 50 times takes the `example`.
- **On a field, the type can be a number, a text or a type of yours.** Blood's attributes don't take a function about a `Vec`, a `Map` or an `Option`. Put such a check on the struct.
- **For a program,** it is a `ruled.Problem.Rule` whose `says` holds your words.

### Nearly valid test data

```text
test "refuses what is nearly right" (seed: u64, mut t: std.Tape) {
    let _ = seed
    let bad = ruled.draw_broken<Task>(mut t)
    assert my_answer_to(bad.json).contains(bad.issue.at())
}
```

`bad.json` is a text in which exactly one thing is wrong: a number right beside its limit, a list with one item too many, a field that is missing, a date that doesn't exist. `bad.issue` is the mistake that `ruled.decode` finds, with its place. Each is found by reading, so a text with two mistakes never comes out.

## New in 0.2.0

Defaults, maps, limits with decimals, variants with fields, formats, checks and `ruled.draw_broken` are new. A program for 0.1.0 compiles without a change, and its texts are read with the same result, but for the next three points.

- **A list shows more of its mistakes.** In a `Vec` of a type with a rule such as `self % 2 == 0`, an item of another kind hid that rule for all other items. Now each item is asked.
- **On an `f64`, a number that only rounding brings to its limit is refused,** as the schema says.
- **A whole-number limit that an `f64` writes as another number no longer compiles,** such as `max: 9223372036854775807`. Up to 9007199254740992 each one is fine.
- **Some variants of `ruled.Problem` have more fields.** `Range` has `least` and `greatest`, `Items` has `entries`, `Pattern` has `format` and `Rule` has `says`. A `match` that doesn't name them still compiles. It has to look at them once a type uses the new rules.
- **Three messages of the compiler name what is new.** They list what a struct, an enum and a type with a rule can take.

## Limits of this version

- **These are refused while compiling:** a `Box`, an `f32`, a tuple, a generic type, and a `Map` whose keys aren't `str`. A struct or enum inside another one needs the derive too.
- **A length rule in the type itself doesn't reach the schema.** Blood hands a derive an empty text for `type Name = str where self.len() >= 1` ([blood#7896](https://github.com/anomalyco/blood/issues/7896)). Reading still enforces it. Put `min_len: 1` on the field as well, or in its place.
- **`@std.Json(..)` and `@std.JsonSchema(..)` on a field aren't seen.** A derive reads only its own attribute, so use `rename` here.
- **Two mistakes show up only when test data is drawn,** and stop the test: an `example` that breaks a rule such as `self % 2 == 0` in a type, and two types that each must hold the other, so that no value ends.
- **Test data reaches a `max_len`, `max_items` or `max_entries` of up to 100,000.** With a higher one, it stays near the least.
- **A type nested about 20 levels deep doesn't compile.** Blood's own `@derive(std.Json)` stops there too, with `linear_not_consumed`.
- **It is slower than `std.Json`.** A text of 100 KB with 1,000 items took 0.81 ms. `std.Json` and checks written by hand took 0.38 ms. Both are medians of 9 runs on a busy Linux computer. The difference comes from reading the whole text into a tree first, which is what lets it go on after a mistake.
- **A `bool` can't have a rule,** neither a `check` nor one in its type, such as `type Off = bool where self == false`.
- **A key of a map has no rules.**
- **A `check` on a struct can't be used when that struct and another one hold each other.** The compiler then says `unsupported_type`. On a struct that holds itself, it works.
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
