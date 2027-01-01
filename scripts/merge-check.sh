#!/bin/sh
# Checks a merge without building it. Needs only Git (its own sh and awk).
# It reads and never changes the project. How to use it: see MERGE.md.
#   STOP     a mistake. Fix it. A finished merge has none.
#   EXPLAIN  a line that one version added and the result does not have, or
#            that the team removed and the result has again. Correct it, or
#            write the reason in MERGE-REPORT.md.
V11=merge/v11 WORKING=merge/working EDITION=merge/edition
cd "$(git rev-parse --show-toplevel)" || exit 2
for t in $V11 $WORKING $EDITION; do
  git rev-parse -q --verify "$t^{tree}" >/dev/null || {
    echo "Missing the tag $t. Do step 1 of MERGE.md first."
    exit 2
  }
done
for f in src/config/catalog.ts src/main.tsx src/App.tsx server/api.ts server/worker.ts server/dev.mjs; do
  [ -f "$f" ] && continue
  echo "STOP  $f is missing. The rest cannot be checked without it."
  exit 1
done
T=$(mktemp -d) || exit 2
trap 'rm -rf "$T"' EXIT
CODE='src server scripts tests'
: >"$T/stop"
stop() { echo "STOP  $*" >>"$T/stop"; }
git ls-files -co --exclude-standard -- $CODE | sort -u | while read -r f; do
  [ -f "$f" ] && echo "$f"
done >"$T/files"
grep -E '\.(ts|tsx|js|mjs)$' "$T/files" >"$T/code"

# 1. Conflict marks and undecided files.
git ls-files -u | cut -f2 | sort -u | while read -r f; do stop "undecided: $f (edit it, then git add)"; done
grep -nE '^(<<<<<<<|[|]{7}|>>>>>>>)( |$)|^=======.?$' $(cat "$T/files") package.json tsconfig.json index.html 2>/dev/null |
  grep -v 'merge-check.sh' | while read -r l; do stop "conflict mark: $l"; done

# 2. Names that each file defines and imports.
cat >"$T/names.awk" <<'EOF'
function trim(s) { gsub(/^[ \t]+|[ \t]+$/, "", s); return s }
function flush(   s, spec, a, n, i, p, q, from, to) {
  s = stmt; stmt = ""
  if (!match(s, /['"][^'"]+['"][ \t;]*$/)) return
  spec = substr(s, RSTART + 1); sub(/['"][ \t;]*$/, "", spec)
  s = substr(s, 1, RSTART - 1); sub(/^import[ \t]*/, "", s); sub(/from[ \t]*$/, "", s)
  sub(/^type[ \t]+/, "", s)
  print "F\t" FN "\t" spec
  p = index(s, "{")
  if (p) { q = substr(s, p + 1); sub(/[}].*/, "", q); n = split(q, a, ",")
    for (i = 1; i <= n; i++) { q = trim(a[i]); sub(/^type[ \t]+/, "", q); if (q == "") continue
      from = to = q; if (q ~ /[ \t]as[ \t]/) { sub(/[ \t]+as[ \t].*/, "", from); sub(/.*[ \t]as[ \t]+/, "", to) }
      print "I\t" FN "\t" spec "\t" from; print "D\t" FN "\t" to }
    s = substr(s, 1, p - 1) }
  sub(/,[ \t]*$/, "", s); sub(/\*[ \t]+as[ \t]+/, "", s); s = trim(s)
  if (s ~ /^[A-Za-z_$][A-Za-z0-9_$]*$/) print "D\t" FN "\t" s
}
{ sub(/\r$/, "") }
stmt != "" { stmt = stmt " " $0; if ($0 ~ /['"][ \t;]*$/) flush(); next }
/^import[ \t{'"]/ { stmt = $0; if ($0 ~ /['"][ \t;]*$/) flush(); next }
/^(export )?(default )?(declare )?(async )?(const|let|var|function|class|type|interface|enum)[ \t*]+[A-Za-z_$]/ {
  e = ($0 ~ /^export /); s = $0
  sub(/^(export )?(default )?(declare )?(async )?(const|let|var|function|class|type|interface|enum)[ \t*]+/, "", s)
  sub(/[^A-Za-z0-9_$].*/, "", s); print "D\t" FN "\t" s; if (e) print "X\t" FN "\t" s }
/^(export )?(const|let|var)[ \t]*[{][^}]*[}][ \t]*=/ { s = $0; sub(/^[^{]*[{]/, "", s); sub(/[}].*/, "", s); n = split(s, a, ",")
  for (i = 1; i <= n; i++) { sub(/.*:/, "", a[i]); print "D\t" FN "\t" trim(a[i]) } }
/^export[ \t]*[{][^}]*[}]/ { s = $0; sub(/^[^{]*[{]/, "", s); sub(/[}].*/, "", s); n = split(s, a, ",")
  for (i = 1; i <= n; i++) { sub(/.*[ \t]as[ \t]/, "", a[i]); sub(/^[ \t]*type[ \t]/, "", a[i]); print "X\t" FN "\t" trim(a[i]) } }
EOF
while read -r f; do awk -v FN="$f" -f "$T/names.awk" "$f"; done <"$T/code" >"$T/now"

# 3. Every imported file exists, and exports the name that is asked of it.
git ls-files -co --exclude-standard | sort -u >"$T/all"
awk -F'\t' '
  function norm(p,   a, n, i, o, k) { n = split(p, a, "/"); k = 0
    for (i = 1; i <= n; i++) { if (a[i] == "." || a[i] == "") continue; if (a[i] == "..") { k--; continue } o[++k] = a[i] }
    p = o[1]; for (i = 2; i <= k; i++) p = p "/" o[i]; return p }
  function find(f, s,   d, b, i) { sub(/\?.*/, "", s); d = f; sub(/[^\/]*$/, "", d); b = norm(d s)
    for (i = 1; i <= ne; i++) if ((b E[i]) in has) return b E[i]
    return "" }
  BEGIN { ne = split("|.ts|.tsx|.js|.mjs|/index.ts|/index.tsx", E, "|") }
  FILENAME ~ /all$/ { has[$0] = 1; next }
  $1 == "X" { ex[$2, $3] = 1 }
  $1 == "F" || $1 == "I" { r[++n] = $0 }
  END { for (i = 1; i <= n; i++) { split(r[i], c, "\t"); if (c[3] !~ /^\.\.?\//|| c[3] ~ /\/dist\//) continue
      t = find(c[2], c[3])
      if (c[1] == "F") { if (t == "") print "STOP  " c[2] " imports a file that does not exist: " c[3] }
      else if (t ~ /\.(ts|tsx|js|mjs)$/ && !((t, c[4]) in ex)) print "STOP  " c[2] " imports \047" c[4] "\047, but " t " does not export it" } }
' "$T/all" "$T/now" >>"$T/stop"

# 4. A name that a file had in another version, still uses, and no longer defines.
for v in $V11 $WORKING $EDITION; do
  while read -r f; do
    git cat-file -e "$v:$f" 2>/dev/null && git show "$v:$f" | awk -v FN="$f" -f "$T/names.awk"
  done <"$T/code"
done | awk -F'\t' '$1 == "D"' | sort -u >"$T/before"
awk -F'\t' '$1 == "D"' "$T/now" | sort -u >"$T/defined"
comm -23 "$T/before" "$T/defined" >"$T/gone"
cut -f2 "$T/gone" | sort -u | while read -r f; do
  awk -v GONE="$T/gone" -v FN="$f" '
    BEGIN { while ((getline l < GONE) > 0) { split(l, c, "\t"); if (c[2] == FN) want[c[3]] = 1 } }
    /^[ \t]*(\/\/|\*|\/\*|[{]\/\*)/ { next }
    { l = $0; gsub(/\047[^\047]*\047/, "\047\047", l); gsub(/"[^"]*"/, "\"\"", l); sub(/\/\/ .*/, "", l); text[NR] = l
      if (l ~ /(const|let|var|function)[ \t]+[[{]?[A-Za-z_$]/ || l ~ /=>/) local = local "\n" l }
    END { for (w in want) for (i = 1; i <= NR; i++)
        if (match(text[i], "(^|[^A-Za-z0-9_$.\047\"-])" w "([^A-Za-z0-9_$\047\":=-]|$)")) {
          if (match(local, "(const|let|var|function|,|\\(|[{]|\\[)[ \t]*" w "[ \t]*[]=,)}:]")) break
          print "STOP  " FN ":" i " uses \047" w "\047, which this file no longer defines or imports"; break } }
  ' "$f"
done >>"$T/stop"

# 5. Brackets that do not close, a usual trace of a half-merged block.
while read -r f; do
  n=$(git hash-object "$f")
  for v in $WORKING $EDITION; do
    [ "$n" = "$(git rev-parse -q --verify "$v:$f")" ] && continue 2
  done
  awk -v FN="$f" '
    /^[ \t]*(\/\/|\*|\/\*|[{]\/\*)/ { next }
    { l = $0; gsub(/\\./, "", l); gsub(/\047[^\047]*\047/, "", l); gsub(/"[^"]*"/, "", l); gsub(/`[^`]*`/, "", l)
      gsub(/\/[^\/ ][^\/]*\/[a-z]*/, "", l); sub(/\/\/ .*/, "", l)
      b += gsub(/[{]/, "", l) - gsub(/[}]/, "", l); r += gsub(/\(/, "", l) - gsub(/\)/, "", l) }
    END { if (b || r) print "STOP  " FN ": brackets do not match ({} " b ", () " r ")" }
  ' "$f"
done <"$T/code" >>"$T/stop"

# 6. Parts that the edition replaced.
for f in src/system/Guide.tsx src/config/communication.ts; do
  [ -f "$f" ] && git cat-file -e "$V11:$f" && stop "$f was replaced by the procedure panel. Move its text first (MERGE.md, danger 5)"
done
grep -n "communications'" $(cat "$T/code") | grep -v '^tests/' | while read -r l; do stop "the old address is still in use: $l"; done
git diff --name-only --diff-filter=A $V11 $EDITION -- $CODE public | while read -r f; do
  [ -f "$f" ] || stop "a new file of the edition is missing: $f"
done
git ls-tree -r --name-only $WORKING | while read -r f; do
  [ -f "$f" ] && continue
  case $f in src/system/Guide.tsx | src/config/communication.ts | public/assets/surface.jpg | Review/*) continue ;; esac
  stop "a file of the working version is missing: $f"
done

# 7. The categories are the working version's, to the letter.
block() { tr -d '\r' | awk '/^export const catalog/ { on = 1 } on { print } on && /^\]/ { exit }'; }
git show $WORKING:src/config/catalog.ts 2>/dev/null | block >"$T/cat-before"
block <src/config/catalog.ts >"$T/cat-now"
cmp -s "$T/cat-before" "$T/cat-now" || stop "src/config/catalog.ts: the category list differs from the working version"
tr -d '\r' <src/config/catalog.ts | awk '/export const unitNote/ { on = 1 } on { print } on && /\[unit\]/ { exit }' >"$T/units"
sed -n "s/^ *unit: '\([^']*\)'.*/\1/p" "$T/cat-now" | sort -u | while read -r u; do
  grep -qF -e "'$u':" -e " $u:" "$T/units" || stop "src/config/catalog.ts: unitNote has no text for the unit '$u'"
done

# 8. Styles load in this order. Your own files may stand anywhere after service.css.
order='base map analysis responsive clock finish service workspace plot procedure torch'
for f in src/main.tsx tests/review-entry.tsx; do
  got=$(sed -n "s/^import .*styles\/\([a-z-]*\)\.css.*/\1/p" "$f" | while read -r s; do
    case " $order " in *" $s "*) printf '%s ' "$s" ;; esac
  done)
  [ "$got" = "$order " ] || stop "$f: wrong order of styles: $got"
done
git ls-tree -r --name-only $WORKING -- src/styles | while read -r f; do
  s=$(basename "$f")
  grep -q "styles/$s" src/main.tsx || stop "src/main.tsx does not load $s"
done

# 9. The map's images and its engine belong together.
for f in relief.png surface.png regions.png coast.jpg; do
  n=$(git hash-object "public/assets/$f" 2>/dev/null)
  e=$(git rev-parse -q --verify "$EDITION:public/assets/$f")
  [ "$n" = "$e" ] || stop "public/assets/$f is not the edition's image (MERGE.md, danger 3)"
done
for f in src/scene/topology.js src/atlas/boundaries.ts; do
  git diff --quiet $V11 $WORKING -- "$f" || stop "$f was changed in the working version. Stop and ask (MERGE.md, danger 3)"
done

# 10. Lines that one version added and the result does not have anywhere.
plain() { sed 's/^[[:space:]]*//; s/[[:space:]]*$//' | awk 'length($0) > 3'; }
cat $(grep -vE '\.(png|jpg|ttf|woff2)$' "$T/files") package.json tsconfig.json index.html .gitignore | plain | sort -u >"$T/have"
missing() {
  git diff --name-only --diff-filter=AM $V11 "$1" -- $CODE package.json tsconfig.json index.html |
    grep -vE '^tests/|\.(png|jpg|geojson)$' | while read -r f; do
      git diff -U0 $V11 "$1" -- "$f" | grep '^+' | grep -v '^+++' | sed 's/^+//' | plain | sort -u |
        comm -23 - "$T/have" | grep -vE '^(//|/\*|\*)' | sed "s|^|$f: |"
    done
}
missing $WORKING >"$T/lost-working"
missing $EDITION >"$T/lost-edition"
# What the team removed from a file on purpose, and is there again.
git diff --name-only --diff-filter=M $V11 $WORKING -- $CODE | grep -vE '^tests/|\.(png|jpg|geojson)$' | while read -r f; do
  [ -f "$f" ] || continue
  git show "$WORKING:$f" | plain | sort -u >"$T/theirs"
  plain <"$f" | sort -u >"$T/here"
  git diff -U0 $V11 $WORKING -- "$f" | grep '^-' | grep -v '^---' | sed 's/^-//' | plain | sort -u |
    comm -23 - "$T/theirs" | comm -12 - "$T/here" | sed "s|^|$f: |"
done >"$T/back"
git diff --quiet $WORKING -- src/config/civil.geojson ||
  stop "src/config/civil.geojson differs from the working version"

# 11. Inputs of api() by position: a mix-up gives no error, only silence.
args() { tr -d '\r' <"$1" | awk -v HEAD="$2" '
  on == 0 && (i = index($0, HEAD)) { on = 1; $0 = substr($0, i + length(HEAD)); d = 1 }
  on == 1 { n = length($0); for (i = 1; i <= n; i++) { c = substr($0, i, 1)
      if (index("([{", c)) d++; if (index(")]}", c)) d--
      if (d == 0) { on = 2; break }
      if (c == "," && d == 1) { out = out cur "|"; cur = "" } else if (c !~ /[ \t]/) cur = cur c } }
  END { if (cur != "") out = out cur "|"; print out }'; }
want=$(args server/api.ts 'export async function api(')
count() { printf '%s' "$1" | tr -cd '|' | wc -c | tr -d ' '; }
case $want in *'|procedure:'*'|') ;; *) stop "server/api.ts: 'procedure' must be the last input of api()" ;; esac
for f in server/worker.ts server/dev.mjs tests/procedure.test.mjs; do
  case $f in server/dev.mjs) got=$(args $f 'await api(') ;; server/worker.ts) got=$(args $f 'return api(') ;; *) got=$(args $f '  api(') ;; esac
  [ "$(count "$got")" = "$(count "$want")" ] ||
    stop "$f: api() gets $(count "$got") inputs and has $(count "$want"). 'procedure' must be the last one (MERGE.md, recipe 6)"
done

echo "== Mistakes"
sort -u "$T/stop"
n=$(sort -u "$T/stop" | wc -l | tr -d ' ')
[ "$n" = 0 ] && echo "none"
echo
echo "== Added in the WORKING version, not in the result: explain each"
sed 's/^/EXPLAIN  /' "$T/lost-working"
echo
echo "== Removed in the WORKING version, back in the result: explain each"
sed 's/^/EXPLAIN  /' "$T/back"
echo
echo "== Added in the EDITION, not in the result: explain each"
sed 's/^/EXPLAIN  /' "$T/lost-edition"
echo
echo "$n STOP, $(cat "$T/lost-working" "$T/back" | wc -l | tr -d ' ') EXPLAIN from WORKING, $(wc -l <"$T/lost-edition" | tr -d ' ') EXPLAIN from EDITION"
[ "$n" = 0 ]
