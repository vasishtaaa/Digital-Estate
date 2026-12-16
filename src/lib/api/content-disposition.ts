export function downloadDisposition(name: string, inline = false) {
  const filename = name.toWellFormed().replace(/[\p{Cc}/\\]/gu, "_") || "download";
  const ascii = filename.normalize("NFKD").replace(/[^a-zA-Z0-9._ -]/g, "_").slice(0, 120);
  const encoded = encodeURIComponent(filename).replace(/['()*]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase());
  return `${inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}
