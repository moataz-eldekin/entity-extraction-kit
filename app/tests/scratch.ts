/** Moves the test into a scratch folder with its own data, so the app's data is never touched. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export function scratch(): () => void {
  const app = process.cwd();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "entity-extraction-test-"));
  for (const d of ["test-data", "config"]) fs.symlinkSync(path.join(app, d), path.join(tmp, d));
  process.chdir(tmp);
  console.warn = () => undefined;
  return () => {
    process.chdir(app);
    fs.rmSync(tmp, { recursive: true });
  };
}
