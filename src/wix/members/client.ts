// The members auth seam — reuses ../sdk so member identity and data identity match.
import type { IOAuthStrategy } from "@wix/sdk";
import { members } from "@wix/members";
import { wixAuth, wixModule } from "../sdk";

export const membersAuth: IOAuthStrategy | null = wixAuth();
export const AMBIENT_AUTH = membersAuth === null;
export const membersApi: typeof members = wixModule(members);
