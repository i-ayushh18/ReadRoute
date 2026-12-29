import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import ts from "typescript";

const mode = process.argv[2];

if (mode !== "--write" && mode !== "--check") {
  throw new Error("Usage: node scripts/format-spacing.mjs --write|--check");
}

async function collectTypeScriptFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const entryPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      if (entry.name !== "node_modules") {
        files.push(...(await collectTypeScriptFiles(entryPath)));
      }
      continue;
    }

    if (/\.tsx?$/.test(entry.name)) {
      files.push(entryPath);
    }
  }

  return files;
}

function addTopLevelSpacing(source, fileName) {
  const scriptKind = fileName.endsWith(".tsx")
    ? ts.ScriptKind.TSX
    : ts.ScriptKind.TS;
  const parsed = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
    scriptKind,
  );
  const insertions = [];

  for (let index = 1; index < parsed.statements.length; index += 1) {
    const previous = parsed.statements[index - 1];
    const current = parsed.statements[index];
    const isAdjacentImports =
      ts.isImportDeclaration(previous) && ts.isImportDeclaration(current);

    if (isAdjacentImports) {
      continue;
    }

    const gap = source.slice(previous.end, current.getStart(parsed));
    const hasBlankLine = /^(?:[ \t]*\r?\n){2,}/.test(gap);

    if (!hasBlankLine) {
      const hasLineBreak = /\r?\n/.test(gap);
      insertions.push({
        position: previous.end,
        text: hasLineBreak ? "\n" : "\n\n",
      });
    }
  }

  return insertions
    .reverse()
    .reduce(
      (formatted, insertion) =>
        formatted.slice(0, insertion.position) +
        insertion.text +
        formatted.slice(insertion.position),
      source,
    );
}

const files = await collectTypeScriptFiles("src");
const unformatted = [];

for (const fileName of files) {
  const source = await readFile(fileName, "utf8");
  const formatted = addTopLevelSpacing(source, fileName);

  if (source !== formatted) {
    if (mode === "--write") {
      await writeFile(fileName, formatted);
      console.log(`Added top-level blank lines: ${fileName}`);
    } else {
      unformatted.push(fileName);
    }
  }
}

if (unformatted.length > 0) {
  console.error("Missing blank lines between top-level TypeScript statements:");
  for (const fileName of unformatted) {
    console.error(`  ${fileName}`);
  }
  process.exitCode = 1;
} else if (mode === "--check") {
  console.log("Top-level TypeScript spacing is consistent.");
}
