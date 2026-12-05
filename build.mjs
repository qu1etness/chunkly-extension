// Builds dist/ (load it with "Load unpacked"). `--dev` targets the local API and web app.
import { cp, readFile, rm, writeFile } from "node:fs/promises";
import { build } from "esbuild";

const dev = process.argv.includes("--dev");
const apiUrl = dev ? "http://localhost:8080" : "https://api.chunkly.online";
const appUrl = dev ? "http://localhost:3000" : "https://chunkly.online";

await rm("dist", { recursive: true, force: true });
await build({
  entryPoints: ["src/background.ts", "src/popup.ts"],
  bundle: true,
  format: "esm",
  target: "chrome120",
  outdir: "dist",
  minify: !dev,
  sourcemap: dev ? "inline" : false,
  define: {
    __API_URL__: JSON.stringify(apiUrl),
    __APP_URL__: JSON.stringify(appUrl),
  },
});
await cp("src/popup.html", "dist/popup.html");
await cp("src/styles.css", "dist/styles.css");
await cp("src/icons", "dist/icons", { recursive: true });

const pkg = JSON.parse(await readFile("package.json", "utf8"));
const manifest = JSON.parse(await readFile("src/manifest.json", "utf8"));
manifest.version = pkg.version;
// The cookie and fetch permissions cover the API host only, never the pages the user reads.
manifest.host_permissions = [`${apiUrl}/*`];
await writeFile("dist/manifest.json", `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`dist/ built for ${apiUrl}`);
