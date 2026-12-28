#!/usr/bin/env python3
"""Прозрачное шифрование важных файлов репозитория (ничего, кроме python и пакета cryptography, не нужно).

Как это работает. В git лежат ТОЛЬКО зашифрованные версии файлов из PATTERNS (AES-SIV, ключ 256 бит); в рабочей папке — обычный
текст. Это делают git-фильтры (.gitattributes): при `git add` файл шифруется (clean), при `git checkout` расшифровывается (smudge).
Шифрование детерминированное (один и тот же файл даёт один и тот же шифртекст), поэтому git не видит ложных изменений.
Файл без ключа остаётся нечитаемым набором байтов; ключ в репозиторий не попадает никогда.

Ключ: переменная окружения REPO_CRYPT_KEY (base64; в GitHub — секрет REPO_CRYPT_KEY) или файл .secrets/repo_crypt.key
(путь можно поменять переменной REPO_CRYPT_KEY_FILE; .secrets/ закрыта в .gitignore). Ключ на экран не печатается.

  repo_crypt.py keygen            создать ключ в файле (если его ещё нет)
  repo_crypt.py export-key [--clip]  показать ключ для секрета GitHub (--clip — в буфер обмена, на экран не печатать)
  repo_crypt.py passgen           создать пароль архивов артефактов (.secrets/artifact_password) — для секрета ARTIFACT_PASSWORD
  repo_crypt.py export-pass [--clip]
  repo_crypt.py setup             подключить фильтры в этом клоне (git config) и .gitattributes
  repo_crypt.py unlock            для облака: проверить ключ, подключить фильтры, расшифровать рабочие файлы; без ключа — ошибка
  repo_crypt.py status            какие файлы из PATTERNS в git лежат зашифрованными, а какие нет (код 1, если есть открытые)
  repo_crypt.py gen-attributes    переписать .gitattributes по PATTERNS
  repo_crypt.py clean|smudge|textconv|merge ...   служебные команды git (фильтр и слияние зашифрованных файлов)
"""
import argparse
import base64
import fnmatch
import os
import secrets
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MAGIC = b"\x00RCRYPT1\x00"
AD = [b"repo-crypt-v1"]
FILTER = "repocrypt"
SECRETS_DIR = ROOT / ".secrets"
TEXT_SUFFIXES = {".json", ".md", ".csv", ".txt", ".log", ".yml", ".yaml", ".tsv", ".html",
                 ".py", ".ts", ".tsx", ".js", ".mjs", ".ps1", ".svg"}

# Что шифруется (git-маски, ** — любая глубина): всё, включая код. Открытым остаётся только то, без чего облако не запустится
# (.github/, этот скрипт — он расшифровывает остальное), служебные файлы git, общий README и LICENSE.
PATTERNS = (
    "config/**", "channels/**", "ideas/**", "research/**", "data/**", "logs/**", "published/**", "reports/**", "specs/**",
    "docs/**", "audio/**", "review/**", "ready/**", "scripts/**", "video/**", "assets/**", ".claude/**",
    "requirements.txt", "CLAUDE.md", "PLAN.md",
    "UTUB_AGENT_CHECKPOINT.md", "video_long/content/**",  # 24.12.2026: чекпоинт и тексты Long тоже закрыты (история до этого открыта)
)
OPEN_FILES = ("scripts/repo_crypt.py",)  # расшифровщик обязан лежать открытым: его запускают до расшифровки
# Исключения внутри шифруемого: сами не шифруются (служебные файлы git и пустые заглушки)
SKIP_NAMES = {".gitkeep", ".gitattributes"}
SKIP_SUFFIXES = {".mp4", ".wav"}  # тяжёлое и так в .gitignore


class CryptError(RuntimeError):
    pass


def protected(path):
    """Файл (путь от корня репозитория, со слэшами) должен лежать в git зашифрованным."""
    p = str(path).replace("\\", "/")
    if p.startswith("./"):
        p = p[2:]
    name = p.rsplit("/", 1)[-1]
    if p in OPEN_FILES or name in SKIP_NAMES or Path(name).suffix.lower() in SKIP_SUFFIXES:
        return False
    for pat in PATTERNS:
        if pat.endswith("/**"):
            if p.startswith(pat[:-2]):
                return True
        elif fnmatch.fnmatch(p, pat):
            return True
    return False


# ---------- ключ ----------
def key_file():
    return Path(os.environ.get("REPO_CRYPT_KEY_FILE") or SECRETS_DIR / "repo_crypt.key")


def pass_file():
    return Path(os.environ.get("ARTIFACT_PASSWORD_FILE") or SECRETS_DIR / "artifact_password")


def load_master(required=True):
    """32 байта ключа из окружения или файла; None, если ключа нет и required=False."""
    raw = os.environ.get("REPO_CRYPT_KEY", "").strip()
    if not raw:
        f = key_file()
        raw = f.read_text(encoding="ascii").strip() if f.exists() else ""
    if not raw:
        if required:
            raise CryptError("нет ключа шифрования: задайте секрет REPO_CRYPT_KEY (Settings → Secrets and variables → Actions) "
                             "или создайте локальный ключ командой scripts/repo_crypt.py keygen")
        return None
    try:
        key = base64.b64decode(raw, validate=True)
    except (ValueError, TypeError):
        raise CryptError("ключ шифрования испорчен: это не base64") from None
    if len(key) != 32:
        raise CryptError(f"ключ шифрования должен быть 32 байта, а не {len(key)}")
    return key


def cipher(master):
    try:
        from cryptography.hazmat.primitives import hashes
        from cryptography.hazmat.primitives.ciphers.aead import AESSIV
        from cryptography.hazmat.primitives.kdf.hkdf import HKDF
    except ImportError:
        raise CryptError("не установлен пакет cryptography (python -m pip install cryptography)") from None
    return AESSIV(HKDF(algorithm=hashes.SHA512(), length=64, salt=None, info=b"repo-crypt aes-siv").derive(master))


def is_encrypted(data):
    return data.startswith(MAGIC)


def encrypt(data, master):
    """Открытые байты -> зашифрованные; уже зашифрованные не трогаем."""
    if is_encrypted(data):
        return data
    return MAGIC + cipher(master).encrypt(data, AD)


def normalize(data, path):
    """Текстовые файлы приводим к переводам строк LF: одинаковый шифртекст на Windows и Linux."""
    if Path(str(path)).suffix.lower() in TEXT_SUFFIXES and b"\r\n" in data:
        return data.replace(b"\r\n", b"\n")
    return data


def decrypt(data, master):
    """Зашифрованные байты -> открытые; открытые (старые версии файлов в истории) возвращаются как есть."""
    if not is_encrypted(data):
        return data
    try:
        return cipher(master).decrypt(data[len(MAGIC):], AD)
    except Exception:  # noqa: BLE001 — InvalidTag и любые ошибки разбора
        raise CryptError("не удалось расшифровать файл: ключ не тот или файл повреждён") from None


# ---------- git ----------
def git(*args, cwd=None, check=True, data=None):
    r = subprocess.run(["git", *args], cwd=cwd or ROOT, capture_output=True, input=data)
    if check and r.returncode != 0:
        raise CryptError(f"git {args[0]}: {r.stderr.decode('utf-8', 'replace').strip()[-300:]}")
    return r


def attributes_text():
    lines = ["# Создано scripts/repo_crypt.py gen-attributes — не править руками (маски — PATTERNS в этом скрипте).",
             "# Файлы по этим маскам лежат в git зашифрованными; ключ — секрет REPO_CRYPT_KEY."]
    for pat in PATTERNS:
        lines.append(f"{pat} filter={FILTER} diff={FILTER} merge={FILTER} -text")
    for path in OPEN_FILES:
        lines.append(f"{path} -filter -diff -merge")
    for name in sorted(SKIP_NAMES):
        lines.append(f"**/{name} -filter -diff")
    for suf in sorted(SKIP_SUFFIXES):
        lines.append(f"*{suf} -filter -diff")
    return "\n".join(lines) + "\n"


def cmd_gen_attributes(_a):
    (ROOT / ".gitattributes").write_text(attributes_text(), encoding="utf-8", newline="\n")
    print("Записан .gitattributes")


def interpreter(root=None):
    exe = Path(sys.executable).resolve()
    if Path(root or ROOT) == ROOT:
        try:
            return exe.relative_to(ROOT).as_posix()  # внутри папки проекта — путь от корня (работает и при переносе папки)
        except ValueError:
            pass
    return exe.as_posix()


def setup_filters(root=None, script=None):
    """Подключает фильтр, показ изменений и слияние в клоне root (по умолчанию — этот проект)."""
    root = Path(root or ROOT)
    py = interpreter(root)
    me = script or ("scripts/repo_crypt.py" if root == ROOT else Path(__file__).resolve().as_posix())
    q = lambda s: f'"{s}"' if " " in s else s  # noqa: E731
    for k, v in ((f"filter.{FILTER}.clean", f"{q(py)} {me} clean %f"), (f"filter.{FILTER}.smudge", f"{q(py)} {me} smudge %f"),
                 (f"filter.{FILTER}.required", "true"), (f"diff.{FILTER}.textconv", f"{q(py)} {me} textconv"),
                 (f"merge.{FILTER}.name", "слияние зашифрованных файлов"),
                 (f"merge.{FILTER}.driver", f"{q(py)} {me} merge %O %A %B %P")):
        git("config", "--local", k, v, cwd=root)


def tracked():
    out = git("ls-files", "-z").stdout.decode("utf-8", "surrogateescape")
    return [p for p in out.split("\0") if p]


def unlock_files(master):
    """Расшифровывает рабочие копии файлов, которые после checkout остались шифртекстом. Возвращает число файлов."""
    n = 0
    for rel in tracked():
        if not protected(rel):
            continue
        f = ROOT / rel
        try:
            data = f.read_bytes()
        except OSError:
            continue
        if is_encrypted(data):
            f.write_bytes(decrypt(data, master))
            n += 1
    git("update-index", "-q", "--really-refresh", check=False)
    return n


def cmd_setup(_a):
    load_master()  # без ключа фильтры не включаем: clean всё равно упал бы
    setup_filters()
    print("Фильтры шифрования подключены в этом клоне.")


def cmd_unlock(_a):
    try:
        master = load_master()
    except CryptError as e:
        print(f"::error title=Нет ключа шифрования::{e}", flush=True)
        return 1
    try:
        setup_filters()
        n = unlock_files(master)
    except CryptError as e:
        print(f"::error title=Расшифровка не удалась::{e}", flush=True)
        return 1
    print(f"Репозиторий расшифрован: файлов {n}.")
    return 0


def blob_encrypted(spec):
    r = git("cat-file", "blob", spec, check=False)
    return r.returncode == 0 and is_encrypted(r.stdout)


def status_problems(ref=None):
    """Файлы из PATTERNS, которые лежат в git открытыми (в индексе или в коммите ref)."""
    bad = []
    if ref:
        names = git("ls-tree", "-r", "-z", "--name-only", ref).stdout.decode("utf-8", "surrogateescape").split("\0")
    else:
        names = tracked()
    for rel in names:
        if rel and protected(rel) and not blob_encrypted(f"{ref}:{rel}" if ref else f":{rel}"):
            bad.append(rel)
    return bad


def cmd_status(a):
    bad = status_problems(a.ref)
    total = sum(1 for p in tracked() if protected(p)) if not a.ref else None
    if bad:
        print(f"ОТКРЫТЫХ файлов из списка шифрования: {len(bad)}")
        for p in bad[:20]:
            print("  " + p)
        return 1
    print("Все файлы из списка шифрования лежат в git зашифрованными" + (f" ({total})." if total is not None else "."))
    return 0


# ---------- ключи и пароли ----------
def write_secret(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="ascii")
    try:
        os.chmod(path, 0o600)
    except OSError:
        pass


def cmd_keygen(_a):
    f = key_file()
    if f.exists():
        print(f"Ключ уже есть: {f.relative_to(ROOT) if f.is_relative_to(ROOT) else f} (не перезаписываю).")
        return 0
    write_secret(f, base64.b64encode(secrets.token_bytes(32)).decode("ascii") + "\n")
    print(f"Ключ создан: {f.relative_to(ROOT) if f.is_relative_to(ROOT) else f}. Сделайте его копию в надёжном месте: без ключа файлы не открыть.")
    return 0


def to_clipboard(text):
    cmds = [["clip"], ["pbcopy"], ["xclip", "-selection", "clipboard"]]
    for c in cmds:
        try:
            if subprocess.run(c, input=text.encode("utf-8"), capture_output=True).returncode == 0:
                return True
        except OSError:
            continue
    return False


def export(value, clip, what):
    if clip:
        if to_clipboard(value):
            print(f"{what} скопирован в буфер обмена (на экран не выводился). Вставьте его в секрет и очистите буфер.")
            return 0
        print("Буфер обмена недоступен; выведите без --clip.", file=sys.stderr)
        return 1
    sys.stdout.write(value + "\n")  # для конвейера: ... | gh secret set ИМЯ
    return 0


def cmd_export_key(a):
    key = load_master()
    return export(base64.b64encode(key).decode("ascii"), a.clip, "Ключ")


def cmd_passgen(_a):
    f = pass_file()
    if f.exists():
        print(f"Пароль уже есть: {f.relative_to(ROOT) if f.is_relative_to(ROOT) else f} (не перезаписываю).")
        return 0
    write_secret(f, secrets.token_urlsafe(32) + "\n")
    print(f"Пароль архивов создан: {f.relative_to(ROOT) if f.is_relative_to(ROOT) else f}.")
    return 0


def load_password():
    pw = os.environ.get("ARTIFACT_PASSWORD", "").strip()
    if not pw and pass_file().exists():
        pw = pass_file().read_text(encoding="ascii").strip()
    if not pw:
        raise CryptError("нет пароля архивов: задайте секрет ARTIFACT_PASSWORD или создайте локальный командой repo_crypt.py passgen")
    return pw


def cmd_export_pass(a):
    return export(load_password(), a.clip, "Пароль")


# ---------- фильтр git ----------
def cmd_clean(a):
    data = sys.stdin.buffer.read()
    if is_encrypted(data):
        out = data
    else:
        out = encrypt(normalize(data, a.path), load_master())
    sys.stdout.buffer.write(out)
    return 0


def cmd_smudge(_a):
    data = sys.stdin.buffer.read()
    master = load_master(required=False)
    if master is None or not is_encrypted(data):
        sys.stdout.buffer.write(data)  # без ключа файл остаётся шифртекстом («закрыт»); открытый старый файл отдаём как есть
        return 0
    sys.stdout.buffer.write(decrypt(data, master))
    return 0


def is_binary(data):
    return b"\x00" in data[:8192]


def merge_plain(base, ours, theirs, path):
    """Трёхстороннее слияние открытых текстов. (результат, без_конфликтов). Журналы logs/*.log — объединение строк обеих сторон."""
    if is_binary(base) or is_binary(ours) or is_binary(theirs):
        if ours == base or ours == theirs:
            return theirs, True
        return ours, theirs == base
    with tempfile.TemporaryDirectory() as d:
        files = []
        for name, data in (("ours", ours), ("base", base), ("theirs", theirs)):
            f = Path(d) / name
            f.write_bytes(data)
            files.append(str(f))
        name = str(path).replace("\\", "/")  # STATUS.md пишут разные прогоны: лучше лишняя строка, чем «конфликт данных»
        union = ["--union"] if fnmatch.fnmatch(name, "logs/*.log") or name == "docs/STATUS.md" else []
        r = subprocess.run(["git", "merge-file", "-p", *union, "-L", "ours", "-L", "base", "-L", "theirs", *files], capture_output=True)
        if r.returncode < 0 or r.returncode > 127:
            raise CryptError("git merge-file не сработал")
        return r.stdout, r.returncode == 0


def cmd_merge(a):
    """Драйвер слияния git: расшифровать три версии, слить как текст, зашифровать результат в %A. Код 1 — конфликт."""
    master = load_master()
    base, ours, theirs = (decrypt(Path(p).read_bytes(), master) for p in (a.base, a.ours, a.theirs))
    merged, clean = merge_plain(base, ours, theirs, a.path)
    Path(a.ours).write_bytes(encrypt(merged, master))
    return 0 if clean else 1


def cmd_textconv(a):
    data = Path(a.path).read_bytes()
    master = load_master(required=False)
    sys.stdout.buffer.write(decrypt(data, master) if master is not None and is_encrypted(data) else data)
    return 0


def main(argv=None):
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8")
        except (AttributeError, ValueError):
            pass
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    for name in ("keygen", "passgen", "setup", "unlock", "gen-attributes"):
        sub.add_parser(name)
    for name in ("export-key", "export-pass"):
        sub.add_parser(name).add_argument("--clip", action="store_true")
    st = sub.add_parser("status")
    st.add_argument("--ref", help="проверить коммит (например HEAD) вместо индекса")
    for name in ("clean", "smudge", "textconv"):
        sub.add_parser(name).add_argument("path", nargs="?", default="")
    mg = sub.add_parser("merge")
    for name in ("base", "ours", "theirs", "path"):
        mg.add_argument(name)
    a = ap.parse_args(argv)
    try:
        return {"keygen": cmd_keygen, "export-key": cmd_export_key, "passgen": cmd_passgen, "export-pass": cmd_export_pass,
                "setup": cmd_setup, "unlock": cmd_unlock, "status": cmd_status, "gen-attributes": cmd_gen_attributes,
                "clean": cmd_clean, "smudge": cmd_smudge, "textconv": cmd_textconv, "merge": cmd_merge}[a.cmd](a) or 0
    except CryptError as e:
        print(f"ОШИБКА: {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
