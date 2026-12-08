import { NextResponse } from "next/server";

export async function GET() {
  const hasServerAnthropicKey = Boolean(
    process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_API_KEY.trim().length > 0
  );

  return NextResponse.json({
    ok: true,
    hasServerAnthropicKey,
    model: process.env.ANTHROPIC_MODEL || "claude-sonnet-4-6",
  });
}
