import crypto from "crypto";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";

export const WOODOS_COOKIE_NAME = "woodos_pin_auth";

export function getExpectedPin(): string {
  return (process.env.WOODOS_PIN || process.env.APP_PASSCODE || "2026").trim();
}

export function hashPin(pin: string): string {
  return crypto
    .createHash("sha256")
    .update(`woodos-salt-v1:${pin.trim()}`)
    .digest("hex");
}

export function verifyPinInput(pin: string): boolean {
  const expected = hashPin(getExpectedPin());
  const actual = hashPin(pin);
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(actual));
}

export async function isWoodOSServerAuthenticated(): Promise<boolean> {
  const store = await cookies();
  const token = store.get(WOODOS_COOKIE_NAME)?.value;
  if (!token) return false;
  const expected = hashPin(getExpectedPin());
  if (token.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected));
}

export function isWoodOSRequestAuthenticated(request: NextRequest): boolean {
  const expectedPin = getExpectedPin();
  const expectedHash = hashPin(expectedPin);

  const cookieToken = request.cookies.get(WOODOS_COOKIE_NAME)?.value;
  if (cookieToken && cookieToken.length === expectedHash.length) {
    if (crypto.timingSafeEqual(Buffer.from(cookieToken), Buffer.from(expectedHash))) {
      return true;
    }
  }

  const authHeader = request.headers.get("authorization");
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer === expectedPin || bearer === expectedHash) {
      return true;
    }
  }

  return false;
}
