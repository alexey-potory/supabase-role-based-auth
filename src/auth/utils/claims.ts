import type {PermissionKey, RoleKey} from "../types.ts";

export interface CustomJwtClaims {
    user_roles?: RoleKey[]
    user_permissions?: PermissionKey[]
}