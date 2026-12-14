import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_PAYMENT_HOSTS, parsePaymentHosts, paymentDestination, safePaymentUrl } from "./paymentUrl.js";

const VNPAY = "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?vnp_Amount=100&vnp_TxnRef=ABC";

test("accepts https URLs on the default VNPay hosts", () => {
  assert.equal(safePaymentUrl(VNPAY), VNPAY);
  assert.equal(safePaymentUrl("https://pay.vnpay.vn/vpcpay.html?x=1"), "https://pay.vnpay.vn/vpcpay.html?x=1");
});

test("refuses other schemes, hosts, look-alikes, credentials and ports", () => {
  for (const bad of [
    "http://sandbox.vnpayment.vn/paymentv2/vpcpay.html",
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "//sandbox.vnpayment.vn/x",
    "/paymentv2/vpcpay.html",
    "https://evil.example/paymentv2/vpcpay.html",
    "https://sandbox.vnpayment.vn.evil.example/x",
    "https://evil.sandbox.vnpayment.vn/x",
    "https://user:pw@sandbox.vnpayment.vn/x",
    "https://sandbox.vnpayment.vn:8443/x",
    "",
    null,
    undefined,
    42,
  ]) {
    assert.equal(safePaymentUrl(bad), null, String(bad));
  }
});

test("VITE_PAYMENT_HOSTS parsing: trimmed, lower-cased; empty falls back to the defaults", () => {
  assert.deepEqual(parsePaymentHosts(" Pay.Example.com , ,"), ["pay.example.com"]);
  assert.deepEqual(parsePaymentHosts(""), DEFAULT_PAYMENT_HOSTS.split(","));
  assert.deepEqual(parsePaymentHosts(undefined), ["sandbox.vnpayment.vn", "sandbox.vnpaytest.vn", "pay.vnpay.vn"]);
  assert.equal(safePaymentUrl("https://sandbox.vnpaytest.vn/paymentv2/vpcpay.html?vnp_TxnRef=A"), "https://sandbox.vnpaytest.vn/paymentv2/vpcpay.html?vnp_TxnRef=A");
  assert.equal(safePaymentUrl("https://pay.example.com/x", parsePaymentHosts("pay.example.com")), "https://pay.example.com/x");
  assert.equal(safePaymentUrl(VNPAY, parsePaymentHosts("pay.example.com")), null);
});

test("paymentDestination: QR page for SEPAY, checked gateway URL otherwise", () => {
  const hosts = parsePaymentHosts("");
  assert.deepEqual(paymentDestination({ paymentMethod: "SEPAY", orderCode: "261214ABC", paymentUrl: null }, hosts), {
    route: "/payment/qr/261214ABC",
  });
  assert.equal(paymentDestination({ paymentMethod: "SEPAY", orderCode: "../../evil" }, hosts), null);
  assert.deepEqual(paymentDestination({ paymentMethod: "VNPAY", orderCode: "A", paymentUrl: VNPAY }, hosts), { url: VNPAY });
  assert.equal(paymentDestination({ paymentMethod: "VNPAY", paymentUrl: "https://evil.example/" }, hosts), null);
  assert.equal(paymentDestination(undefined, hosts), null);
});
