import { cp, mkdir, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const publishDirectory = path.join(projectRoot, "dist");
const excludedArcadeFiles = new Set(["server.py", "live-stats.json", "live-stats.json.tmp"]);

await rm(publishDirectory, { recursive: true, force: true });
await mkdir(publishDirectory, { recursive: true });

const rootEntries = await readdir(projectRoot, { withFileTypes: true });
for (const entry of rootEntries) {
  if (entry.isFile() && (entry.name.endsWith(".html") || entry.name.match(/^favicon.*\.png$/))) {
    await cp(path.join(projectRoot, entry.name), path.join(publishDirectory, entry.name));
  }
}

for (const directory of ["arcade", "public", "individual-poses"]) {
  const source = path.join(projectRoot, directory);
  await cp(source, path.join(publishDirectory, directory), {
    recursive: true,
    filter: (sourcePath) => {
      const name = path.basename(sourcePath);
      return name !== "__pycache__" && !(directory === "arcade" && excludedArcadeFiles.has(name));
    },
  });
}

console.log("Created Netlify publish folder: dist");
