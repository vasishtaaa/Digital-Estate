import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

// Read committed blobs directly so local line endings, ignored files and
// working-tree credentials never become part of the review snapshot.
function git(args, input) {
  return execFileSync("git", ["--no-replace-objects", ...args], { input, maxBuffer: 128 * 1024 * 1024 });
}

const commit = git(["rev-parse", "--verify", "HEAD^{commit}"]).toString().trim();
const tree = new TextDecoder("utf-8", { fatal: true }).decode(git(["ls-tree", "--full-tree", "-rz", commit]));
const entries = tree.split("\0").filter(Boolean).map(row => {
  const tab = row.indexOf("\t");
  const [mode, type, id] = row.slice(0, tab).split(" ");
  if (tab < 0 || type !== "blob") throw new Error("Review requires a complete source tree without submodules.");
  return { mode, id, path: row.slice(tab + 1) };
});

const blobs = git(["cat-file", "--batch"], entries.map(entry => entry.id + "\n").join(""));
let offset = 0;
const files = entries.map(({ mode, id, path }) => {
  const end = blobs.indexOf(10, offset);
  const [object, type, length] = blobs.toString("ascii", offset, end).split(" ");
  if (object !== id || type !== "blob" || !/^\d+$/.test(length)) throw new Error("Unexpected Git object.");
  offset = end + 1 + Number(length);
  if (blobs[offset] !== 10) throw new Error("Truncated Git object.");
  const sha256 = createHash("sha256").update(blobs.subarray(end + 1, offset)).digest("hex");
  offset++;
  return { path, mode, sha256 };
});
if (!files.length || offset !== blobs.length) throw new Error("Incomplete review snapshot.");
process.stdout.write(JSON.stringify({ commit, files }, null, 2) + "\n");
