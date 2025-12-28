export const Roles = {
    ADMIN: 'admin',
    MODERATOR: 'moderator',
    VIEWER: 'viewer'
} as const;

export const Permissions = {
    POSTS: {
        CREATE: 'posts:create',
        READ: 'posts:read',
        UPDATE: 'posts:update',
        DELETE: 'posts:delete'
    },
    USERS: {
        CREATE: 'users:create',
        READ: 'users:read',
        UPDATE: 'users:update',
        DELETE: 'users:delete'
    }
} as const;

type ExtractPermissionValues<T> = T extends object
    ? { [K in keyof T]: ExtractPermissionValues<T[K]> }[keyof T]
    : T;

export type RoleKey = typeof Roles[keyof typeof Roles];
export type PermissionKey = ExtractPermissionValues<typeof Permissions>;