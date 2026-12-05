/** JPEG files start with SOI (FF D8) followed by another marker. */
export function isJpeg(b: Uint8Array): boolean {
  return b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
}

const ascii = (b: Uint8Array, start: number, length: number) => String.fromCharCode(...b.subarray(start, start + length));

/**
 * Header segments that may stay: JFIF (APP0), the ICC colour profile (APP2) and Adobe's colour
 * transform flag (APP14). Every other APPn segment and every comment is dropped: EXIF with GPS,
 * camera and time, XMP, IPTC, maker notes, embedded thumbnails and multi-picture data.
 */
function keepSegment(marker: number, b: Uint8Array, dataStart: number): boolean {
  if (marker === 0xfe) return false; // COM
  if (marker < 0xe0 || marker > 0xef) return true; // tables and frame headers
  if (marker === 0xe0) return ascii(b, dataStart, 5) === "JFIF\0";
  if (marker === 0xe2) return ascii(b, dataStart, 12) === "ICC_PROFILE\0";
  if (marker === 0xee) return ascii(b, dataStart, 5) === "Adobe";
  return false;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

/**
 * A copy of the JPEG without metadata. The image data is copied byte for byte, so nothing is
 * re-encoded. Anything after the end-of-image marker (for example a second, hidden picture) is
 * dropped. Throws on a file that is not a well-formed JPEG.
 */
export function stripJpegMetadata(input: Uint8Array): Uint8Array {
  if (!isJpeg(input)) throw new Error("Not a JPEG file.");
  const out: Uint8Array[] = [input.subarray(0, 2)];
  let pos = 2;
  while (pos < input.length) {
    if (input[pos] !== 0xff) throw new Error("Corrupt JPEG: expected a marker.");
    while (pos < input.length && input[pos] === 0xff) pos++; // fill bytes
    if (pos >= input.length) break;
    const marker = input[pos++];

    if (marker === 0xda) {
      // Start of scan: entropy-coded data follows. In it, FF is always followed by 00 or a
      // restart marker, so the first FF D9 is the end of the image.
      let end = pos;
      while (end + 1 < input.length && !(input[end] === 0xff && input[end + 1] === 0xd9)) end++;
      if (end + 1 >= input.length) throw new Error("Corrupt JPEG: no end of image.");
      out.push(Uint8Array.of(0xff, 0xda), input.subarray(pos, end + 2));
      return concat(out);
    }
    if (marker === 0xd9) break;
    if (marker === 0x00) throw new Error("Corrupt JPEG: stray data in the header.");
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      out.push(Uint8Array.of(0xff, marker));
      continue;
    }

    if (pos + 2 > input.length) throw new Error("Corrupt JPEG: truncated segment.");
    const length = (input[pos] << 8) | input[pos + 1];
    if (length < 2 || pos + length > input.length) throw new Error("Corrupt JPEG: bad segment length.");
    if (keepSegment(marker, input, pos + 2)) out.push(Uint8Array.of(0xff, marker), input.subarray(pos, pos + length));
    pos += length;
  }
  throw new Error("Corrupt JPEG: no image data.");
}
