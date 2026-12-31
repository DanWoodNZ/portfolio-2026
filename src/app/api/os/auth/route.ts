import { NextRequest, NextResponse } from "next/server";
import {
  WOODOS_COOKIE_NAME,
  hashPin,
  isWoodOSRequestAuthenticated,
  verifyPinInput,
} from "@/lib/woodos-auth";

export async function GET(request: NextRequest) {
  return NextResponse.json({
    authenticated: isWoodOSRequestAuthenticated(request),
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const pin = String(body?.pin || "").trim();

    if (!pin || !verifyPinInput(pin)) {
      return NextResponse.json({ error: "Incorrect PIN" }, { status: 401 });
    }

    const res = NextResponse.json({ authenticated: true });
    res.cookies.set(WOODOS_COOKIE_NAME, hashPin(pin), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 30, // 30 days
      path: "/",
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ authenticated: false });
  res.cookies.set(WOODOS_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 0,
    path: "/",
  });
  return res;
}
