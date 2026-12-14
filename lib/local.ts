// On your own computer there is nothing to log in to: the app opens as its owner.
import { randomBytes } from "node:crypto";
import { signup } from "./auth.ts";
import { get } from "./db.ts";

/**
 * Login is asked unless a launcher that listens on 127.0.0.1 only says otherwise, so a server started
 * some other way (by hand, hosted, behind a proxy, on the network) never signs a visitor in as the owner.
 */
export const loginNeeded = () => process.env.MAINTAIN_LOCAL !== "1" || !!(process.env.LAN || process.env.APP_HOSTS || process.env.REQUIRE_LOGIN);

/** The computer's owner (the first account). On the very first start onboarding then asks for a workspace. */
export function localOwner(): number {
  const first = get<{ id: number | null }>("SELECT min(id) id FROM users")!.id;
  if (first) return first;
  const id = signup("me@maintain.local", randomBytes(24).toString("hex"), "Me");
  return id;
}
