/**
 * Notas de voz. Chrome (celulares y tabletas Android, computadores) graba Opus dentro de WebM, que WhatsApp no recibe.
 * Aquí se pasa a Ogg, que es lo que usa WhatsApp para una nota de voz: solo se cambia el envoltorio, el audio es el mismo.
 */

const EBML = { SEGMENT: 0x18538067, CLUSTER: 0x1f43b675, TRACKS: 0x1654ae6b, TRACK: 0xae, GROUP: 0xa0, CODEC: 0x86, HEAD: 0x63a2, SIMPLE: 0xa3, BLOCK: 0xa1 };
/** Contenedores: se entra en ellos. Los demás elementos se saltan. */
const MASTERS = new Set([EBML.SEGMENT, EBML.CLUSTER, EBML.TRACKS, EBML.TRACK, EBML.GROUP]);

function vint(b: Buffer, at: number, keepMarker: boolean): { value: number; size: number; unknown: boolean } {
  const first = b[at];
  if (!first) throw new Error("WebM dañado");
  const size = Math.clz32(first) - 23;
  if (at + size > b.length) throw new Error("WebM dañado");
  const mask = 0xff >> size;
  let value = keepMarker ? first : first & mask;
  let ones = (first & mask) === mask;
  for (let i = 1; i < size; i++) {
    const byte = b[at + i]!;
    value = value * 256 + byte;
    ones &&= byte === 0xff;
  }
  return { value, size, unknown: ones };
}

/** Los paquetes Opus de una grabación WebM de una sola pista. */
function readWebm(b: Buffer): { head: Buffer; packets: Buffer[] } {
  let head: Buffer | null = null;
  let opus = false;
  const packets: Buffer[] = [];
  let at = 0;
  while (at < b.length) {
    const id = vint(b, at, true);
    at += id.size;
    const len = vint(b, at, false);
    at += len.size;
    if (MASTERS.has(id.value)) continue;
    if (len.unknown) throw new Error("WebM dañado");
    // Si la grabación se cortó a la mitad del último pedazo, se usa lo que alcanzó a llegar completo.
    if (at + len.value > b.length) break;
    const data = b.subarray(at, at + len.value);
    at += len.value;
    if (id.value === EBML.CODEC) opus = data.toString("latin1").startsWith("A_OPUS");
    else if (id.value === EBML.HEAD) head = data;
    else if (id.value === EBML.SIMPLE || id.value === EBML.BLOCK) {
      const track = vint(data, 0, false);
      const flags = data[track.size + 2] ?? 0;
      if (flags & 0x06) throw new Error("WebM con un formato que no se espera de una grabación");
      const packet = data.subarray(track.size + 3);
      if (packet.length) packets.push(packet);
    }
  }
  if (!opus || !head || head.length < 19 || head.toString("latin1", 0, 8) !== "OpusHead" || !packets.length) throw new Error("La grabación no trae audio");
  return { head, packets };
}

/** Muestras (a 48 kHz) que dura un paquete Opus, según su primer byte (RFC 6716, 3.1). */
function samplesOf(p: Buffer): number {
  const toc = p[0]!;
  const config = toc >> 3;
  const frame = config < 12 ? [480, 960, 1920, 2880][config & 3]! : config < 16 ? [480, 960][config & 1]! : [120, 240, 480, 960][config & 3]!;
  const code = toc & 3;
  return frame * (code === 0 ? 1 : code === 3 ? (p[1] ?? 0) & 63 : 2);
}

const CRC = Array.from({ length: 256 }, (_, i) => {
  let r = i << 24;
  for (let k = 0; k < 8; k++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1;
  return r >>> 0;
});

function page(packets: Buffer[], opts: { type: number; granule: number; seq: number }): Buffer {
  const lacing: number[] = [];
  for (const p of packets) {
    for (let n = p.length; ; n -= 255) {
      lacing.push(Math.min(n, 255));
      if (n < 255) break;
    }
  }
  const header = Buffer.alloc(27 + lacing.length);
  header.write("OggS", 0, "latin1");
  header[5] = opts.type;
  header.writeBigUInt64LE(BigInt(opts.granule), 6);
  header.writeUInt32LE(1, 14);
  header.writeUInt32LE(opts.seq, 18);
  header[26] = lacing.length;
  header.set(lacing, 27);
  const out = Buffer.concat([header, ...packets]);
  let crc = 0;
  for (const byte of out) crc = ((crc << 8) ^ CRC[((crc >>> 24) ^ byte) & 0xff]!) >>> 0;
  out.writeUInt32LE(crc, 22);
  return out;
}

export function webmToOgg(webm: Buffer): Buffer {
  const { head, packets } = readWebm(webm);
  const vendor = Buffer.from("cetronik");
  const tags = Buffer.alloc(16 + vendor.length);
  tags.write("OpusTags", 0, "latin1");
  tags.writeUInt32LE(vendor.length, 8);
  vendor.copy(tags, 12);
  const pages = [page([head], { type: 2, granule: 0, seq: 0 }), page([tags], { type: 0, granule: 0, seq: 1 })];
  let granule = 0;
  // Páginas de hasta 25 paquetes y sin pasar de 255 pedazos, el máximo de Ogg.
  for (let i = 0; i < packets.length; ) {
    const group: Buffer[] = [];
    let segments = 0;
    while (i < packets.length && group.length < 25) {
      const packet = packets[i]!;
      const need = Math.floor(packet.length / 255) + 1;
      if (need > 255) throw new Error("WebM dañado");
      if (segments + need > 255) break;
      segments += need;
      granule += samplesOf(packet);
      group.push(packet);
      i++;
    }
    pages.push(page(group, { type: i >= packets.length ? 4 : 0, granule, seq: pages.length }));
  }
  return Buffer.concat(pages);
}
