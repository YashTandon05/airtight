import { afterEach, expect, test, vi } from "vitest";
import { readNetwork } from "./guest.ts";

afterEach(() => void vi.unstubAllEnvs());

const network = (address: string, forwarded = address) => readNetwork(new Headers({
  "x-vercel-forwarded-for": address,
  "x-forwarded-for": forwarded,
  "x-real-ip": forwarded,
}));

test("outside Vercel, visitors cannot give themselves another limit with forwarding headers", () => {
  vi.stubEnv("VERCEL_REGION", undefined);
  expect(network("203.0.113.5")).toBe(readNetwork(new Headers()));
  expect(network("198.51.100.2")).toBe(network("203.0.113.5"));
});

test("on Vercel only a single address from the platform gets its own limit", () => {
  vi.stubEnv("VERCEL_REGION", "cle1");
  const unknown = readNetwork(new Headers());
  for (const bad of ["", "invalid", "203.0.113.5:8080", "203.0.113.5, 198.51.100.2", "fe80::1%eth0"]) {
    expect(network(bad, "203.0.113.5")).toBe(unknown);
  }
  const first = network("203.0.113.5");
  expect(first).not.toBe(unknown);
  expect(network("203.0.113.5", "198.51.100.2")).toBe(first);
  expect(network("198.51.100.2")).not.toBe(first);
  expect(first).not.toContain("203.0.113.5");
});

test("changing IPv6 suffixes and compressing different words cannot split one /64 across limits", () => {
  vi.stubEnv("VERCEL_REGION", "cle1");
  const home = network("2001:db8::1234:1");
  expect(home).not.toBe(readNetwork(new Headers()));
  expect(network("2001:0DB8:0:0000:1:2:3:4")).toBe(home);
  expect(network("2001:db8:0:0:abcd::")).toBe(home);
  expect(network("2001:db8:0:1::")).not.toBe(home);
  expect(network("::abcd:0:1:2:3:4")).toBe(network("0:0:abcd::1"));
});

test("IPv4 and its mapped IPv6 forms use one limit", () => {
  vi.stubEnv("VERCEL_REGION", "cle1");
  const home = network("203.0.113.5");
  expect(network("::ffff:203.0.113.5")).toBe(home);
  expect(network("0:0:0:0:0:FFFF:CB00:7105")).toBe(home);
  expect(network("::ffff:203.0.113.6")).not.toBe(home);
});
