import {createContext, useEffect} from 'react'
import {useAuthStore} from '../hooks/useAuthStore.ts'
import {decodeCustomClaims} from '../utils/decodeCustomClaims.ts'
import {supabase} from "../../supabase.ts";
import type {Session} from "@supabase/supabase-js";
import * as React from "react";

const AuthContext = createContext<null>(null)

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({children}) => {
    const {setAuth, setClaims, clearAuth} = useAuthStore()

    function handleSession(session: Session) {
        setAuth(session)

        const {user_roles, user_permissions} = decodeCustomClaims(
            session.access_token
        )

        setClaims(user_roles ?? [], user_permissions ?? [])
    }

    useEffect(() => {
        supabase.auth.getSession().then(({ data }) => {
            if (data.session) {
                handleSession(data.session)
            } else {
                clearAuth()
            }
        })

        const {data: listener} = supabase.auth.onAuthStateChange(
            (_event, session) => {
                if (session) handleSession(session)
                else clearAuth()
            }
        )

        return () => listener.subscription.unsubscribe()
    }, [])

    return <AuthContext.Provider value={null}>{children}</AuthContext.Provider>
}
