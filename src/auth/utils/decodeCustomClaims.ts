import {jwtDecode} from "jwt-decode";
import type {CustomJwtClaims} from "./claims.ts";

export function decodeCustomClaims(accessToken: string): CustomJwtClaims {
    const decoded = jwtDecode<CustomJwtClaims>(accessToken)

    return {
        user_roles: decoded.user_roles ?? [],
        user_permissions: decoded.user_permissions ?? [],
    }
}