import net from "node:net";

let warned = false;
export async function scanUpload(bytes: Buffer): Promise<void> {
  const host = process.env.CLAMAV_HOST;
  if (!host) {
    if (!warned && process.env.NODE_ENV === "production") {
      warned = true;
      console.warn("ClamAV is unconfigured. Uploads receive format validation only.");
    }
    return;
  }
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port: Number(process.env.CLAMAV_PORT || 3310) });
    const fail = () => { socket.destroy(); reject(new Error("Upload could not be cleared by the scanner.")); };
    const timer = setTimeout(fail, 30000);
    socket.once("error", fail);
    socket.once("close", () => { clearTimeout(timer); fail(); });
    let response = "";
    socket.on("data", chunk => {
      response += chunk.toString("utf8");
      if (response.length > 1024) return fail();
      if (!response.includes("\0")) return;
      if (response !== "stream: OK\0") return fail();
      resolve();
      socket.destroy();
    });
    socket.once("connect", () => {
      socket.write("zINSTREAM\0");
      for (let i = 0; i < bytes.length; i += 65536) {
        const part = bytes.subarray(i, i + 65536);
        const length = Buffer.alloc(4);
        length.writeUInt32BE(part.length);
        socket.write(length);
        socket.write(part);
      }
      socket.write(Buffer.alloc(4));
    });
  });
}
