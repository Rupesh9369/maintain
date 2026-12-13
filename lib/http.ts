import { cookies } from "next/headers";
import { AppError, userBySession } from "./auth.ts";

export const sessionUser = async () => userBySession((await cookies()).get("session")?.value);

export function fail(e: unknown) {
  if (e instanceof AppError) return Response.json({ error: e.message }, { status: e.status });
  if (e instanceof SyntaxError) return Response.json({ error: "Invalid JSON" }, { status: 400 });
  console.error(e);
  return Response.json({ error: "Something went wrong" }, { status: 500 });
}
