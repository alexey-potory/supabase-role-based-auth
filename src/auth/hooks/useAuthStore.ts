import {create} from 'zustand'
import {devtools} from 'zustand/middleware'
import type {User, Session} from '@supabase/supabase-js'
import type {PermissionKey, RoleKey} from "../types.ts";

interface AuthState {
    user: User | null
    session: Session | null
    roles: RoleKey[]
    permissions: PermissionKey[]

    initialized: boolean
}

interface AuthActions {
    setAuth: (session: Session | null) => void
    setClaims: (roles: RoleKey[], permissions: PermissionKey[]) => void
    clearAuth: () => void
}

type AuthStore = AuthState & AuthActions

export const useAuthStore = create<AuthStore>()(
    devtools(
        (set) => ({
            user: null,
            session: null,
            roles: [],
            permissions: [],
            initialized: false,

            setAuth: (session) =>
                set(
                    {
                        session,
                        user: session?.user ?? null,
                        initialized: true,
                    },
                    false,
                    'auth/setAuth'
                ),

            setClaims: (roles, permissions) =>
                set(
                    {
                        roles,
                        permissions,
                    },
                    false,
                    'auth/setClaims'
                ),

            clearAuth: () =>
                set(
                    {
                        user: null,
                        session: null,
                        roles: [],
                        permissions: [],
                        initialized: true,
                    },
                    false,
                    'auth/clearAuth'
                ),
        }),
        {
            name: 'AuthStore'
        }
    )
)
