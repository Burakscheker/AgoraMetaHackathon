import assert from "node:assert/strict";
import { test } from "node:test";
import { isValidIban, isValidTcKimlik, redact } from "../lib/privacy/redact.ts";

test("email addresses", () => {
  assert.equal(redact("write to ali.veli@example.com please"), "write to [email] please");
});

test("Turkish national ID only with a valid checksum", () => {
  assert.equal(isValidTcKimlik("10000000146"), true);
  assert.equal(isValidTcKimlik("10000000147"), false);
  assert.equal(isValidTcKimlik("01234567890"), false);
  assert.equal(redact("ID: 10000000146"), "ID: [national ID]");
  assert.equal(redact("code 10000000147"), "code 10000000147");
});

test("phone numbers in the usual Turkish formats", () => {
  for (const phone of ["0532 123 45 67", "+90 532 123 45 67", "05321234567", "5321234567", "(0212) 555 12 34", "0532-123-45-67"]) {
    assert.equal(redact(`call ${phone} today`), "call [phone] today", phone);
  }
});

test("IBAN with a valid check, grouped or not", () => {
  assert.equal(isValidIban("TR33 0006 1005 1978 6457 8413 26"), true);
  assert.equal(isValidIban("TR33 0006 1005 1978 6457 8413 27"), false);
  assert.equal(redact("IBAN: TR33 0006 1005 1978 6457 8413 26."), "IBAN: [IBAN].");
  assert.equal(redact("DE89370400440532013000 account"), "[IBAN] account");
});

test("the numbers of a health note stay", () => {
  const note = "Went to bed at 23:30, got up at 7:15. 10000 steps, 2000 ml water, 3 cigarettes, 1.5 beers. Date 2026-12-05, weight 85.4.";
  assert.equal(redact(note), note);
  const turkish = "Dün 23:30'da yattım, 7:15'te kalktım. 10000 adım, 2000 ml su, 3 sigara, 1.5 bira. Tarih 2026-12-05, kilo 85,4.";
  assert.equal(redact(turkish), turkish);
});

test("names as whole words, ignoring case, Turkish I/ı and İ/i included", () => {
  assert.equal(
    redact("Walked with İsmail today, ismail's dog came too", { names: ["İsmail"] }),
    "Walked with [name] today, [name]'s dog came too",
  );
  assert.equal(redact("Işıl and IŞIL", { names: ["ışıl"] }), "[name] and [name]");
  assert.equal(redact("Aliye came", { names: ["Ali"] }), "Aliye came");
  assert.equal(redact("Ayşe Nur called", { names: ["ayşe nur"] }), "[name] called");
  assert.equal(redact("Met EMMA and emma", { names: ["Emma"] }), "Met [name] and [name]");
});
