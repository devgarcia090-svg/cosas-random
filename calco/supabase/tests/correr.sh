#!/bin/bash
# Pruebas locales de SQL con Postgres 16 (sin Supabase). Sale con 1 si alguna línea contiene FALLO.
# Marca FALLO: una migración o el seed que no se aplican, un fichero de pruebas que se para por un
# error, y en 01_pruebas.sql cada línea «<etiqueta>: <obtenido>   (esperado <X>)» cuyo X (de una sola
# palabra) no coincide con la primera palabra tras el último «: » (así «1 aviso(s)» se lee como 1).
cd "$(dirname "$0")/../.." || exit 1
BIN=/usr/lib/postgresql/16/bin
D=/tmp/pgcalco
PORT=5498
if [ ! -d $D/data ]; then
  mkdir -p $D && chown postgres $D
  su postgres -c "$BIN/initdb -D $D/data" >/dev/null || exit 1
fi
su postgres -c "$BIN/pg_ctl -D $D/data -o '-p $PORT -k $D' -l $D/log status" >/dev/null 2>&1 || { su postgres -c "$BIN/pg_ctl -D $D/data -o '-p $PORT -k $D' -l $D/log start" >/dev/null 2>&1; sleep 2; }
P="psql -h $D -p $PORT -U postgres -q"
SALIDA=$(
$P -c "drop database if exists calco" -c "create database calco" >/dev/null
$P -d calco -f supabase/tests/00_shim_postgres_local.sql >/dev/null 2>&1
$P -d calco >/dev/null <<'SQL'
create schema if not exists extensions; create schema if not exists net;
create table net._http_response(id bigint, content text);
create function net.http_post(url text, body jsonb, headers jsonb) returns bigint language sql as 'select 1::bigint';
create function net.http_get(url text) returns bigint language sql as 'select 1::bigint';
create schema if not exists storage;
create table storage.buckets(id text primary key, name text, public bool, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(name text, bucket_id text);
create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;
SQL
for f in supabase/migrations/0*.sql; do sed -e "/create extension if not exists pg_net/d" -e "/pg_cron/d" -e "/cron.schedule/d" $f | $P -d calco -v ON_ERROR_STOP=1 2>&1 >/dev/null || echo FALLO $f; done
$P -d calco -v ON_ERROR_STOP=1 -f supabase/seed.sql 2>&1 >/dev/null || echo FALLO supabase/seed.sql
for t in supabase/tests/0*.sql; do
  [ "$(basename $t)" = 00_shim_postgres_local.sql ] && continue
  $P -d calco -f $t 2>&1 || echo "FALLO $t (se ha parado por un error)"
done
)
COMPARADO=$(echo "$SALIDA" | awk '
  /\(esperado / {
    i = index($0, "(esperado "); esp = substr($0, i + 10); sub(/\).*$/, "", esp)
    if (esp !~ /^[^ ]+$/) next
    obt = substr($0, 1, i - 1); while ((j = index(obt, ": ")) > 0) obt = substr(obt, j + 2)
    split(obt, a, " ")
    if (a[1] != esp) print "FALLO" $0
  }')
SALIDA="$SALIDA${COMPARADO:+
$COMPARADO}"
echo "$SALIDA"
echo "$SALIDA" | grep -q FALLO && exit 1
exit 0
