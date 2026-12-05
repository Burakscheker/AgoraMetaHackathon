import assert from "node:assert/strict";
import { test } from "node:test";
import { isJpeg, stripJpegMetadata } from "../lib/media/jpeg.ts";

const bytes = (s: string) => [...Buffer.from(s, "latin1")];
/** A header segment: FF, marker, 2-byte length (counting itself), payload. */
const seg = (marker: number, payload: number[] | string) => {
  const data = typeof payload === "string" ? bytes(payload) : payload;
  const length = data.length + 2;
  return [0xff, marker, length >> 8, length & 0xff, ...data];
};

const SOI = [0xff, 0xd8];
const EOI = [0xff, 0xd9];
const jfif = seg(0xe0, "JFIF\0\x01\x01\0\0\x01\0\x01\0\0");
const exif = seg(0xe1, "Exif\0\0GPS 41.0082N 28.9784E iPhone");
const xmp = seg(0xe1, "http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>secret</x:xmpmeta>");
const icc = seg(0xe2, "ICC_PROFILE\0\x01\x01profile");
const mpf = seg(0xe2, "MPF\0hidden");
const iptc = seg(0xed, "Photoshop 3.0\0IPTC owner");
const comment = seg(0xfe, "taken by someone");
const dqt = seg(0xdb, [0, ...Array(64).fill(1)]);
const sof = seg(0xc0, [8, 0, 16, 0, 16, 1, 1, 0x11, 0]);
// Scan header, then entropy-coded data with a stuffed FF 00 and a restart marker.
const scan = [0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0, 0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd0, 0x78];
const trailer = bytes("Exif hidden second image");

const file = Uint8Array.from([...SOI, ...jfif, ...exif, ...xmp, ...icc, ...mpf, ...iptc, ...comment, ...dqt, ...sof, ...scan, ...EOI, ...trailer]);
const latin1 = (b: Uint8Array) => Buffer.from(b).toString("latin1");

test("metadata goes, image data stays byte for byte", () => {
  const out = stripJpegMetadata(file);
  assert.deepEqual([...out], [...SOI, ...jfif, ...icc, ...dqt, ...sof, ...scan, ...EOI]);
  for (const secret of ["Exif", "GPS", "xmpmeta", "IPTC", "someone", "MPF", "hidden"]) {
    assert.ok(!latin1(out).includes(secret), secret);
  }
});

test("fill bytes before a marker are tolerated", () => {
  const padded = Uint8Array.from([...SOI, 0xff, ...dqt, ...sof, ...scan, ...EOI]);
  assert.deepEqual([...stripJpegMetadata(padded)], [...SOI, ...dqt, ...sof, ...scan, ...EOI]);
});

test("non-JPEG and broken files are refused", () => {
  assert.equal(isJpeg(Uint8Array.from([0x89, 0x50, 0x4e, 0x47])), false);
  assert.throws(() => stripJpegMetadata(Uint8Array.from(bytes("not a jpeg at all"))));
  assert.throws(() => stripJpegMetadata(file.subarray(0, 30)), /truncated|length|marker|image/);
  assert.throws(() => stripJpegMetadata(Uint8Array.from([...SOI, ...dqt, ...scan])), /end of image/);
});
