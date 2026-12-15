#!/bin/bash
# Costruisce l'APK firmato e lo mette online dove punta la pagina /scarica.
# Prima di ogni rilascio aumenta versionCode e versionName in android/app/build.gradle.
#   npm run apk            solo costruzione
#   npm run apk pubblica   costruzione e pubblicazione
set -euo pipefail
cd "$(dirname "$0")/.."
export JAVA_HOME="${JAVA_HOME:-$(/usr/libexec/java_home -v 21)}" ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
npx cap sync android
(cd android && ./gradlew assembleRelease --console=plain -q)
APK=android/app/build/outputs/apk/release/app-release.apk
"$ANDROID_HOME/build-tools/36.0.0/apksigner" verify "$APK"
ls -lh "$APK"
[ "${1:-}" = pubblica ] || exit 0

get() { sed -n "s/^$1=//p" .env.produzione.local; }
URL="$(get NEXT_PUBLIC_SUPABASE_URL)/storage/v1"; KEY="$(get SUPABASE_SERVICE_ROLE_KEY)"
# la chiave passa da stdin: così non compare nell'elenco dei processi
call() { printf 'header = "Authorization: Bearer %s"\nheader = "apikey: %s"\n' "$KEY" "$KEY" | curl -K - -sS "$@"; }
call -o /dev/null -X POST "$URL/bucket" -H 'content-type: application/json' -d '{"id":"app","name":"app","public":true}' # se esiste già va bene così
call --fail -X POST "$URL/object/app/isly-risultati.apk" -H 'x-upsert: true' -H 'cache-control: max-age=60' \
  -H 'content-type: application/vnd.android.package-archive' --data-binary @"$APK"
echo; echo "Online: $URL/object/public/app/isly-risultati.apk"
