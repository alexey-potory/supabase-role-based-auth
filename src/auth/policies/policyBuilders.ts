import type {PermissionKey, RoleKey} from '../types.ts'
import type {
    Policy,
    RequirePermissions,
    RequireRoles,
    RequireAuth,
    RequirePredicate,
} from './policy.ts'
import type {PolicyContext} from './policyContext.ts'

export const auth = (): RequireAuth => ({ type: 'auth' })

export const roleAny = (...roles: RoleKey[]): RequireRoles => ({
    type: 'role:any',
    roles,
})

export const roleAll = (...roles: RoleKey[]): RequireRoles => ({
    type: 'role:all',
    roles,
})

export const permissionAny = (
    ...permissions: PermissionKey[]
): RequirePermissions => ({
    type: 'permission:any',
    permissions,
})

export const permissionAll = (
    ...permissions: PermissionKey[]
): RequirePermissions => ({
    type: 'permission:all',
    permissions,
})

export const predicate = (
    evaluate: (ctx: PolicyContext) => boolean
): RequirePredicate => ({
    type: 'predicate',
    evaluate,
})

export const policy = (...rules: Policy['rules']): Policy => ({
    rules,
})
