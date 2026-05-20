import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const target = path.join(
  __dirname,
  "../src/components/dashboard/GlobalSearchResults.tsx",
);

const content = fs.readFileSync(
  path.join(__dirname, "GlobalSearchResults.template.tsx"),
  "utf8",
);
fs.writeFileSync(target, content);
console.log("Wrote", target);
