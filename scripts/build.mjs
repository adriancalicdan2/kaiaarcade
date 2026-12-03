import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const publishDirectory = path.join(projectRoot, "dist");
const excludedArcadeFiles = new Set(["server.py", "live-stats.json", "live-stats.json.tmp", "firebase-config.js"]);

async function loadDotEnv() {
  try {
    const raw = await readFile(path.join(projectRoot, ".env"), "utf8");
    const env = {};
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      env[key] = val;
    }
    return env;
  } catch {
    return {};
  }
}

await rm(publishDirectory, { recursive: true, force: true });
await mkdir(publishDirectory, { recursive: true });

const rootEntries = await readdir(projectRoot, { withFileTypes: true });
for (const entry of rootEntries) {
  if (entry.isFile() && (entry.name.endsWith(".html") || entry.name.endsWith(".webmanifest") || entry.name.match(/^favicon.*\.png$/))) {
    await cp(path.join(projectRoot, entry.name), path.join(publishDirectory, entry.name));
  }
}

for (const directory of ["arcade", "public", "individual-poses", "member-icons", "island-adventure"]) {
  const source = path.join(projectRoot, directory);
  await cp(source, path.join(publishDirectory, directory), {
    recursive: true,
    filter: (sourcePath) => {
      const name = path.basename(sourcePath);
      const rel = path.relative(projectRoot, sourcePath).replaceAll("\\", "/");
      return name !== "__pycache__"
        && !(directory === "arcade" && excludedArcadeFiles.has(name))
        && !(rel === "arcade/imposible/test" || rel.startsWith("arcade/imposible/test/") || rel === "arcade/imposible/README.md")
        && !(directory === "island-adventure" && (name === "test" || name === "README.md"));
    },
  });
}

// Generate dist/arcade/firebase-config.js from Netlify / process env vars (or local .env / local firebase-config.js)
const dotEnv = await loadDotEnv();
const envOf = (k) => (process.env[k] ?? dotEnv[k] ?? "").trim();
const envFirebaseConfig = {
  apiKey: envOf("FIREBASE_API_KEY"),
  authDomain: envOf("FIREBASE_AUTH_DOMAIN"),
  projectId: envOf("FIREBASE_PROJECT_ID"),
  storageBucket: envOf("FIREBASE_STORAGE_BUCKET"),
  messagingSenderId: envOf("FIREBASE_MESSAGING_SENDER_ID"),
  appId: envOf("FIREBASE_APP_ID"),
  measurementId: envOf("FIREBASE_MEASUREMENT_ID"),
};

const distFirebaseConfigPath = path.join(publishDirectory, "arcade", "firebase-config.js");
if (envFirebaseConfig.apiKey && envFirebaseConfig.projectId) {
  const cleanConfig = Object.fromEntries(Object.entries(envFirebaseConfig).filter(([, v]) => Boolean(v)));
  await writeFile(
    distFirebaseConfigPath,
    `// Generated at build time from environment variables\nexport const FIREBASE_CONFIG = ${JSON.stringify(cleanConfig, null, 2)};\n`,
    "utf8",
  );
  console.log(`Injected Firebase config from env vars (projectId: ${cleanConfig.projectId})`);
} else {
  const localConfigPath = path.join(projectRoot, "arcade", "firebase-config.js");
  try {
    await cp(localConfigPath, distFirebaseConfigPath);
    console.log("Copied local arcade/firebase-config.js into dist");
  } catch {
    await writeFile(
      distFirebaseConfigPath,
      `// Set FIREBASE_* environment variables in Netlify to enable Firebase Cloud Sync\nexport const FIREBASE_CONFIG = null;\n`,
      "utf8",
    );
    console.log("Notice: FIREBASE_API_KEY not set — wrote placeholder dist/arcade/firebase-config.js");
  }
}

console.log("Created Netlify publish folder: dist");
