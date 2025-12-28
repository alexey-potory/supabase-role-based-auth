import type {RoleKey, PermissionKey} from '../types.ts'
import type {PolicyContext} from './policyContext.ts'

export type RequireRoles =
    | { type: 'role:any'; roles: RoleKey[] }
    | { type: 'role:all'; roles: RoleKey[] }

export type RequirePermissions =
    | { type: 'permission:any'; permissions: PermissionKey[] }
    | { type: 'permission:all'; permissions: PermissionKey[] }

export type RequireAuth = { type: 'auth' }

export type RequirePredicate = {
    type: 'predicate'
    evaluate: (ctx: PolicyContext) => boolean
}

export type PolicyRule =
    | RequireAuth
    | RequireRoles
    | RequirePermissions
    | RequirePredicate

export interface Policy {
    rules: PolicyRule[]
}