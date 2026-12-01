/**
 * Security TDD Specification Runner for Firestore Rules
 * Verifies the "Dirty Dozen" adversarial payloads are rejected (PERMISSION_DENIED)
 * against the deployed / emulator Firestore security ruleset.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Shadow Field Injection on User Create',
    operation: 'create',
    path: '/users/user_1',
    auth: { uid: 'user_1', email: 'u1@example.com', email_verified: true },
    payload: {
      uid: 'user_1',
      displayName: 'Budi',
      profession: 'Arsitek',
      email: 'u1@example.com',
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Identity Spoofing on User Create',
    operation: 'create',
    path: '/users/user_2',
    auth: { uid: 'user_1', email: 'u1@example.com', email_verified: true },
    payload: {
      uid: 'user_2',
      displayName: 'Spoof',
      profession: 'Arsitek',
      email: 'u2@example.com',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified Email Write Attempt',
    operation: 'create',
    path: '/users/user_1',
    auth: { uid: 'user_1', email: 'u1@example.com', email_verified: false },
    payload: {
      uid: 'user_1',
      displayName: 'Unverified',
      profession: 'Arsitek',
      email: 'u1@example.com',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'PII Cross-User Read Attempt',
    operation: 'get',
    path: '/users/user_1',
    auth: { uid: 'user_2', email: 'u2@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Blanket User Collection List Attempt',
    operation: 'list',
    path: '/users',
    auth: { uid: 'user_1', email: 'u1@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Immutable Email / CreatedAt Mutation on User Update',
    operation: 'update',
    path: '/users/user_1',
    auth: { uid: 'user_1', email: 'u1@example.com', email_verified: true },
    payload: {
      email: 'hijacked@example.com',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Client Timestamp Forgery on Create',
    operation: 'create',
    path: '/users/user_1',
    auth: { uid: 'user_1', email: 'u1@example.com', email_verified: true },
    payload: {
      uid: 'user_1',
      displayName: 'Budi',
      profession: 'Arsitek',
      email: 'u1@example.com',
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Orphan Snapshot Creation Without Parent User Doc',
    operation: 'create',
    path: '/users/ghost_user/snapshots/snap_1',
    auth: { uid: 'ghost_user', email: 'ghost@example.com', email_verified: true },
    payload: {
      userId: 'ghost_user',
      calcType: 'OTTV',
      summary: 'OTTV 24.5 W/m²',
      detail: 'Semarang · WWR 30%',
      displayTime: '23/11 10:00',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Resource Poisoning Oversized Detail & Invalid Enum',
    operation: 'create',
    path: '/users/user_1/snapshots/snap_2',
    auth: { uid: 'user_1', email: 'u1@example.com', email_verified: true },
    payload: {
      userId: 'user_1',
      calcType: 'INVALID',
      summary: 'OTTV',
      detail: 'x'.repeat(500),
      displayTime: '23/11 10:00',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Path Variable ID Poisoning',
    operation: 'create',
    path: '/users/user_1/snapshots/bad$id!with*symbols',
    auth: { uid: 'user_1', email: 'u1@example.com', email_verified: true },
    payload: {
      userId: 'user_1',
      calcType: 'OTTV',
      summary: 'OTTV 24.5 W/m²',
      detail: 'Semarang',
      displayTime: '23/11 10:00',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Unverified Admin Email Spoofing on Site Settings',
    operation: 'update',
    path: '/siteSettings/profile',
    auth: { uid: 'spoof_uid', email: 'jimmyjuan0305@gmail.com', email_verified: false },
    payload: {
      brand: 'Hacked Brand',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Self-Assigned Admin Privilege Escalation',
    operation: 'create',
    path: '/admins/user_1',
    auth: { uid: 'user_1', email: 'u1@example.com', email_verified: true },
    payload: {
      grantedAt: '2026-11-23T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
];
