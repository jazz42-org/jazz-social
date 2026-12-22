// ZIP minimo per i test: ogni file compresso con deflate, come fanno Excel e LibreOffice.
export async function zip(file) {
  const enc = new TextEncoder(), parti = [], centrale = []; let pos = 0;
  for (const [nome, contenuto] of Object.entries(file)) {
    const n = enc.encode(nome), crudo = enc.encode(contenuto);
    const dati = new Uint8Array(await new Response(new Blob([crudo]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    const loc = new DataView(new ArrayBuffer(30));
    loc.setUint32(0, 0x04034b50, true); loc.setUint16(8, 8, true); loc.setUint32(18, dati.length, true); loc.setUint32(22, crudo.length, true); loc.setUint16(26, n.length, true);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(10, 8, true); cen.setUint32(20, dati.length, true); cen.setUint32(24, crudo.length, true); cen.setUint16(28, n.length, true); cen.setUint32(42, pos, true);
    parti.push(new Uint8Array(loc.buffer), n, dati); centrale.push(new Uint8Array(cen.buffer), n);
    pos += 30 + n.length + dati.length;
  }
  const dim = centrale.reduce((s, x) => s + x.length, 0), fine = new DataView(new ArrayBuffer(22));
  fine.setUint32(0, 0x06054b50, true); fine.setUint16(8, Object.keys(file).length, true); fine.setUint16(10, Object.keys(file).length, true); fine.setUint32(12, dim, true); fine.setUint32(16, pos, true);
  return new Uint8Array(await new Blob([...parti, ...centrale, new Uint8Array(fine.buffer)]).arrayBuffer());
}
