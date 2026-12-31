/**
 * Builds the project in `start/` as one of its own that fetches the package from a Git repository, and runs it.
 *
 * The tests in the workspace can't see what is wrong with a manifest: only a fetched package is held to its own `caps`.
 */
import { afterAll, expect, setDefaultTimeout, test } from "bun:test";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { Effect, Schema } from "effect";
import { compiler } from "../scripts/blood.ts";

const ROOT = path.resolve(import.meta.dirname, "..");
const PUBLISHED = "https://github.com/MaxFabian25/blood-ruled.git";
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), "utf8");
const VERSION = /version: "([^"]+)"/u.exec(read("ruled/package.blood"))?.[1];
const TAG = `tag: "v${String(VERSION)}"`;

// On a shared computer under full load a release build can take minutes.
setDefaultTimeout(1_200_000);

const dir = fs.mkdtempSync(path.join(tmpdir(), "ruled-outside-"));
afterAll(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

const library = path.join(dir, "library");
const project = path.join(dir, "project");

async function run(
  command: ReadonlyArray<string>,
  cwd: string,
  env: Readonly<Record<string, string>> = {},
): Promise<string> {
  const ran = Bun.spawn([...command], {
    cwd,
    env: { ...process.env, ...env },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [out, err, code] = await Promise.all([
    new Response(ran.stdout).text(),
    new Response(ran.stderr).text(),
    ran.exited,
  ]);
  expect({ code, said: code === 0 ? "" : out + err }).toEqual({
    code: 0,
    said: "",
  });
  return out;
}

/** The package as it is now, committed to a repository of its own. */
async function publish(): Promise<string> {
  for (const part of ["ruled", "tests", "workspace.blood", "package.lock"])
    fs.cpSync(path.join(ROOT, part), path.join(library, part), {
      recursive: true,
    });
  const git = (...args: ReadonlyArray<string>) =>
    run(
      ["git", "-c", "user.name=test", "-c", "user.email=test@invalid", ...args],
      library,
    );
  await git("init", "--quiet");
  await git("add", "--all");
  await git("commit", "--quiet", "--no-gpg-sign", "--message", "test");
  return (await git("rev-parse", "HEAD")).trim();
}

const readme = read("README.md");

test("the README names the version, the line and the type of the project in `start/`", () => {
  expect(readme).toContain(`--branch v${String(VERSION)} `);
  const [line = "none"] = /Dep \{.*\}/u.exec(read("start/package.blood")) ?? [];
  expect(line).toContain(TAG);
  expect(readme).toContain(line);
  const [type = "none"] =
    /type Hour[\s\S]*?\n\}/u.exec(read("start/start.blood")) ?? [];
  expect(readme).toContain(type);
});

const JsonSchema = Schema.fromJsonString(
  Schema.Record(Schema.String, Schema.Json),
);

test("a project of its own builds with the package, and says what the README says", async () => {
  const commit = await publish();
  fs.cpSync(path.join(ROOT, "start"), project, { recursive: true });
  const manifest = path.join(project, "package.blood");
  const text = fs.readFileSync(manifest, "utf8");
  expect(text.split(PUBLISHED)).toHaveLength(2);
  fs.writeFileSync(
    manifest,
    text
      .replaceAll(PUBLISHED, `file://${library}`)
      .replaceAll(TAG, `rev: "${commit}"`),
  );
  const { file, env } = await Effect.runPromise(compiler);
  const store = path.join(dir, "store");
  fs.mkdirSync(store);
  const blood = (...args: ReadonlyArray<string>) =>
    run([file, ...args], project, {
      ...env,
      BLOOD_DB: store,
      BLOOD_PKG_ALLOW_LOCAL: "1",
    });
  await blood("pkg", "lock");
  await blood("check");
  await blood("build", "start.main", "-o", "task");
  const task = (...args: ReadonlyArray<string>) =>
    run([path.join(project, "task"), ...args], project);

  const shown = [
    ...readme.matchAll(/^\$ \.\/task '(.+)'\n((?:[^$`].*\n)+)/gmu),
  ];
  expect(shown).toHaveLength(2);
  for (const [, input = "", output] of shown)
    expect(await task(input)).toBe(String(output));

  const schema = Schema.decodeSync(JsonSchema, { onExcessProperty: "error" })(
    await task(),
  );
  expect(schema["required"]).toEqual(["title", "remind"]);
  expect(schema["properties"]).toMatchObject({
    title: {
      type: "string",
      minLength: 1,
      maxLength: 80,
      description: "What has to be done.",
    },
    remind: {
      type: "array",
      maxItems: 3,
      items: { type: "integer", minimum: 0, maximum: 23 },
    },
  });
});
