try:
    from flask import Flask, jsonify, request, send_from_directory, session  # type: ignore[import-not-found]
except ModuleNotFoundError as exc:
    raise RuntimeError(
        "Flask não está instalado. Instale com: pip install flask"
    ) from exc

import hmac
import os
import re
import sqlite3
import time
from datetime import timedelta

from werkzeug.security import check_password_hash, generate_password_hash

# O main.py está na pasta "py/", mas o index.html, script.js e a pasta
# "styles/" ficam um nível acima (na pasta "Site"). Por isso usamos caminho
# absoluto — assim funciona não importa de onde você rode "python main.py".
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
SITE_DIR = os.path.join(BASE_DIR, '..')

# static_folder=None: o Flask NÃO serve a pasta inteira. Só entregamos os
# arquivos listados abaixo, para que py/main.py, database.db e outros arquivos
# internos nunca fiquem acessíveis pelo navegador.
app = Flask(__name__, static_folder=None)

PASTA_STYLES = os.path.join(SITE_DIR, 'styles')
# Arquivos soltos (na pasta "Site") que o site pode baixar.
# Se você adicionar outro arquivo ao site (ex.: robots.txt), inclua o nome aqui.
ARQUIVOS_PUBLICOS = {'script.js', 'favicon.svg', 'og-image.png'}

# ===================== SESSÃO (LOGIN) =====================
# SECRET_KEY assina o cookie de sessão. No Render, crie a variável de ambiente
# SECRET_KEY (Environment > SECRET_KEY) com um texto longo e aleatório.
# NUNCA escreva a chave aqui no código.
# O Render define RENDER=true automaticamente; é assim que sabemos que é produção.
EM_PRODUCAO = bool(os.environ.get("RENDER"))
SECRET_KEY = os.environ.get("SECRET_KEY")
if not SECRET_KEY:
    if EM_PRODUCAO:
        raise RuntimeError("Defina a variável de ambiente SECRET_KEY no Render.")
    SECRET_KEY = "chave-somente-para-desenvolvimento"  # só no seu computador

app.config.update(
    SECRET_KEY=SECRET_KEY,
    SESSION_COOKIE_HTTPONLY=True,       # o JavaScript não consegue ler o cookie
    SESSION_COOKIE_SAMESITE="Lax",      # não é enviado em requisições de outros sites
    SESSION_COOKIE_SECURE=EM_PRODUCAO,  # só por HTTPS (no Render); no localhost é http
    PERMANENT_SESSION_LIFETIME=timedelta(days=30),
)

# CORS simples, sem depender do pacote flask-cors.
@app.after_request
def add_cors_headers(response):
    response.headers['Access-Control-Allow-Origin'] = '*'
    response.headers['Access-Control-Allow-Headers'] = 'Content-Type, X-Admin-Token'
    response.headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS'
    return response

# ===================== BANCO DE DADOS =====================
# Se existir a variável de ambiente DATABASE_URL (configurada no Render),
# usa Postgres — os dados ficam guardados fora do servidor e NÃO se perdem
# quando o site reinicia ou recebe um novo deploy.
# Se ela não existir (rodando no seu computador), usa o SQLite local.
DATABASE_URL = os.environ.get("DATABASE_URL")
USE_POSTGRES = bool(DATABASE_URL)
DB_NAME = os.path.join(BASE_DIR, "database.db")

if USE_POSTGRES:
    import psycopg2  # type: ignore[import-not-found]
    # Erros de "valor duplicado" (nome de usuário já existe, voto repetido...)
    ERROS_INTEGRIDADE = (sqlite3.IntegrityError, psycopg2.IntegrityError)
else:
    ERROS_INTEGRIDADE = (sqlite3.IntegrityError,)

# Senha de moderação (zerar a votação da semana). Vem de uma variável de
# ambiente configurada no Render (Environment > ADMIN_TOKEN). NUNCA escreva a
# senha aqui no código: o repositório do GitHub pode ser público.
ADMIN_TOKEN = os.environ.get("ADMIN_TOKEN")

# Categorias de voto (batem com VOTE_CONFIGS no script.js)
TIPOS_VOTO = {"artista", "musica"}

# Só estes nomes podem receber voto. Ao mudar os indicados em VOTE_CONFIGS
# (script.js), mude aqui também.
OPCOES_VALIDAS = {
    "artista": {"Froid", "Tyler, The Creator", "Fleetwood Mac", "Milton Nascimento", "Rita Lee"},
    "musica": {"Pq homem n chora?", "MASSA", "Rhiannon", "Para Lennon e McCartney", "Lança Perfume"},
}

# Limite de votos por IP (folgado para redes compartilhadas, como a da faculdade)
MAX_VOTOS_IP = 20
JANELA_VOTOS_SEG = 3600
_votos_ip = {}

# Regras da conta
USERNAME_RE = re.compile(r"^[A-Za-z0-9_.]{3,20}$")
SENHA_MIN, SENHA_MAX = 6, 128
TEMAS = {"light", "dark"}


def get_conn():
    if USE_POSTGRES:
        return psycopg2.connect(DATABASE_URL)
    conn = sqlite3.connect(DB_NAME)
    conn.execute("PRAGMA foreign_keys = ON")  # o SQLite só respeita chaves estrangeiras se pedirmos
    return conn


def q(sql):
    """Troca o marcador de parâmetro: SQLite usa ?, Postgres usa %s."""
    return sql.replace("?", "%s") if USE_POSTGRES else sql


def token_admin_valido():
    """True se o cabeçalho X-Admin-Token bate com o ADMIN_TOKEN configurado."""
    enviado = request.headers.get('X-Admin-Token', '')
    return hmac.compare_digest(enviado.encode('utf-8'), ADMIN_TOKEN.encode('utf-8'))


# ===================== PÁGINAS E ARQUIVOS DO SITE =====================
@app.route('/')
def index():
    return send_from_directory(SITE_DIR, 'index.html')


# Tudo dentro da pasta "styles/" (send_from_directory já bloqueia "../")
@app.route('/styles/<path:nome>')
def estilos(nome):
    return send_from_directory(PASTA_STYLES, nome)


# Arquivos soltos permitidos (lista ARQUIVOS_PUBLICOS lá em cima)
@app.route('/<nome>')
def arquivo_publico(nome):
    if nome not in ARQUIVOS_PUBLICOS:
        return jsonify({"error": "Não encontrado"}), 404
    return send_from_directory(SITE_DIR, nome)


def init_db():
    conn = get_conn()
    cursor = conn.cursor()
    pk = "SERIAL PRIMARY KEY" if USE_POSTGRES else "INTEGER PRIMARY KEY AUTOINCREMENT"
    # Tabela de Votos ('artista' ou 'musica')
    cursor.execute(f'''
        CREATE TABLE IF NOT EXISTS votos (
            id {pk},
            tipo TEXT,
            item_nome TEXT UNIQUE,
            total INTEGER DEFAULT 0
        )
    ''')

    # ---- Contas de usuário ----
    # username_key é o nome em minúsculas e é UNIQUE: é ele que impede nomes
    # duplicados (Camilly e camilly contam como o mesmo nome).
    cursor.execute(f'''
        CREATE TABLE IF NOT EXISTS usuarios (
            id {pk},
            username TEXT NOT NULL,
            username_key TEXT NOT NULL UNIQUE,
            senha_hash TEXT NOT NULL,
            criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    # Preferências da conta (tema do site).
    # Bancos antigos ainda têm as colunas comment_mode e comment_nick: não
    # atrapalham em nada e podem ficar lá.
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS preferencias (
            usuario_id INTEGER PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
            theme TEXT
        )
    ''')
    # Voto de cada conta por categoria (1 por categoria)
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS votos_usuario (
            usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
            tipo TEXT NOT NULL,
            item_nome TEXT NOT NULL,
            criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (usuario_id, tipo)
        )
    ''')

    # Observação: as tabelas "comentarios" e "favoritos" de versões antigas do
    # site NÃO são mais criadas nem usadas. Se existirem no seu banco, ficam
    # guardadas lá, intactas.

    # Número da rodada de votação (aumenta a cada reset)
    cursor.execute('CREATE TABLE IF NOT EXISTS rodada (id INTEGER PRIMARY KEY, numero INTEGER NOT NULL)')
    cursor.execute('INSERT INTO rodada (id, numero) VALUES (1, 1) ON CONFLICT (id) DO NOTHING')

    conn.commit()
    conn.close()


init_db()

# ===================== CONTAS: CADASTRO, LOGIN E SESSÃO =====================
# Limite simples de tentativas de login erradas (por IP + usuário).
MAX_FALHAS = 5
JANELA_SEG = 600
_falhas = {}
_HASH_FALSO = generate_password_hash("senha-falsa-para-igualar-o-tempo")


def validar_username(username):
    if not USERNAME_RE.match(username):
        return "Use de 3 a 20 caracteres: letras, números, _ ou ."
    return None


def validar_senha(senha):
    if len(senha) < SENHA_MIN:
        return f"A senha precisa ter pelo menos {SENHA_MIN} caracteres."
    if len(senha) > SENHA_MAX:
        return f"A senha pode ter no máximo {SENHA_MAX} caracteres."
    return None


def iniciar_sessao(usuario_id):
    session.clear()
    session["uid"] = usuario_id
    session.permanent = True


def usuario_atual():
    """Devolve (id, username, username_key) de quem está logado, ou None."""
    uid = session.get("uid")
    if not uid:
        return None
    conn = get_conn()
    cursor = conn.cursor()
    cursor.execute(q("SELECT id, username, username_key FROM usuarios WHERE id = ?"), (uid,))
    row = cursor.fetchone()
    conn.close()
    return row


def montar_usuario(usuario_id, username):
    """Tudo o que o site precisa saber da conta (nunca inclui a senha)."""
    conn = get_conn()
    cursor = conn.cursor()
    cursor.execute(
        q("SELECT theme FROM preferencias WHERE usuario_id = ?"),
        (usuario_id,),
    )
    prefs = cursor.fetchone() or (None,)
    cursor.execute(
        q("SELECT tipo, item_nome FROM votos_usuario WHERE usuario_id = ?"),
        (usuario_id,),
    )
    votos = cursor.fetchall()
    conn.close()
    return {
        "username": username,
        "preferences": {"theme": prefs[0]},
        "votos": {tipo: item for tipo, item in votos},
    }


def chave_tentativa(username):
    ip = request.headers.get("X-Forwarded-For", "").split(",")[0].strip() or request.remote_addr or ""
    return f"{ip}|{username.lower()}"


def tentativas_bloqueadas(chave):
    agora = time.time()
    recentes = [t for t in _falhas.get(chave, []) if agora - t < JANELA_SEG]
    _falhas[chave] = recentes
    return len(recentes) >= MAX_FALHAS


def registrar_falha(chave):
    if len(_falhas) > 5000:  # evita crescer sem limite
        _falhas.clear()
    _falhas.setdefault(chave, []).append(time.time())


@app.route('/api/auth/register', methods=['POST'])
def registrar():
    data = request.get_json(silent=True) or {}
    username = str(data.get('username', '')).strip()
    senha = str(data.get('password', ''))

    erro = validar_username(username) or validar_senha(senha)
    if erro:
        return jsonify({"error": erro}), 400

    conn = get_conn()
    cursor = conn.cursor()
    try:
        insert = q("INSERT INTO usuarios (username, username_key, senha_hash) VALUES (?, ?, ?)")
        valores = (username, username.lower(), generate_password_hash(senha))
        if USE_POSTGRES:
            cursor.execute(insert + " RETURNING id", valores)
            novo_id = cursor.fetchone()[0]
        else:
            cursor.execute(insert, valores)
            novo_id = cursor.lastrowid
        cursor.execute(q("INSERT INTO preferencias (usuario_id) VALUES (?)"), (novo_id,))
        conn.commit()
    except ERROS_INTEGRIDADE:  # username_key UNIQUE: o nome já existe
        conn.rollback()
        conn.close()
        return jsonify({"error": "Esse nome de usuário já está em uso."}), 409
    conn.close()

    iniciar_sessao(novo_id)
    return jsonify({"user": montar_usuario(novo_id, username)}), 201


@app.route('/api/auth/login', methods=['POST'])
def entrar():
    data = request.get_json(silent=True) or {}
    username = str(data.get('username', '')).strip()
    senha = str(data.get('password', ''))
    if not username or not senha:
        return jsonify({"error": "Informe o nome de usuário e a senha."}), 400

    chave = chave_tentativa(username)
    if tentativas_bloqueadas(chave):
        return jsonify({"error": "Muitas tentativas. Aguarde alguns minutos e tente de novo."}), 429

    conn = get_conn()
    cursor = conn.cursor()
    cursor.execute(
        q("SELECT id, username, senha_hash FROM usuarios WHERE username_key = ?"),
        (username.lower(),),
    )
    row = cursor.fetchone()
    conn.close()

    # Confere o hash mesmo se o usuário não existir, para não revelar isso pelo tempo de resposta
    senha_ok = check_password_hash(row[2] if row else _HASH_FALSO, senha)
    if not (row and senha_ok):
        registrar_falha(chave)
        return jsonify({"error": "Nome de usuário ou senha incorretos."}), 401

    _falhas.pop(chave, None)
    iniciar_sessao(row[0])
    return jsonify({"user": montar_usuario(row[0], row[1])})


@app.route('/api/auth/logout', methods=['POST'])
def sair():
    session.clear()
    return jsonify({"success": True})


@app.route('/api/auth/me', methods=['GET'])
def eu():
    usuario = usuario_atual()
    if not usuario:
        session.clear()  # cookie de uma conta que não existe mais
        return jsonify({"user": None})
    return jsonify({"user": montar_usuario(usuario[0], usuario[1])})


@app.route('/api/auth/username-available', methods=['GET'])
def username_disponivel():
    username = request.args.get('u', '').strip()
    erro = validar_username(username)
    if erro:
        return jsonify({"available": False, "error": erro})

    conn = get_conn()
    cursor = conn.cursor()
    cursor.execute(q("SELECT 1 FROM usuarios WHERE username_key = ?"), (username.lower(),))
    existe = cursor.fetchone()
    conn.close()
    return jsonify({"available": not existe})


# --- Dados da conta: preferências e votos (sempre da conta logada) ---
@app.route('/api/me/preferences', methods=['PUT'])
def salvar_preferencias():
    usuario = usuario_atual()
    if not usuario:
        return jsonify({"error": "Faça login para continuar."}), 401

    data = request.get_json(silent=True) or {}
    tema = data.get('theme')
    if tema not in TEMAS:
        return jsonify({"error": "Tema inválido."}), 400

    conn = get_conn()
    cursor = conn.cursor()
    cursor.execute(
        q("UPDATE preferencias SET theme = ? WHERE usuario_id = ?"),
        (tema, usuario[0]),
    )
    conn.commit()
    conn.close()
    return jsonify({"success": True})


@app.route('/api/me/votos', methods=['POST'])
def registrar_voto_da_conta():
    usuario = usuario_atual()
    if not usuario:
        return jsonify({"error": "Faça login para continuar."}), 401

    data = request.get_json(silent=True) or {}
    tipo = data.get('tipo')
    item_nome = str(data.get('item_nome', '')).strip()
    if tipo not in TIPOS_VOTO or item_nome not in OPCOES_VALIDAS[tipo]:
        return jsonify({"error": "Voto inválido."}), 400

    conn = get_conn()
    cursor = conn.cursor()
    try:
        cursor.execute(
            q("INSERT INTO votos_usuario (usuario_id, tipo, item_nome) VALUES (?, ?, ?)"),
            (usuario[0], tipo, item_nome),
        )
        conn.commit()
    except ERROS_INTEGRIDADE:  # chave (usuario_id, tipo): a conta já votou aqui
        conn.rollback()
        conn.close()
        return jsonify({"error": "Você já votou nesta categoria."}), 409
    conn.close()
    return jsonify({"success": True}), 201


# Desfaz o registro do voto na conta (o site usa isso se a contagem geral falhar)
@app.route('/api/me/votos/<tipo>', methods=['DELETE'])
def desfazer_voto_da_conta(tipo):
    usuario = usuario_atual()
    if not usuario:
        return jsonify({"error": "Faça login para continuar."}), 401
    if tipo not in TIPOS_VOTO:
        return jsonify({"error": "Categoria inválida."}), 400

    conn = get_conn()
    cursor = conn.cursor()
    cursor.execute(
        q("DELETE FROM votos_usuario WHERE usuario_id = ? AND tipo = ?"),
        (usuario[0], tipo),
    )
    conn.commit()
    conn.close()
    return jsonify({"success": True})


# --- Rotas de Votação ---
@app.route('/api/rodada', methods=['GET'])
def get_rodada():
    conn = get_conn()
    cursor = conn.cursor()
    cursor.execute("SELECT numero FROM rodada WHERE id = 1")
    numero = cursor.fetchone()[0]
    conn.close()
    return jsonify({"rodada": numero})


@app.route('/api/votos', methods=['GET'])
def get_votos():
    conn = get_conn()
    cursor = conn.cursor()
    cursor.execute("SELECT tipo, item_nome, total FROM votos")
    rows = cursor.fetchall()
    conn.close()

    votos = [{"tipo": r[0], "item_nome": r[1], "total": r[2]} for r in rows]
    return jsonify(votos)

@app.route('/api/votos', methods=['POST'])
def registrar_voto():
    data = request.get_json(silent=True) or {}
    tipo = data.get('tipo')  # 'artista' ou 'musica'
    item_nome = data.get('item_nome')

    # Só aceita as categorias do site e nomes de texto simples (evita criar itens falsos)
    if tipo not in TIPOS_VOTO or not isinstance(item_nome, str) or item_nome.strip() not in OPCOES_VALIDAS[tipo]:
        return jsonify({"error": "Dados inválidos"}), 400
    item_nome = item_nome.strip()

    ip = request.headers.get("X-Forwarded-For", "").split(",")[0].strip() or request.remote_addr or ""
    agora = time.time()
    recentes = [t for t in _votos_ip.get(ip, []) if agora - t < JANELA_VOTOS_SEG]
    if len(recentes) >= MAX_VOTOS_IP:
        return jsonify({"error": "Muitos votos deste endereço. Tente novamente mais tarde."}), 429
    if len(_votos_ip) > 5000:
        _votos_ip.clear()
    _votos_ip[ip] = recentes + [agora]

    conn = get_conn()
    cursor = conn.cursor()

    # Soma 1 voto de forma atômica (cria o item se ainda não existir).
    cursor.execute(
        q('''
            INSERT INTO votos (tipo, item_nome, total) VALUES (?, ?, 1)
            ON CONFLICT (item_nome) DO UPDATE SET total = votos.total + 1
        '''),
        (tipo, item_nome),
    )

    conn.commit()
    conn.close()

    return jsonify({"success": True})

# Zera a votação da semana (contagens gerais e votos das contas).
# Protegida pela senha de moderação (cabeçalho X-Admin-Token).
@app.route('/api/votos/reset', methods=['POST'])
def resetar_votos():
    if not ADMIN_TOKEN:
        return jsonify({"error": "Moderação desativada"}), 503
    if not token_admin_valido():
        return jsonify({"error": "Não autorizado"}), 401

    conn = get_conn()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM votos")
    cursor.execute("DELETE FROM votos_usuario")
    cursor.execute("UPDATE rodada SET numero = numero + 1 WHERE id = 1")
    conn.commit()
    conn.close()
    return jsonify({"success": True})

if __name__ == '__main__':
    app.run(debug=True, port=5000)