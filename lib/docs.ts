import { readFile } from "node:fs/promises";
export const doc = (name: "README" | "journal") =>
  readFile("docs/" + name + ".md", "utf8");
