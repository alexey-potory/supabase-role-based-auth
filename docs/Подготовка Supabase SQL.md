Данный материал описывает настройку схемы управления пользователями, ролями и разрешениями в Supabase (PostgreSQL). В результате вы получите:

- отдельную схему `user_management`;
- таблицу идентики пользователей;
- модель ролей и разрешений (RBAC);
- политики Row Level Security (RLS);
- вспомогательные функции для проверки ролей и прав;
- кастомный JWT-хук для проброса ролей и разрешений в токен.

---

## 1. Подготовка схемы

Создадим отдельную схему для менеджмента пользователей и выдадим полные права сервисному пользователю Supabase `supabase_auth_admin`.

```SQL
CREATE SCHEMA IF NOT EXISTS user_management;
GRANT ALL ON SCHEMA user_management TO supabase_auth_admin;

ALTER DEFAULT PRIVILEGES IN SCHEMA user_management 
GRANT ALL PRIVILEGES ON TABLES TO supabase_auth_admin;

ALTER DEFAULT PRIVILEGES IN SCHEMA user_management 
GRANT ALL PRIVILEGES ON SEQUENCES TO supabase_auth_admin;

ALTER DEFAULT PRIVILEGES IN SCHEMA user_management 
GRANT ALL PRIVILEGES ON FUNCTIONS TO supabase_auth_admin;

ALTER DEFAULT PRIVILEGES IN SCHEMA user_management 
GRANT ALL PRIVILEGES ON TYPES TO supabase_auth_admin;
```

---

## 2. Права для обычных пользователей

Разрешаем использование схемы и базовые операции чтения/записи для `public` (анонимных и авторизованных пользователей). Управление доступом будет ограничено через RLS.

```sql
GRANT USAGE ON SCHEMA user_management TO public;

GRANT SELECT, INSERT, UPDATE, DELETE 
ON ALL TABLES IN SCHEMA user_management 
TO public;

GRANT USAGE, SELECT 
ON ALL SEQUENCES IN SCHEMA user_management 
TO public;

GRANT EXECUTE 
ON ALL FUNCTIONS IN SCHEMA user_management 
TO public;

ALTER DEFAULT PRIVILEGES IN SCHEMA user_management 
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES 
TO public;

ALTER DEFAULT PRIVILEGES IN SCHEMA user_management 
GRANT USAGE, SELECT ON SEQUENCES 
TO public;

ALTER DEFAULT PRIVILEGES IN SCHEMA user_management 
GRANT EXECUTE ON FUNCTIONS 
TO public;
```

---

## 3. Таблица идентики пользователей

Создаём таблицу идентики пользователя и триггер, который автоматически добавляет запись при создании пользователя в `auth.users`.

```sql
SET search_path TO user_management;

CREATE TABLE IF NOT EXISTS user_identities (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    picture TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION create_user_identity()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO user_identities (id, name)
    VALUES (NEW.id, NEW.email);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION user_management.create_user_identity();
    
SET search_path TO public;
```

---

## 4. Роли и разрешения (RBAC)

Модель поддерживает:

- роли (`roles`);
- разрешения (`permissions`);
- привязку ролей к пользователям;
- привязку разрешений к ролям;
- прямые разрешения пользователей.

```sql
SET search_path TO user_management;

CREATE TABLE roles (
    id SERIAL PRIMARY KEY,
    key TEXT NOT NULL UNIQUE,
    name TEXT
);

CREATE TABLE permissions (
    id SERIAL PRIMARY KEY,
    key TEXT NOT NULL UNIQUE,
    name TEXT
);

CREATE TABLE user_roles (
    user_id UUID NOT NULL,
    role_id INTEGER NOT NULL,
    PRIMARY KEY (user_id, role_id),
    FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
    FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
);

CREATE TABLE role_permissions (
    role_id INTEGER NOT NULL,
    permission_id INTEGER NOT NULL,
    PRIMARY KEY (role_id, permission_id),
    FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
    FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
);

CREATE TABLE user_permissions (
    user_id UUID NOT NULL,
    permission_id INTEGER NOT NULL,
    PRIMARY KEY (user_id, permission_id),
    FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
    FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
);

CREATE INDEX idx_user_roles_user_id ON user_roles(user_id);
CREATE INDEX idx_user_roles_role_id ON user_roles(role_id);
CREATE INDEX idx_role_permissions_role_id ON role_permissions(role_id);
CREATE INDEX idx_role_permissions_permission_id ON role_permissions(permission_id);
CREATE INDEX idx_user_permissions_user_id ON user_permissions(user_id);
CREATE INDEX idx_user_permissions_permission_id ON user_permissions(permission_id);
```

---

## 5. Политики Row Level Security

Политики обеспечивают:

- публичное чтение справочников ролей и разрешений;
- доступ пользователя только к своим ролям и правам;
- полный доступ сервисного пользователя Supabase.

_(Раздел содержит только SELECT-политики — управление данными предполагается через серверную логику.)_

```sql
ALTER TABLE user_identities ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view identities" ON user_identities
    FOR SELECT USING (true);
    
CREATE POLICY "Supabase auth can view identities" ON user_identities
    FOR SELECT TO supabase_auth_admin USING (true);

ALTER TABLE roles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view roles" ON roles
    FOR SELECT USING (true);
    
CREATE POLICY "Supabase auth can view roles" ON roles
    FOR SELECT TO supabase_auth_admin USING (true);

ALTER TABLE permissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view permissions" ON permissions
    FOR SELECT USING (true);
    
CREATE POLICY "Supabase auth can view permissions" ON permissions
    FOR SELECT TO supabase_auth_admin USING (true);

ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own roles" ON user_roles
    FOR SELECT USING (auth.uid() = user_id);
    
CREATE POLICY "Supabase auth can view user roles" ON user_roles
    FOR SELECT TO supabase_auth_admin USING (true);

ALTER TABLE role_permissions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view permissions for their roles" ON role_permissions
    FOR SELECT USING (
        role_id IN (
            SELECT role_id 
            FROM user_roles 
            WHERE user_id = auth.uid()
        )
    );
    
CREATE POLICY "Supabase auth can view role permissions" ON role_permissions
    FOR SELECT TO supabase_auth_admin USING (true);

ALTER TABLE user_permissions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own direct permissions" ON user_permissions
    FOR SELECT USING (auth.uid() = user_id);
    
CREATE POLICY "Supabase auth can view direct permissions" ON user_permissions
    FOR SELECT TO supabase_auth_admin USING (true);

SET search_path TO public;
```

---

## 6. Вспомогательные функции

Функции позволяют удобно проверять роли и разрешения из SQL и RLS:

- `has_role`, `has_any_role`, `has_all_roles`
- `has_permission`, `has_any_permission`, `has_all_permissions`
- получение списков ролей и прав пользователя

Все функции работают от имени владельца (`SECURITY DEFINER`).

```SQL
SET search_path TO user_management;

CREATE OR REPLACE FUNCTION has_role(role_key TEXT)
RETURNS BOOLEAN
LANGUAGE SQL
SECURITY DEFINER
SET search_path = user_management
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM user_roles ur
        JOIN roles r ON ur.role_id = r.id
        WHERE ur.user_id = auth.uid()
        AND r.key = role_key
    );
$$;

CREATE OR REPLACE FUNCTION has_permission(permission_key TEXT)
RETURNS BOOLEAN
LANGUAGE SQL
SECURITY DEFINER
SET search_path = user_management
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM (
            SELECT up.user_id, p.key
            FROM user_permissions up
            JOIN permissions p ON up.permission_id = p.id
            WHERE up.user_id = auth.uid()
            AND p.key = permission_key
            
            UNION
            
            SELECT ur.user_id, p.key
            FROM user_roles ur
            JOIN role_permissions rp ON ur.role_id = rp.role_id
            JOIN permissions p ON rp.permission_id = p.id
            WHERE ur.user_id = auth.uid()
            AND p.key = permission_key
        ) AS user_perms
    );
$$;

CREATE OR REPLACE FUNCTION has_any_role(role_keys TEXT[])
RETURNS BOOLEAN
LANGUAGE SQL
SECURITY DEFINER
SET search_path = user_management
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM user_roles ur
        JOIN roles r ON ur.role_id = r.id
        WHERE ur.user_id = auth.uid()
        AND r.key = ANY(role_keys)
    );
$$;

CREATE OR REPLACE FUNCTION has_all_roles(role_keys TEXT[])
RETURNS BOOLEAN
LANGUAGE SQL
SECURITY DEFINER
SET search_path = user_management
AS $$
    SELECT COUNT(DISTINCT r.key) = array_length(role_keys, 1)
    FROM user_roles ur
    JOIN roles r ON ur.role_id = r.id
    WHERE ur.user_id = auth.uid()
    AND r.key = ANY(role_keys);
$$;

CREATE OR REPLACE FUNCTION has_any_permission(permission_keys TEXT[])
RETURNS BOOLEAN
LANGUAGE SQL
SECURITY DEFINER
SET search_path = user_management
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM (
            SELECT up.user_id, p.key
            FROM user_permissions up
            JOIN permissions p ON up.permission_id = p.id
            WHERE up.user_id = auth.uid()
            AND p.key = ANY(permission_keys)
            
            UNION
            
            SELECT ur.user_id, p.key
            FROM user_roles ur
            JOIN role_permissions rp ON ur.role_id = rp.role_id
            JOIN permissions p ON rp.permission_id = p.id
            WHERE ur.user_id = auth.uid()
            AND p.key = ANY(permission_keys)
        ) AS user_perms
    );
$$;

CREATE OR REPLACE FUNCTION has_all_permissions(permission_keys TEXT[])
RETURNS BOOLEAN
LANGUAGE SQL
SECURITY DEFINER
SET search_path = user_management
AS $$
    WITH user_permissions AS (
        SELECT p.key
        FROM user_permissions up
        JOIN permissions p ON up.permission_id = p.id
        WHERE up.user_id = auth.uid()
        AND p.key = ANY(permission_keys)
        
        UNION
        
        SELECT p.key
        FROM user_roles ur
        JOIN role_permissions rp ON ur.role_id = rp.role_id
        JOIN permissions p ON rp.permission_id = p.id
        WHERE ur.user_id = auth.uid()
        AND p.key = ANY(permission_keys)
    )
    SELECT COUNT(DISTINCT key) = array_length(permission_keys, 1)
    FROM user_permissions;
$$;

CREATE OR REPLACE FUNCTION get_user_roles()
RETURNS TABLE(role_key TEXT, role_name TEXT)
LANGUAGE SQL
SECURITY DEFINER
SET search_path = user_management
AS $$
    SELECT r.key, r.name
    FROM user_roles ur
    JOIN roles r ON ur.role_id = r.id
    WHERE ur.user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION get_user_permissions()
RETURNS TABLE(permission_key TEXT, permission_name TEXT)
LANGUAGE SQL
SECURITY DEFINER
SET search_path = user_management
AS $$
    SELECT DISTINCT p.key, p.name
    FROM (
        SELECT p.key, p.name
        FROM user_permissions up
        JOIN permissions p ON up.permission_id = p.id
        WHERE up.user_id = auth.uid()
        
        UNION
        
        SELECT p.key, p.name
        FROM user_roles ur
        JOIN role_permissions rp ON ur.role_id = rp.role_id
        JOIN permissions p ON rp.permission_id = p.id
        WHERE ur.user_id = auth.uid()
    ) AS p;
$$;

SET search_path TO public;
```

---

## 7. JWT-хук для Supabase

Кастомный хук добавляет роли и разрешения пользователя прямо в JWT-токен. Это позволяет:

- проверять доступ на клиенте;
- использовать claims в RLS;
- избежать лишних запросов.

```sql
CREATE OR REPLACE FUNCTION user_management.jwt_roles_permissions_hook(event jsonb)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  claims jsonb;
  v_user_id uuid;
  role_keys text[];
  permission_keys text[];
BEGIN
  v_user_id := (event->>'user_id')::uuid;
  claims := event->'claims';
  
  SELECT array_agg(DISTINCT r.key)
  INTO role_keys
  FROM user_management.roles r
  JOIN user_management.user_roles ur ON ur.role_id = r.id
  WHERE ur.user_id = v_user_id;
  
  SELECT array_agg(DISTINCT p.key)
  INTO permission_keys
  FROM user_management.permissions p
  WHERE p.id IN (
    SELECT permission_id 
    FROM user_management.user_permissions 
    WHERE user_id = v_user_id
    
    UNION
    
    SELECT rp.permission_id
    FROM user_management.role_permissions rp
    WHERE rp.role_id IN (
      SELECT role_id 
      FROM user_management.user_roles 
      WHERE user_id = v_user_id
    )
  );
  
  IF role_keys IS NULL THEN
    role_keys := '{}';
  END IF;
  
  IF permission_keys IS NULL THEN
    permission_keys := '{}';
  END IF;
  
  claims := jsonb_set(claims, '{user_roles}', to_jsonb(role_keys));
  claims := jsonb_set(claims, '{user_permissions}', to_jsonb(permission_keys));
  event := jsonb_set(event, '{claims}', claims);
  
  RETURN event;
END;
$$;
```

---
## 8. Привязка JWT-хука к сервису авторизации

Перейдите в **Supabase Dashboard**:

1. Откройте проект
2. Перейдите в раздел **Authentication → Hooks**
3. В блоке **JWT Custom Claims** выберите тип `Postgres function`
4. Укажите полное имя функции:

`user_management.jwt_roles_permissions_hook`

## 9. Пример заполнения ролей и разрешений (опционально)

Для демонстрации работы системы добавим тестовые роли, разрешения и их связи. Эти данные можно использовать как стартовый сидинг для разработки и тестирования.

---

### 9.1 Создание ролей

Добавим базовые роли:

- **admin** — полный доступ;
- **moderator** — управление контентом;
- **viewer** — доступ только на чтение.

```sql
INSERT INTO user_management.roles (key, name)
VALUES
  ('admin', 'Administrator'),
  ('moderator', 'Moderator'),
  ('viewer', 'Viewer')
ON CONFLICT (key) DO NOTHING;
```

---

### 9.2 Создание разрешений

Определим разрешения для работы с постами и пользователями. Формат ключей — `resource:action`.

```sql
INSERT INTO user_management.permissions (key, name)
VALUES
  ('posts:create', 'Create posts'),
  ('posts:read',   'Read posts'),
  ('posts:update', 'Update posts'),
  ('posts:delete', 'Delete posts'),

  ('users:create', 'Create users'),
  ('users:read',   'Read users'),
  ('users:update', 'Update users'),
  ('users:delete', 'Delete users')
ON CONFLICT (key) DO NOTHING;
```

---

### 9.3 Назначение разрешений ролям

#### Администратор

Роль `admin` получает **все доступные разрешения**:

```sql
INSERT INTO user_management.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM user_management.roles r
CROSS JOIN user_management.permissions p
WHERE r.key = 'admin'
ON CONFLICT DO NOTHING;
```

#### Модератор

Роль `moderator` получает доступ только к операциям над постами:

```sql
INSERT INTO user_management.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM user_management.roles r
JOIN user_management.permissions p
  ON p.key LIKE 'posts:%'
WHERE r.key = 'moderator'
ON CONFLICT DO NOTHING;
```

#### Наблюдатель

Роль `viewer` имеет доступ только на чтение:

```sql
INSERT INTO user_management.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM user_management.roles r
JOIN user_management.permissions p
  ON p.key IN ('posts:read', 'users:read')
WHERE r.key = 'viewer'
ON CONFLICT DO NOTHING;
```