// Members DTOs — plain serializable shapes consumed by hooks, components, and pages.

/** The logged-in member as the header and account surfaces need it. */
export interface CurrentMember {
  id: string;
  /** Email the member logs in with ("" when the fieldset hides it). */
  loginEmail: string;
  /** Best display name: nickname -> "first last" -> login email local part -> "Member". */
  displayName: string;
  firstName: string;
  lastName: string;
  nickname: string;
  /** Resolved https URL ("" when the member has no photo). */
  photoUrl: string;
  /** Contact-list id — the key for member-owned CMS/content lookups. */
  contactId: string;
  /** "YYYY-MM-DD" the membership was created ("" when unknown). */
  memberSince: string;
}
