/** Compiles `refused/`, in which each type has rules that make no sense, and compares what the derive says about it. */
import { afterAll, expect, setDefaultTimeout, test } from "bun:test";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { Effect } from "effect";
import { compiler } from "../scripts/blood.ts";

const ROOT = path.resolve(import.meta.dirname, "..");

// On a shared computer under full load the compiler alone can take minutes.
setDefaultTimeout(600_000);

const dir = fs.mkdtempSync(path.join(tmpdir(), "ruled-refused-"));
afterAll(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

test("the derive refuses rules that make no sense, and says why", async () => {
  for (const part of ["ruled", "refused"])
    fs.cpSync(path.join(ROOT, part), path.join(dir, part), { recursive: true });
  fs.writeFileSync(
    path.join(dir, "workspace.blood"),
    'Workspace { members: ["ruled", "refused"] }\n',
  );
  const { file, env } = await Effect.runPromise(compiler);
  const blood = async (...args: ReadonlyArray<string>) => {
    const ran = Bun.spawn([file, ...args], {
      cwd: dir,
      env: { ...process.env, ...env },
      stdout: "pipe",
      stderr: "pipe",
    });
    const [out, err] = await Promise.all([
      new Response(ran.stdout).text(),
      new Response(ran.stderr).text(),
      ran.exited,
    ]);
    return out + err;
  };
  await blood("pkg", "lock");
  const store = path.join(dir, "store");
  const said = await blood(
    "--all-errors",
    "--no-color",
    "--db",
    store,
    "check",
    "refused",
  );
  const cases = [
    ...fs
      .readFileSync(path.join(dir, "refused/refused.blood"), "utf8")
      .matchAll(
        /^\/\/ (.+)\n@derive\(ruled\.Rules\)\n(?:@ruled.*\n)?(?:struct|enum) (\w+)/gmu,
      ),
  ].map(([, reason, name]) => ({ name: String(name), reason: String(reason) }));
  expect(cases.length).toBeGreaterThan(15);
  // Each message stands before the name of its type, as in `rejected derive_attr: a: … (Rules_for_Crossed)`.
  const about = new Map(
    said
      .split("rejected derive_attr: ")
      .slice(1)
      .map((part) => [/\(Rules_for_(\w+)\)/u.exec(part)?.[1], part]),
  );
  const missed = cases.filter(
    ({ name, reason }) => about.get(name)?.startsWith(reason) !== true,
  );
  expect({
    missed: missed.map((one) => ({
      ...one,
      said: about.get(one.name) ?? said.slice(0, 2000),
    })),
  }).toEqual({ missed: [] });
});
