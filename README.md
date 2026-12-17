## Ingerir nueva version de precios:
Para ingerir nuevos precios desde el excel: 
    ```node cercados-orsal/scripts/generate-catalog.mjs ./Cercados_Orsal_calculadora_presupuestos.xlsx```


## Persistencia (Supabase) — /plano

Los proyectos de /plano (datos del pedido + piezas) se guardan en Supabase, con autoguardado.
Solo el personal que ha iniciado sesión y está en `public.staff` puede leerlos o escribirlos (RLS).

1. En el SQL editor de Supabase, ejecuta `supabase/migrations/20261217000000_plano_projects.sql`.
2. Crea `.env.local` con:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://<proyecto>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable o anon key>
   ```
3. Crea cada usuario en Authentication → Users (email + contraseña) y añádelo al personal:
   ```sql
   insert into public.staff (user_id)
   select id from auth.users where email = 'persona@ejemplo.com';
   ```
4. Recomendado: desactiva los registros públicos (Authentication → Sign In / Providers → "Allow new users to sign up").

El proyecto que había en localStorage (`orsal:project:v1`) se importa automáticamente como proyecto nuevo la primera vez.
