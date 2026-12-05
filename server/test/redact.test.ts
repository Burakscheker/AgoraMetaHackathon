import assert from "node:assert/strict";
import { test } from "node:test";
import { isValidIban, isValidTcKimlik, redact } from "../lib/privacy/redact.ts";

test("e-mail addresses", () => {
  assert.equal(redact("yaz: ali.veli@example.com lütfen"), "yaz: [e-posta] lütfen");
});

test("T.C. kimlik only with a valid checksum", () => {
  assert.equal(isValidTcKimlik("10000000146"), true);
  assert.equal(isValidTcKimlik("10000000147"), false);
  assert.equal(isValidTcKimlik("01234567890"), false);
  assert.equal(redact("TC: 10000000146"), "TC: [TC kimlik]");
  assert.equal(redact("kod 10000000147"), "kod 10000000147");
});

test("phone numbers in the usual Turkish formats", () => {
  for (const phone of ["0532 123 45 67", "+90 532 123 45 67", "05321234567", "5321234567", "(0212) 555 12 34", "0532-123-45-67"]) {
    assert.equal(redact(`ara ${phone} bugün`), "ara [telefon] bugün", phone);
  }
});

test("IBAN with a valid check, grouped or not", () => {
  assert.equal(isValidIban("TR33 0006 1005 1978 6457 8413 26"), true);
  assert.equal(isValidIban("TR33 0006 1005 1978 6457 8413 27"), false);
  assert.equal(redact("IBAN: TR33 0006 1005 1978 6457 8413 26."), "IBAN: [IBAN].");
  assert.equal(redact("DE89370400440532013000 hesabı"), "[IBAN] hesabı");
});

test("the numbers of a health note stay", () => {
  const note = "Dün 23:30'da yattım, 7:15'te kalktım. 10000 adım, 2000 ml su, 3 sigara, 1.5 bira. Tarih 2026-12-05, kilo 85,4.";
  assert.equal(redact(note), note);
});

test("names as whole words, Turkish case rules", () => {
  assert.equal(
    redact("Bugün İsmail ile yürüdük, ismail'in köpeği de geldi", { names: ["İsmail"] }),
    "Bugün [isim] ile yürüdük, [isim]'in köpeği de geldi",
  );
  assert.equal(redact("Işıl ve IŞIL", { names: ["ışıl"] }), "[isim] ve [isim]");
  assert.equal(redact("Aliye geldi", { names: ["Ali"] }), "Aliye geldi");
  assert.equal(redact("Ayşe Nur aradı", { names: ["ayşe nur"] }), "[isim] aradı");
});
