import { readFileSync, writeFileSync } from "node:fs";
const read = name => readFileSync(new URL(name, import.meta.url), "utf8").replace(/^\uFEFF/, "");
const sources = read("compiler.mjs") + "\n" + read("tapeout.mjs") + "\n" + read("demo.mjs").replace(/^import .*\r?\n/gm, "");
writeFileSync(new URL("index.html", import.meta.url),
  read("template.html").replace("<!-- bundle -->", () => "<script type=\"module\">\n" + sources + "</script>"));
