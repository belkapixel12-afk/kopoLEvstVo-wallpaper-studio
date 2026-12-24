/* Adapted from sherotree/gif-to-livephoto c6a16ee, MIT; see GIF-TO-LIVEPHOTO-LICENSE.txt */
(()=>{
/**
 * Functions for adding Live Photo metadata to JPEG and MOV files,
 * and packaging them into a .livp file.
 *
 * Live Photos require:
 * - A unique asset identifier (UUID) shared between the still and video
 * - EXIF MakerNote in the JPEG with Apple iOS key 17 containing the UUID
 * - QuickTime metadata in the MOV with the content identifier
 * - A still-image-time metadata track in the MOV marking which frame is the still
 */

const TEXT_ENCODER = new TextEncoder();

/**
 * Pre-encoded still-image-time track from AVFoundation.
 * This track tells Photos which frame represents the still image.
 * Byte 28 is the track ID; last 4 bytes are the sample offset.
 */
const STILL_IMAGE_TIME_TRAK = Uint8Array.from(
  atob(
    "AAACPHRyYWsAAABcdGtoZAAAAA/m/Stm5v0rZgAAAAIAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAACRlZHRzAAAAHGVsc3QAAAAAAAAAAQAAAAEAAAAAAAEAAAAAAbRtZGlhAAAAIG1kaGQAAAAA5v0rZub9K2YAAAJYAAAAAVXEAAAAAAA0aGRscgAAAABtaGxybWV0YWFwcGwAAAABAAAAABNDb3JlIE1lZGlhIE1ldGFkYXRhAAABWG1pbmYAAAAgZ21oZAAAABhnbWluAAAAAABAgACAAIAAAAAAAAAAADhoZGxyAAAAAGRobHJhbGlzYXBwbAAAAAAAAAAAF0NvcmUgTWVkaWEgRGF0YSBIYW5kbGVyAAAAJGRpbmYAAAAcZHJlZgAAAAAAAAABAAAADGFsaXMAAAABAAAA1HN0YmwAAABwc3RzZAAAAAAAAAABAAAAYG1lYngAAAAAAAAAAQAAAFBrZXlzAAAASAAAAAEAAAAwa2V5ZG1kdGFjb20uYXBwbGUucXVpY2t0aW1lLnN0aWxsLWltYWdlLXRpbWUAAAAQZHR5cAAAAAAAAABBAAAAGHN0dHMAAAAAAAAAAQAAAAEAAAABAAAAHHN0c2MAAAAAAAAAAQAAAAEAAAABAAAAAQAAABRzdHN6AAAAAAAAAAkAAAABAAAAFHN0Y28AAAAAAAAAAQABhl8=",
  ),
  (char) => char.charCodeAt(0),
);

const STILL_SAMPLE = Uint8Array.of(0x00, 0x00, 0x00, 0x09, 0x00, 0x00, 0x00, 0x01, 0xff);

/**
 * Generate a unique asset identifier for a Live Photo.
 * This UUID will be shared between the JPEG and MOV files.
 */
function createAssetIdentifier()         {
  return crypto.randomUUID().toUpperCase();
}

/**
 * Add Live Photo metadata to an H.264 MOV file.
 * Adds a content identifier and a still-image-time track.
 */
function addLivePhotoVideoMetadata(mov            , assetId        )             {
  validateAssetId(assetId);

  const atoms = parseTopLevelAtoms(mov);
  const moov = atoms.find((atom) => atom.type === "moov");
  if (!moov) {
    throw new Error("Encoded video is missing a movie header (moov atom).");
  }

  // The insertion keeps original chunk offsets valid only when media precedes moov.
  if (atoms[atoms.length - 1] !== moov || !atoms.some(a => a.type === "mdat" && a.offset < moov.offset) || atoms.some(a => a.type === "moof")) {
    throw new Error("Unsupported movie layout; expected unfragmented media before moov.");
  }
  const sampleOffset = moov.offset + 8;
  const sampleMdat = createAtom("mdat", STILL_SAMPLE);
  const trackId = getMaxTrackId(mov.subarray(moov.offset, moov.offset + moov.size)) + 1;
  const trak = createStillImageTimeTrack(trackId, sampleOffset);
  const meta = createContentIdentifierMeta(assetId);

  const moovBytes = mov.slice(moov.offset, moov.offset + moov.size);
  updateNextTrackId(moovBytes, trackId + 1);
  const grown = concat(moovBytes, trak, meta);
  const view = new DataView(grown.buffer);
  view.setUint32(0, grown.byteLength);

  return concat(
    mov.subarray(0, moov.offset),
    sampleMdat,
    grown,
    mov.subarray(moov.offset + moov.size),
  );
}

/**
 * Add Live Photo metadata to a JPEG file.
 * Embeds the asset identifier in the EXIF MakerNote.
 */
function addLivePhotoStillMetadata(jpeg            , assetId        )             {
  validateAssetId(assetId);

  if (jpeg.byteLength < 4 || jpeg[0] !== 0xff || jpeg[1] !== 0xd8) {
    throw new Error("Invalid JPEG file format.");
  }

  const { width, height } = extractJpegDimensions(jpeg);
  const exif = createExifSegment(assetId, width, height);
  const insertAt = findApp0End(jpeg);
  return concat(jpeg.subarray(0, insertAt), exif, jpeg.subarray(insertAt));
}

/**
 * Package a JPEG and MOV into a .livp file (ZIP format).
 * Uses stored (uncompressed) format for maximum compatibility.
 */
function packageLivp(jpeg            , mov            )             {
  return createStoredZip([
    { name: "IMG_0001.JPG", bytes: jpeg },
    { name: "IMG_0001.MOV", bytes: mov },
  ]);
}

function validateAssetId(assetId        )       {
  if (!/^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/.test(assetId)) {
    throw new Error("Invalid Live Photo asset identifier format.");
  }
}

function createStillImageTimeTrack(trackId        , sampleOffset        )             {
  const trak = STILL_IMAGE_TIME_TRAK.slice();
  const view = new DataView(trak.buffer);
  view.setUint32(28, trackId);
  view.setUint32(trak.byteLength - 4, sampleOffset);
  return trak;
}

function createContentIdentifierMeta(assetId        )             {
  const key = TEXT_ENCODER.encode("com.apple.quicktime.content.identifier");
  const hdlr = createAtom(
    "hdlr",
    concat(u32(0), u32(0), TEXT_ENCODER.encode("mdta"), new Uint8Array(12), u16(0)),
  );
  const keyEntry = concat(u32(8 + key.byteLength), TEXT_ENCODER.encode("mdta"), key);
  const keys = createAtom("keys", concat(u32(0), u32(1), keyEntry));
  const value = createAtom("data", concat(u32(1), u32(0), TEXT_ENCODER.encode(assetId)));
  const item = concat(u32(8 + value.byteLength), u32(1), value);
  const ilst = createAtom("ilst", item);
  return createAtom("meta", concat(hdlr, keys, ilst));
}

function createExifSegment(assetId        , width        , height        )             {
  const note = new Uint8Array(69);
  note.set(TEXT_ENCODER.encode("Apple iOS"), 0);
  note[11] = 1;
  note.set(TEXT_ENCODER.encode("MM"), 12);
  note[15] = 1;
  note[17] = 0x11;
  note[19] = 2;
  note[23] = 37;
  note[27] = 0x20;
  note.set(TEXT_ENCODER.encode(assetId), 32);

  const makerOffset = 0x50;
  const tiff = new Uint8Array(makerOffset + note.byteLength);
  const view = new DataView(tiff.buffer);
  tiff.set(TEXT_ENCODER.encode("MM"), 0);
  view.setUint16(2, 42);
  view.setUint32(4, 8);
  view.setUint16(8, 1);
  view.setUint16(10, 0x8769);
  view.setUint16(12, 4);
  view.setUint32(14, 1);
  view.setUint32(18, 26);
  view.setUint16(26, 4);
  writeExifEntry(view, 28, 0x927c, 7, note.byteLength, makerOffset);
  writeExifEntry(view, 40, 0xa001, 3, 1, 1 << 16);
  writeExifEntry(view, 52, 0xa002, 4, 1, width);
  writeExifEntry(view, 64, 0xa003, 4, 1, height);
  tiff.set(note, makerOffset);

  const payload = concat(TEXT_ENCODER.encode("Exif\0\0"), tiff);
  const segment = new Uint8Array(4 + payload.byteLength);
  const segmentView = new DataView(segment.buffer);
  segment[0] = 0xff;
  segment[1] = 0xe1;
  segmentView.setUint16(2, payload.byteLength + 2);
  segment.set(payload, 4);
  return segment;
}

function writeExifEntry(
  view          ,
  offset        ,
  tag        ,
  type        ,
  count        ,
  value        ,
)       {
  view.setUint16(offset, tag);
  view.setUint16(offset + 2, type);
  view.setUint32(offset + 4, count);
  view.setUint32(offset + 8, value);
}

function extractJpegDimensions(jpeg            )                                    {
  let offset = 2;
  while (offset + 9 < jpeg.byteLength) {
    if (jpeg[offset] !== 0xff) break;
    const marker = jpeg[offset + 1] ?? 0;
    if (marker === 0xc0 || marker === 0xc2) {
      const height = ((jpeg[offset + 5] ?? 0) << 8) | (jpeg[offset + 6] ?? 0);
      const width = ((jpeg[offset + 7] ?? 0) << 8) | (jpeg[offset + 8] ?? 0);
      if (width > 0 && height > 0) {
        return { width, height };
      }
    }
    if (marker === 0xda || marker === 0xd9) break;
    const length = ((jpeg[offset + 2] ?? 0) << 8) | (jpeg[offset + 3] ?? 0);
    if (length < 2) break;
    offset += 2 + length;
  }
  throw new Error("Could not extract JPEG dimensions.");
}

function findApp0End(jpeg            )         {
  if (jpeg[2] === 0xff && jpeg[3] === 0xe0) {
    const length = ((jpeg[4] ?? 0) << 8) | (jpeg[5] ?? 0);
    return 4 + length;
  }
  return 2;
}







function parseTopLevelAtoms(data            )         {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const atoms         = [];
  let offset = 0;

  while (offset + 8 <= data.byteLength) {
    let size = view.getUint32(offset);
    let header = 8;
    if (size === 1) {
      if (offset + 16 > data.byteLength) break;
      size = Number(view.getBigUint64(offset + 8));
      header = 16;
    }
    if (size < header || offset + size > data.byteLength) {
      throw new Error("Invalid QuickTime atom structure.");
    }
    atoms.push({
      type: decodeAtomType(data, offset + 4),
      offset,
      size,
    });
    offset += size;
  }
  return atoms;
}

function getMaxTrackId(moov            )         {
  const view = new DataView(moov.buffer, moov.byteOffset, moov.byteLength);
  let max = 0;

  for (let index = 0; index + 20 < moov.byteLength; index += 1) {
    if (
      moov[index] !== 0x74 ||
      moov[index + 1] !== 0x6b ||
      moov[index + 2] !== 0x68 ||
      moov[index + 3] !== 0x64
    ) {
      continue;
    }

    const version = moov[index + 4] ?? 0;
    const idOffset = version === 0 ? index + 16 : index + 24;
    if (idOffset + 4 > moov.byteLength) continue;
    max = Math.max(max, view.getUint32(idOffset));
  }
  return max;
}

function updateNextTrackId(moov            , nextId        )       {
  const view = new DataView(moov.buffer, moov.byteOffset, moov.byteLength);
  let offset = 8;

  while (offset + 8 <= moov.byteLength) {
    const size = view.getUint32(offset);
    if (size < 8 || offset + size > moov.byteLength) break;
    if (decodeAtomType(moov, offset + 4) === "mvhd") {
      const nextAt = offset + size - 4;
      view.setUint32(nextAt, Math.max(view.getUint32(nextAt), nextId));
      return;
    }
    offset += size;
  }
  throw new Error("Encoded video is missing a movie header (mvhd atom).");
}

function createAtom(type        , body            )             {
  const out = new Uint8Array(8 + body.byteLength);
  const view = new DataView(out.buffer);
  view.setUint32(0, out.byteLength);
  out.set(TEXT_ENCODER.encode(type), 4);
  out.set(body, 8);
  return out;
}

function u16(value        )             {
  const bytes = new Uint8Array(2);
  new DataView(bytes.buffer).setUint16(0, value);
  return bytes;
}

function u32(value        )             {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value);
  return bytes;
}

function decodeAtomType(data            , offset        )         {
  return String.fromCharCode(
    data[offset] ?? 0,
    data[offset + 1] ?? 0,
    data[offset + 2] ?? 0,
    data[offset + 3] ?? 0,
  );
}

function concat(...parts              )             {
  let size = 0;
  for (const part of parts) {
    size += part.byteLength;
  }
  const out = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}






function createStoredZip(entries            )             {
  const locals               = [];
  const centrals               = [];
  let offset = 0;

  for (const entry of entries) {
    const name = TEXT_ENCODER.encode(entry.name);
    const crc = crc32(entry.bytes);
    const local = new Uint8Array(30 + name.byteLength + entry.bytes.byteLength);
    const view = new DataView(local.buffer);
    view.setUint32(0, 0x04034b50, true);
    view.setUint16(4, 20, true);
    view.setUint16(8, 0, true);
    view.setUint32(14, crc, true);
    view.setUint32(18, entry.bytes.byteLength, true);
    view.setUint32(22, entry.bytes.byteLength, true);
    view.setUint16(26, name.byteLength, true);
    local.set(name, 30);
    local.set(entry.bytes, 30 + name.byteLength);
    locals.push(local);

    const central = new Uint8Array(46 + name.byteLength);
    const centralView = new DataView(central.buffer);
    centralView.setUint32(0, 0x02014b50, true);
    centralView.setUint16(4, 20, true);
    centralView.setUint16(6, 20, true);
    centralView.setUint32(16, crc, true);
    centralView.setUint32(20, entry.bytes.byteLength, true);
    centralView.setUint32(24, entry.bytes.byteLength, true);
    centralView.setUint16(28, name.byteLength, true);
    centralView.setUint32(42, offset, true);
    central.set(name, 46);
    centrals.push(central);
    offset += local.byteLength;
  }

  const centralSize = centrals.reduce((sum, part) => sum + part.byteLength, 0);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(8, entries.length, true);
  endView.setUint16(10, entries.length, true);
  endView.setUint32(12, centralSize, true);
  endView.setUint32(16, offset, true);
  return concat(...locals, ...centrals, end);
}

const CRC_TABLE = new Uint32Array(256);
for (let index = 0; index < 256; index += 1) {
  let crc = index;
  for (let bit = 0; bit < 8; bit += 1) {
    crc = (crc & 1) !== 0 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  }
  CRC_TABLE[index] = crc >>> 0;
}

function crc32(bytes            )         {
  let crc = 0xffffffff;
  for (let index = 0; index < bytes.byteLength; index += 1) {
    crc = (CRC_TABLE[(crc ^ (bytes[index] ?? 0)) & 0xff] ?? 0) ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

window.LivePhotoPackage={createAssetIdentifier,addLivePhotoStillMetadata,addLivePhotoVideoMetadata,packageLivp};
})();
