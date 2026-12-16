#!/usr/bin/env bash
# Niveau 2 du plan numee-rgv.2 : vérifie les hooks Git réels (CA1, CA5-CA7, CA8, CA9, CA10)
# dans un clone jetable. Le dépôt de travail n'est jamais modifié ; aucun push, aucun --no-verify.
#
# Usage : tools/verify-hooks.sh
# Le clone repose sur les commits de HEAD : committer d'abord ce qui doit être vérifié.
# Prérequis : git, node >= 22, pnpm.

set -u

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP_ROOT="$(mktemp -d "${TMPDIR:-/tmp}/numee-verify-hooks.XXXXXX")"
CLONE="$TMP_ROOT/clone"
WORKTREE="$TMP_ROOT/worktree"

# Aucune variable héritée ne doit désactiver ou rediriger les hooks.
unset HUSKY GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_PREFIX

PASS=0
FAIL=0

cleanup() {
  if [ -d "$CLONE/.git" ]; then
    git -C "$CLONE" worktree remove --force "$WORKTREE" >/dev/null 2>&1 || true
  fi
  rm -rf "$TMP_ROOT"
}
trap cleanup EXIT INT TERM

ok() { PASS=$((PASS + 1)); echo "  OK   $1"; }
ko() { FAIL=$((FAIL + 1)); echo "  ECHEC $1"; [ -n "${2:-}" ] && echo "$2" | sed 's/^/        /'; }

head_of() { git -C "$1" rev-parse HEAD; }

# commit <dossier> <message> -> sortie dans $OUT, code dans $RC
commit() {
  local dir="$1" message="$2"
  OUT="$(cd "$dir" && git commit -q -m "$message" 2>&1)"
  RC=$?
}

VALID_MSG=$'🔧 config(web): ajouter un fichier de test\n\nRefs: none'

echo "Clone jetable : $CLONE"
git clone --local --quiet "$REPO_ROOT" "$CLONE" || { echo "Clonage impossible"; exit 1; }
git -C "$CLONE" config user.name "Verification Hooks"
git -C "$CLONE" config user.email "verify-hooks@example.invalid"
git -C "$CLONE" checkout --quiet -b verify-hooks || exit 1

echo "Installation (pnpm install --frozen-lockfile)"
if ! (cd "$CLONE" && pnpm install --frozen-lockfile >"$TMP_ROOT/install.log" 2>&1); then
  tail -n 30 "$TMP_ROOT/install.log"
  echo "Installation en échec : arrêt."
  exit 1
fi

# --- CA1 : six espaces reconnus -------------------------------------------------------------
echo "CA1 · espaces de travail"
LIST="$(cd "$CLONE" && pnpm -r list --depth -1 2>&1)"
missing=""
for ws in @numee/web @numee/api @numee/domain @numee/shared @numee/db @numee/e2e; do
  echo "$LIST" | grep -q "$ws" || missing="$missing $ws"
done
if [ -z "$missing" ]; then ok "CA1 les six espaces sont listés"; else ko "CA1 espaces manquants :$missing" "$LIST"; fi

# --- CA10 : hooks actifs après un simple install ---------------------------------------------
echo "CA10 · hooks actifs sans manipulation"
HP="$(git -C "$CLONE" config core.hooksPath)"
if [ "$HP" = ".husky/_" ]; then ok "CA10 core.hooksPath = .husky/_"; else ko "CA10 core.hooksPath = '$HP' (attendu .husky/_)"; fi

BEFORE="$(head_of "$CLONE")"
mkdir -p "$CLONE/apps/web/src"
printf 'export const a = 1;\n' >"$CLONE/apps/web/src/ca10.ts"
git -C "$CLONE" add apps/web/src/ca10.ts
commit "$CLONE" "message invalide sans format"
if [ "$RC" -ne 0 ] && [ "$(head_of "$CLONE")" = "$BEFORE" ]; then
  ok "CA10 un commit invalide est refusé dès l'installation"
else
  ko "CA10 commit invalide non refusé (rc=$RC)" "$OUT"
fi
git -C "$CLONE" reset -q
rm -f "$CLONE/apps/web/src/ca10.ts"

# --- CA9 : messages invalides refusés en français ---------------------------------------------
echo "CA9 · messages refusés par le hook commit-msg"
printf 'export const a = 1;\n' >"$CLONE/apps/web/src/ca9.ts"
git -C "$CLONE" add apps/web/src/ca9.ts
BEFORE="$(head_of "$CLONE")"
check_refused() {
  local label="$1" message="$2"
  commit "$CLONE" "$message"
  if [ "$RC" -ne 0 ] && [ "$(head_of "$CLONE")" = "$BEFORE" ]; then
    if echo "$OUT" | grep -qiE 'doit|obligatoire|inconnu|correspond|vide|point final|format'; then
      ok "CA9 $label refusé avec un message en français"
    else
      ko "CA9 $label refusé mais message non français" "$OUT"
    fi
  else
    ko "CA9 $label non refusé (rc=$RC)" "$OUT"
  fi
}
check_refused "sans emoji" $'feat(web): ajouter x\n\nRefs: none'
check_refused "emoji/type incohérents" $'🐛 feat(web): ajouter x\n\nRefs: none'
check_refused "sans scope" $'✨ feat: ajouter x\n\nRefs: none'
check_refused "sans trailer Refs" $'✨ feat(web): ajouter x'
check_refused "point final" $'✨ feat(web): ajouter x.\n\nRefs: none'
check_refused "Co-Authored-By avant Refs" $'✨ feat(web): ajouter x\n\nCo-Authored-By: A <a@example.invalid>\nRefs: none'
git -C "$CLONE" reset -q
rm -f "$CLONE/apps/web/src/ca9.ts"

# --- CA5 : fichier indexé qui viole le lint -> commit refusé ----------------------------------
echo "CA5 · lint avant commit"
printf 'export const x: any = 1;\n' >"$CLONE/apps/web/src/bad.ts"
git -C "$CLONE" add apps/web/src/bad.ts
BEFORE="$(head_of "$CLONE")"
commit "$CLONE" "$VALID_MSG"
if [ "$RC" -ne 0 ] && [ "$(head_of "$CLONE")" = "$BEFORE" ]; then
  if echo "$OUT" | grep -q 'no-explicit-any'; then
    ok "CA5 commit refusé, HEAD inchangé, détail ESLint affiché"
  else
    ko "CA5 refusé mais sans détail de la règle" "$OUT"
  fi
else
  ko "CA5 commit non refusé (rc=$RC)" "$OUT"
fi
git -C "$CLONE" reset -q
rm -f "$CLONE/apps/web/src/bad.ts"

# --- CA6 : fichier mal formaté -> reformaté et commit accepté (CA8 au passage) ----------------
echo "CA6 · correction automatique du format"
printf 'export const   a  =   "x"\n' >"$CLONE/apps/web/src/fmt.ts"
git -C "$CLONE" add apps/web/src/fmt.ts
BEFORE="$(head_of "$CLONE")"
commit "$CLONE" "$VALID_MSG"
if [ "$RC" -eq 0 ] && [ "$(head_of "$CLONE")" != "$BEFORE" ]; then
  COMMITTED="$(git -C "$CLONE" show HEAD:apps/web/src/fmt.ts)"
  if [ "$COMMITTED" = "export const a = 'x';" ]; then
    ok "CA6 commit accepté, contenu reformaté dans le commit (et CA8 : message conforme accepté)"
  else
    ko "CA6 contenu commité non reformaté : $COMMITTED"
  fi
else
  ko "CA6 commit refusé (rc=$RC)" "$OUT"
fi

# --- CA8 : variantes de message conformes ------------------------------------------------------
echo "CA8 · variantes de message acceptées"
i=0
for message in \
  $'🔧 config(web): ajouter la config du lint\n\nRefs: numee-rgv.2' \
  $'🔧 config(web): ajouter la config du lint\n\nRefs: none' \
  $'♻️ refactor(web): simplifier\n\nRefs: numee-rgv.2\nCo-Authored-By: A <a@example.invalid>'; do
  i=$((i + 1))
  printf 'export const v%s = %s;\n' "$i" "$i" >"$CLONE/apps/web/src/ca8-$i.ts"
  git -C "$CLONE" add "apps/web/src/ca8-$i.ts"
  BEFORE="$(head_of "$CLONE")"
  commit "$CLONE" "$message"
  if [ "$RC" -eq 0 ] && [ "$(head_of "$CLONE")" != "$BEFORE" ]; then
    ok "CA8 variante $i acceptée"
  else
    ko "CA8 variante $i refusée (rc=$RC)" "$OUT"
  fi
done

# --- CA7 : seuls les fichiers indexés sont contrôlés -------------------------------------------
echo "CA7 · portée du contrôle"
mkdir -p "$CLONE/apps/api/src"
printf 'export const y: any = 2;\n' >"$CLONE/apps/api/src/unstaged-bad.ts"
BAD_CONTENT="$(cat "$CLONE/apps/api/src/unstaged-bad.ts")"
printf 'export const ok = 1;\n' >"$CLONE/apps/web/src/ca7-ok.ts"
git -C "$CLONE" add apps/web/src/ca7-ok.ts
BEFORE="$(head_of "$CLONE")"
commit "$CLONE" "$VALID_MSG"
if [ "$RC" -eq 0 ] && [ "$(head_of "$CLONE")" != "$BEFORE" ]; then
  ok "CA7 commit accepté malgré un fichier fautif non indexé"
else
  ko "CA7 commit refusé à cause d'un fichier non indexé (rc=$RC)" "$OUT"
fi
if [ "$(cat "$CLONE/apps/api/src/unstaged-bad.ts")" = "$BAD_CONTENT" ] \
  && ! git -C "$CLONE" ls-tree -r --name-only HEAD | grep -q 'unstaged-bad.ts'; then
  ok "CA7 le fichier non indexé est intact et absent du commit"
else
  ko "CA7 le fichier non indexé a été modifié ou commité"
fi
rm -f "$CLONE/apps/api/src/unstaged-bad.ts"

# --- Historique : replay de commitlint sur les commits de la branche ---------------------------
echo "Historique · commitlint sur les commits existants (hors commit init)"
ROOT_COMMIT="$(git -C "$CLONE" rev-list --max-parents=0 HEAD | tail -n 1)"
if (cd "$CLONE" && pnpm exec commitlint --from "$ROOT_COMMIT" --to "$BEFORE" >"$TMP_ROOT/history.log" 2>&1); then
  ok "historique de la branche conforme"
else
  ko "historique non conforme" "$(cat "$TMP_ROOT/history.log")"
fi

# --- CA10 (worktree) : hooks dans un git worktree après pnpm install ---------------------------
echo "CA10 · git worktree"
if git -C "$CLONE" worktree add -q -b verify-wt "$WORKTREE" HEAD 2>"$TMP_ROOT/wt.log"; then
  if (cd "$WORKTREE" && pnpm install --frozen-lockfile >"$TMP_ROOT/wt-install.log" 2>&1); then
    printf 'export const w = 1;\n' >"$WORKTREE/apps/web/src/wt.ts"
    git -C "$WORKTREE" add apps/web/src/wt.ts
    BEFORE="$(head_of "$WORKTREE")"
    commit "$WORKTREE" "message invalide dans le worktree"
    if [ "$RC" -ne 0 ] && [ "$(head_of "$WORKTREE")" = "$BEFORE" ]; then
      ok "CA10 worktree : commit invalide refusé après pnpm install"
    else
      ko "CA10 worktree : commit invalide non refusé (rc=$RC)" "$OUT"
    fi
    commit "$WORKTREE" "$VALID_MSG"
    if [ "$RC" -eq 0 ]; then
      ok "CA10 worktree : commit conforme accepté"
    else
      ko "CA10 worktree : commit conforme refusé" "$OUT"
    fi
  else
    ko "CA10 worktree : pnpm install en échec" "$(tail -n 20 "$TMP_ROOT/wt-install.log")"
  fi
else
  ko "CA10 worktree : git worktree add en échec" "$(cat "$TMP_ROOT/wt.log")"
fi

echo
echo "Bilan : $PASS réussis, $FAIL en échec"
[ "$FAIL" -eq 0 ]
