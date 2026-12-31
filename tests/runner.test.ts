/** Runs failing tests with `blood test` itself, which draws in a machine of its own, and sees that it can work with the choices. */
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { Effect } from "effect";
import { compiler } from "../scripts/blood.ts";

const ROOT = path.resolve(import.meta.dirname, "..");

// On a shared computer under full load the compiler alone can take minutes.
setDefaultTimeout(600_000);

const dir = fs.mkdtempSync(path.join(tmpdir(), "ruled-runner-"));
afterAll(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

/** Each holds two of the next, so the last one stands in 16,384 places. The derive must not count them one by one. */
const NESTED = Array.from(
  { length: 14 },
  (_, at) =>
    `@derive(ruled.Rules)\npub struct S${at} { pub b: S${at + 1}, pub c: S${at + 1} }`,
).join("\n");

const SOURCE = `namespace runner

@derive(ruled.Rules)
pub struct Item { pub n: u8, pub o: Option<u8>, @ruled.Rules(max_len: 30) pub s: str, @ruled.Rules(max_items: 6) pub l: Vec<Option<bool>> }
test "both" (seed: u64, mut t: std.Tape) { let _ = seed; let r = std.Draw.draw<Item>(mut t); assert !(r.n >= 100 && r.l.len() >= 4) }

${NESTED}
@derive(ruled.Rules)
pub struct S14 { pub n: u8 }
@derive(ruled.Rules)
pub struct Top { pub s: Option<S0> }
`;

const blood = async (...args: ReadonlyArray<string>) => {
  const { file, env } = await Effect.runPromise(compiler);
  const store = args[0] === "pkg" ? [] : ["--db", path.join(dir, "store")];
  const ran = Bun.spawn([file, "--no-color", ...store, ...args], {
    cwd: dir,
    env: { ...process.env, ...env },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [out, err, code] = await Promise.all([
    new Response(ran.stdout).text(),
    new Response(ran.stderr).text(),
    ran.exited,
  ]);
  return { said: out + err, code };
};

beforeAll(async () => {
  fs.cpSync(path.join(ROOT, "ruled"), path.join(dir, "ruled"), {
    recursive: true,
  });
  fs.mkdirSync(path.join(dir, "runner"));
  fs.writeFileSync(path.join(dir, "runner/runner.blood"), SOURCE);
  fs.writeFileSync(
    path.join(dir, "runner/package.blood"),
    'Package { name: "runner", deps: [Dep { name: "ruled", source: .Workspace }] }\n',
  );
  fs.writeFileSync(
    path.join(dir, "workspace.blood"),
    'Workspace { members: ["ruled", "runner"] }\n',
  );
  const { said, code } = await blood("pkg", "lock");
  expect({ code, said }).toEqual({ code: 0, said });
});

test("a failing case is made as small as it can be, and fails again when it is repeated", async () => {
  const { said, code } = await blood("test", "runner/runner.blood");
  expect(code).not.toBe(0);
  // The seed, then 100, no `o`, an empty text and a list of four. "z2" stands for two zeros.
  const token = /reduced: (bt1_.*_100_z2_4_z4)$/mu.exec(said)?.[1];
  if (token === undefined) throw new Error(said);
  const again = await blood("test", "--replay", token);
  expect(again.said).toContain("assertion_failed");
});

test("--fuzz finds the failing case", async () => {
  const { said, code } = await blood(
    "test",
    "runner/runner.blood",
    "--fuzz",
    "300",
  );
  expect(said).toContain("assertion_failed");
  expect(said).toContain("_100_");
  expect(code).not.toBe(0);
});

test("a type that stands in very many places compiles", async () => {
  const { said, code } = await blood("check", "runner");
  expect({ code, said }).toEqual({ code: 0, said });
});
