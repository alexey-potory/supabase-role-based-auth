import {useAuthStore} from './useAuthStore.ts'
import {signInWithEmail, signOut} from '../services/authService.ts'
import type {PermissionKey, RoleKey} from "../types.ts";

export function useAuth() {
    const {
        user,
        session,
        roles,
        permissions,
        initialized
    } = useAuthStore()

    return {
        user,
        session,
        roles,
        permissions,
        initialized,

        isAuthenticated: !!user,

        hasRole: (role: RoleKey) => roles.includes(role),
        hasPermission: (permission: PermissionKey) =>
            permissions.includes(permission),

        signIn: signInWithEmail,
        signOut,
    }
}