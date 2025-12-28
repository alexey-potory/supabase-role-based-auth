import type {PermissionKey, RoleKey} from "../types.ts";

export interface PolicyContext {
    isAuthenticated: boolean
    roles: RoleKey[]
    permissions: PermissionKey[]
}