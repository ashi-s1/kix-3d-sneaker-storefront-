// Member rules and DTO mapping — shared between browser reads and server endpoints.
import type { CurrentMember } from "./types";

export type Raw = Record<string, any>;
export type ImgSrc = (value: any, width: number, height: number) => string;

export const MEMBER_FIELDSETS = ["FULL"] as const;

export const memberId = (raw: Raw | undefined): string => raw?._id ?? raw?.id ?? "";

/** Map raw Wix member payload into a display-ready CurrentMember DTO. */
export function toCurrentMember(raw: Raw, imgSrc: ImgSrc): CurrentMember {
  const nickname: string = raw.profile?.nickname ?? "";
  const firstName: string = raw.contact?.firstName ?? "";
  const lastName: string = raw.contact?.lastName ?? "";
  const loginEmail: string = raw.loginEmail ?? "";
  const fullName = [firstName, lastName].filter(Boolean).join(" ");
  const created = raw._createdDate ?? raw.createdDate;
  return {
    id: memberId(raw),
    loginEmail,
    displayName: nickname || fullName || loginEmail.split("@")[0] || "Member",
    firstName,
    lastName,
    nickname,
    photoUrl: imgSrc(raw.profile?.photo, 200, 200),
    contactId: raw.contactId ?? "",
    memberSince: created ? new Date(created).toISOString().slice(0, 10) : "",
  };
}
