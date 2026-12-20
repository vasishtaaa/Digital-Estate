import { beforeEach, expect, it, vi } from "vitest";
import { verifyHost } from "../../scripts/check-vault-host.mjs";
import { readCheckpoint } from "@/lib/security/vault-checkpoint";

const io = vi.hoisted(() => ({
  stat: vi.fn(), access: vi.fn(), open: vi.fn(), close: vi.fn(), read: vi.fn(), descriptor: vi.fn(),
}));
vi.mock("node:fs", () => ({
  constants: { O_RDONLY: 0, O_NOFOLLOW: 1, W_OK: 2 },
  lstatSync: io.stat, accessSync: io.access, openSync: io.open, closeSync: io.close,
  fstatSync: io.descriptor, readFileSync: io.read,
}));

beforeEach(() => {
  vi.resetAllMocks();
  const file = { isFile: () => true, isSymbolicLink: () => false, uid: 0, mode: 0o444, size: 65, nlink: 1 };
  io.stat.mockReturnValue(file);
  io.descriptor.mockReturnValue(file);
  io.open.mockReturnValue(7);
  io.access.mockImplementation(() => { throw Object.assign(new Error(), { code: "EACCES" }); });
  io.read.mockReturnValue("a".repeat(64) + "\n");
});

it("requires a protected file and parent even for a correctly formatted checkpoint", () => {
  expect(readCheckpoint()).toBe("a".repeat(64));
  expect(io.close).toHaveBeenCalledWith(7);
  io.access.mockImplementationOnce(() => undefined);
  expect(readCheckpoint).toThrow(/read-only/);
  io.stat.mockReturnValueOnce({ isFile: () => false });
  expect(readCheckpoint).toThrow(/Cannot read/);
});

it("closes bad descriptors and never treats a damaged checkpoint as absent", () => {
  io.descriptor.mockReturnValueOnce({ isFile: () => true, nlink: 2, size: 64 });
  expect(readCheckpoint).toThrow(/Invalid checkpoint/);
  io.read.mockReturnValue("g".repeat(64));
  expect(readCheckpoint).toThrow(/Malformed/);
  expect(io.close).toHaveBeenCalledTimes(2);
  io.stat.mockImplementationOnce(() => { throw Object.assign(new Error(), { code: "ENOENT" }); });
  expect(readCheckpoint()).toBeNull();
});

it("checks a disposable envelope and requires the same protected checkpoint before and after", () => {
  const expected = "a".repeat(64);
  verifyHost(expected);
  expect(io.close).toHaveBeenCalledTimes(2);
  expect(() => verifyHost("b".repeat(64))).toThrow(/mismatched/);
  io.read.mockReturnValueOnce(expected).mockReturnValueOnce("b".repeat(64));
  expect(() => verifyHost(expected)).toThrow(/changed/);
});
