export enum UserRole {
  CREATOR = "CREATOR",
  MEMBER = "MEMBER",
}

export const CREATOR_USER_ID = "1f16a186-2691-4c7c-b083-c2c5d1611466";

/**
 * Resolves the authoritative role for a user.
 * Only the designated creator UUID can hold the CREATOR role;
 * every other account is strictly MEMBER.
 */
export function resolveUserRole(userId?: string | null): UserRole {
  if (userId === CREATOR_USER_ID) {
    return UserRole.CREATOR;
  }
  return UserRole.MEMBER;
}

export function isCreatorUser(userId?: string | null): boolean {
  return resolveUserRole(userId) === UserRole.CREATOR;
}
