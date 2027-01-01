/** Compiles `refused/` and `refused_values/`, in which each type has rules that make no sense, and compares what is said about it. */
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

/** What the compiler says about the package in the folder `name`. */
async function check(name: string): Promise<string> {
  const project = path.join(dir, name);
  for (const part of ["ruled", name])
    fs.cpSync(path.join(ROOT, part), path.join(project, part), {
      recursive: true,
    });
  fs.writeFileSync(
    path.join(project, "workspace.blood"),
    `Workspace { members: ["ruled", "${name}"] }\n`,
  );
  const { file, env } = await Effect.runPromise(compiler);
  const blood = async (...args: ReadonlyArray<string>) => {
    const ran = Bun.spawn([file, ...args], {
      cwd: project,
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
  return blood(
    "--all-errors",
    "--no-color",
    "--db",
    path.join(project, "store"),
    "check",
    name,
  );
}

test("the derive refuses rules that make no sense, and says why", async () => {
  const said = await check("refused");
  const cases = [
    ...fs
      .readFileSync(path.join(ROOT, "refused/refused.blood"), "utf8")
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

test("a default or an example that breaks a rule doesn't compile", async () => {
  const said = await check("refused_values");
  const types = [
    ...fs
      .readFileSync(
        path.join(ROOT, "refused_values/refused_values.blood"),
        "utf8",
      )
      .matchAll(/^(?:struct|enum) (\w+)/gmu),
  ].map(([, name]) => String(name));
  const refused = [
    ...said.matchAll(
      /rejected invalid_const_expression: .*\.(\w+)_RULED_VALUES\)/gu,
    ),
  ].map(([, name]) => String(name));
  expect({ said, refused: refused.toSorted() }).toEqual({
    said,
    refused: types.filter((name) => name !== "Fine").toSorted(),
  });
});
