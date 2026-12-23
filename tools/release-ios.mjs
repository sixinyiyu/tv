// Builds iOS packages into build/:
// - simulator: `.nsh/out/<Name>.app` (or `--out`) -> build/<Name>-<version>-ios-simulator.zip
// - device (when --sign/--profile given, or with `--device`): `nsh package --target ios --sign ... --profile ...`
//   produces `<Name>.ipa`, copied to build/<Name>-<version>-ios.ipa
//
// Requires macOS with Xcode. Without signing identities only the simulator .app is built (unsigned device
// .app is still produced by `nsh package --target ios` and zipped as `-ios-unsigned.zip` when --unsigned is passed).
//
// Usage: node tools/release-ios.mjs [--simulator-only] [--sign <identity>] [--profile <file>] [--unsigned]
import { createHash } from "node:crypto";
import { readdirSync } from "node:fs";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { nsh } from "./lib/nsh.mjs";
import { main, repo, run, windows } from "./lib/run.mjs";
import { zip } from "./lib/zip.mjs";
import { checkLock } from "./rust-lock.mjs";

function collect(dir, prefix) {
  const out = [];
  const walk = (d, rel) => {
    for (const name of readdirSync(d).sort()) {
      const full = path.join(d, name);
      const r = `${rel}/${name}`;
      const st = statSync(full);
      if (st.isDirectory()) walk(full, r);
      else if (st.isFile()) out.push({ name: r, data: readFileSync(full), deflate: true });
    }
  };
  walk(dir, prefix);
  return out;
}

main(() => {
  if (windows) throw new Error("iOS packages must be built on macOS (Xcode required)");
  const { values } = parseArgs({
    options: {
      "simulator-only": { type: "boolean", default: false },
      sign: { type: "string" },
      profile: { type: "string" },
      unsigned: { type: "boolean", default: false },
      out: { type: "string", default: path.join(repo, "build") },
    },
  });
  const app = JSON.parse(readFileSync(path.join(repo, "nsh.json"), "utf8"));
  const cli = nsh();
  console.log(`${checkLock()} Rust dependencies at the versions of Cargo.lock`);

  const buildDir = path.resolve(values.out);
  const staging = path.join(repo, ".nsh", "release", "ios");
  rmSync(buildDir, { recursive: true, force: true });
  rmSync(staging, { recursive: true, force: true });
  mkdirSync(buildDir, { recursive: true });

  const artifacts = [];
  try {
    // Simulator app
    const simOut = path.join(staging, "simulator");
    run(cli.bin, ["package", "--target", "ios-simulator", "--out", simOut], { cwd: repo, env: process.env });
    const simApp = path.join(simOut, `${app.name}.app`);
    if (!existsSync(simApp)) throw new Error(`nsh package --target ios-simulator did not produce ${simApp}`);
    const simZip = path.join(buildDir, `${app.name}-${app.version}-ios-simulator.zip`);
    writeFileSync(simZip, zip(collect(simApp, `${app.name}.app`)));
    artifacts.push(simZip);

    // Device ipa (signed when sign/profile are given)
    if (!values["simulator-only"]) {
      const devOut = path.join(staging, "device");
      const args = ["package", "--target", "ios", "--out", devOut];
      if (values.sign && values.profile) {
        args.push("--sign", values.sign, "--profile", values.profile);
      } else if (!values.unsigned) {
        throw new Error("pass --sign <identity> --profile <file> for a device .ipa, or --simulator-only / --unsigned");
      }
      run(cli.bin, args, { cwd: repo, env: process.env });
      const ipa = path.join(devOut, `${app.name}.ipa`);
      const unsignedApp = path.join(devOut, `${app.name}.app`);
      if (existsSync(ipa)) {
        const dest = path.join(buildDir, `${app.name}-${app.version}-ios.ipa`);
        renameSync(ipa, dest);
        artifacts.push(dest);
      } else if (existsSync(unsignedApp)) {
        const dest = path.join(buildDir, `${app.name}-${app.version}-ios-unsigned.zip`);
        writeFileSync(dest, zip(collect(unsignedApp, `${app.name}.app`)));
        artifacts.push(dest);
      } else {
        throw new Error(`nsh package --target ios produced neither ${app.name}.ipa nor ${app.name}.app`);
      }
    }
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }

  checkLock();
  const lines = artifacts.map((f) => `${createHash("sha256").update(readFileSync(f)).digest("hex")}  ${path.basename(f)}`);
  writeFileSync(path.join(buildDir, "SHA256SUMS"), `${lines.join("\n")}\n`);
  console.log("iOS release packages:");
  for (const f of artifacts) console.log(`  ${path.relative(repo, f)} (${(statSync(f).size / 1024 / 1024).toFixed(1)} MB)`);
});
