import os
import re
import json
import time
import asyncio
import datetime
import urllib.request
import urllib.parse
import tornado.web
import tornado.ioloop
import tornado.escape
import aiomysql
import bcrypt
import jwt
from dotenv import load_dotenv

load_dotenv()

DB_CONFIG_ADMIN = {
    "host": os.getenv("DB_HOST", "127.0.0.1"),
    "port": int(os.getenv("DB_PORT", "3306")),
    "user": os.getenv("DB_USER", "root"),
    "password": os.getenv("DB_PASS", ""),
}
DB_CONFIG_APP = {**DB_CONFIG_ADMIN, "db": os.getenv("DB_NAME", "tornado_auth")}

SECRET_KEY = os.getenv("JWT_SECRET")
FRONTEND_ORIGIN = os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")
PORT = int(os.getenv("PORT", "8888"))

WEATHERBIT_API_KEY = os.getenv("WEATHERBIT_API_KEY")
WEATHERBIT_HOST = os.getenv("WEATHERBIT_HOST", "weatherbit-v1-mashape.p.rapidapi.com")

if not SECRET_KEY:
    raise RuntimeError("JWT_SECRET not set in .env")

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


async def initialize_database():
    print("Connecting to MySQL to initialize database...")
    conn = None
    try:
        conn = await aiomysql.connect(**DB_CONFIG_ADMIN, autocommit=True)
        async with conn.cursor() as cursor:
            sql_file_path = os.path.join(os.path.dirname(__file__), "schema.sql")
            with open(sql_file_path, "r", encoding="utf-8") as f:
                raw = f.read()

            raw = re.sub(r"/\*.*?\*/", "", raw, flags=re.S)
            lines = []
            for line in raw.splitlines():
                s = line.strip()
                if not s or s.startswith("--"):
                    continue
                lines.append(line)
            text = "\n".join(lines)

            statements = [s.strip() for s in text.split(";") if s.strip()]
            for st in statements:
                await cursor.execute(st)
                print(f"Executed: {st[:60]}...")
        print("Database initialization complete.")
    except Exception as e:
        print(f"FATAL: Database initialization failed: {e}")
        raise
    finally:
        if conn:
            conn.close()


class BaseHandler(tornado.web.RequestHandler):
    def set_default_headers(self):
        self.set_header("Access-Control-Allow-Origin", FRONTEND_ORIGIN)
        self.set_header("Vary", "Origin")
        self.set_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.set_header("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS")

    def options(self, *args, **kwargs):
        self.set_status(204)
        self.finish()

    @property
    def db_pool(self):
        return self.application.db_pool

    @property
    def jwt_secret(self):
        return self.application.settings.get("jwt_secret")


class RegisterHandler(BaseHandler):
    async def post(self):
        try:
            data = tornado.escape.json_decode(self.request.body)
        except json.JSONDecodeError:
            self.set_status(400)
            self.write({"error": "Invalid JSON"})
            return

        username = (data.get("username") or "").strip()
        email = (data.get("email") or "").strip().lower()
        password = data.get("password") or ""

        if not username or not email or not password or not EMAIL_RE.match(email):
            self.set_status(400)
            self.write({"error": "Valid username, email, and password are required"})
            return

        hashed_pw = await asyncio.to_thread(
            bcrypt.hashpw, password.encode("utf-8"), bcrypt.gensalt(rounds=12)
        )
        hashed_pw = hashed_pw.decode("utf-8")

        try:
            async with self.db_pool.acquire() as conn:
                async with conn.cursor() as cursor:
                    sql = "INSERT INTO users (username, email, hashed_password) VALUES (%s, %s, %s)"
                    await cursor.execute(sql, (username, email, hashed_pw))
                await conn.commit()
        except aiomysql.IntegrityError as e:
            if getattr(e, "errno", None) == 1062:
                self.set_status(409)
                self.write({"error": "Username or email already exists"})
                return
            raise
        except Exception:
            self.set_status(500)
            self.write({"error": "Server error while creating user"})
            return

        self.set_status(201)
        self.write({"message": f"User '{username}' created successfully"})


class LoginHandler(BaseHandler):
    async def post(self):
        try:
            data = tornado.escape.json_decode(self.request.body)
        except json.JSONDecodeError:
            self.set_status(400)
            self.write({"error": "Invalid JSON"})
            return

        username = (data.get("username") or "").strip()
        password = data.get("password") or ""
        if not username or not password:
            self.set_status(400)
            self.write({"error": "Username and password are required"})
            return

        row = None
        async with self.db_pool.acquire() as conn:
            async with conn.cursor() as cursor:
                await cursor.execute(
                    "SELECT id, hashed_password FROM users WHERE username=%s",
                    (username,),
                )
                row = await cursor.fetchone()

        dummy_hash = "$2b$12$C6UzMDM.H6dfI/f/IKcEe.9oF2Wq1rY9Z3Y2uG0G6E0q9vY2Q.e.u"
        hashed = (row[1] if row else dummy_hash)
        ok = await asyncio.to_thread(
            bcrypt.checkpw, password.encode("utf-8"), hashed.encode("utf-8")
        )

        if not (row and ok):
            self.set_status(401)
            self.write({"error": "Invalid username or password"})
            return

        user_id = str(row[0])

        now = datetime.datetime.now(datetime.UTC)
        payload = {
            "sub": user_id,
            "iss": "tornado-auth",
            "aud": "frontend",
            "iat": int(now.timestamp()),
            "exp": int((now + datetime.timedelta(hours=1)).timestamp()),
        }
        token = jwt.encode(payload, self.jwt_secret, algorithm="HS256")
        self.write({"token": token})


class AuthRequiredMixin(BaseHandler):
    def prepare(self):
        if self.request.method == "OPTIONS":
            return
        auth = self.request.headers.get("Authorization", "")
        if not auth.startswith("Bearer "):
            self.set_status(401)
            self.finish({"error": "Missing bearer token"})
            return
        token = auth.split(" ", 1)[1]
        try:
            payload = jwt.decode(
                token,
                self.jwt_secret,
                algorithms=["HS256"],
                audience="frontend",
                issuer="tornado-auth",
            )
            self.current_user_id = int(payload["sub"])
        except Exception:
            self.set_status(401)
            self.finish({"error": "Invalid or expired token"})
            return


class WeatherHandler(AuthRequiredMixin):
    async def get(self):
        city = (self.get_argument("city", "") or "").strip()
        if not city:
            self.set_status(400)
            self.write({"error": "city query parameter is required"})
            return

        if not WEATHERBIT_API_KEY:
            self.set_status(500)
            self.write({"error": "Weather API not configured on server"})
            return

        params = {"city": city, "units": "M", "lang": "en"}
        query = urllib.parse.urlencode(params)
        url = f"https://weatherbit-v1-mashape.p.rapidapi.com/current?{query}"

        headers = {
            "x-rapidapi-key": WEATHERBIT_API_KEY,
            "x-rapidapi-host": WEATHERBIT_HOST,
        }

        def _do_request():
            req = urllib.request.Request(url, headers=headers, method="GET")
            with urllib.request.urlopen(req, timeout=20) as resp:
                data_bytes = resp.read()
            return data_bytes.decode("utf-8")

        try:
            raw_text = await asyncio.to_thread(_do_request)
            api_data = json.loads(raw_text)
        except Exception as e:
            self.set_status(502)
            self.write({"error": f"Failed to reach weather API: {e}"})
            return

        data_list = api_data.get("data") or []
        first = data_list[0] if data_list else None
        weather = first.get("weather") if first else None

        payload = {
            "city": city,
            "city_name": first.get("city_name") if first else None,
            "country_code": first.get("country_code") if first else None,
            "temp": first.get("temp") if first else None,
            "description": weather.get("description") if weather else None,
            "ob_time": first.get("ob_time") if first else None,
        }

        try:
            async with self.db_pool.acquire() as conn:
                async with conn.cursor() as cursor:
                    await cursor.execute(
                        "INSERT INTO user_activity (user_id, action, details) VALUES (%s, %s, %s)",
                        (self.current_user_id, "WEATHER_QUERY", json.dumps(payload)),
                    )
                await conn.commit()
        except Exception:
            pass

        self.write(payload)


class ActivityListHandler(AuthRequiredMixin):
    async def get(self):
        items = []
        async with self.db_pool.acquire() as conn:
            async with conn.cursor() as cursor:
                await cursor.execute(
                    "SELECT id, action, details, created_at FROM user_activity WHERE user_id=%s ORDER BY created_at DESC LIMIT 50",
                    (self.current_user_id,),
                )
                rows = await cursor.fetchall()
        for r in rows or []:
            try:
                details = json.loads(r[2]) if r[2] else None
            except Exception:
                details = None
            items.append(
                {
                    "id": r[0],
                    "action": r[1],
                    "details": details,
                    "created_at": r[3].isoformat() if r[3] else None,
                }
            )

        self.write({"items": items})


class MeHandler(AuthRequiredMixin):
    async def get(self):
        async with self.db_pool.acquire() as conn:
            async with conn.cursor() as cursor:
                await cursor.execute(
                    "SELECT id, username, email, created_at FROM users WHERE id=%s",
                    (self.current_user_id,),
                )
                row = await cursor.fetchone()
        if not row:
            self.set_status(404)
            self.write({"error": "User not found"})
            return
        self.write(
            {
                "id": row[0],
                "username": row[1],
                "email": row[2],
                "created_at": row[3].isoformat() if row[3] else None,
            }
        )

    async def put(self):
        try:
            data = tornado.escape.json_decode(self.request.body or b"{}")
        except Exception:
            self.set_status(400)
            self.write({"error": "Invalid JSON"})
            return

        new_username = (data.get("username") or "").strip()
        new_email = (data.get("email") or "").strip().lower()

        if not new_username and not new_email:
            self.set_status(400)
            self.write({"error": "Nothing to update"})
            return

        try:
            async with self.db_pool.acquire() as conn:
                async with conn.cursor() as cursor:
                    sets, params = [], []
                    if new_username:
                        sets.append("username=%s")
                        params.append(new_username)
                    if new_email:
                        sets.append("email=%s")
                        params.append(new_email)
                    params.append(self.current_user_id)
                    sql = f"UPDATE users SET {', '.join(sets)} WHERE id=%s"
                    await cursor.execute(sql, params)
                await conn.commit()
        except aiomysql.IntegrityError as e:
            if getattr(e, "errno", None) == 1062:
                self.set_status(409)
                self.write({"error": "Username or email already exists"})
                return
            raise

        self.write({"message": "Profile updated successfully"})


class Application(tornado.web.Application):
    def __init__(self, handlers, db_pool, settings):
        super().__init__(handlers, **settings)
        self.db_pool = db_pool


async def main():
    await initialize_database()

    print("Creating application connection pool...")
    db_pool = await aiomysql.create_pool(**DB_CONFIG_APP, autocommit=False)
    print("Connection pool created.")

    settings = {"jwt_secret": SECRET_KEY}
    app = Application(
        [
            (r"/api/register", RegisterHandler),
            (r"/api/login", LoginHandler),
            (r"/api/me", MeHandler),
            (r"/api/weather", WeatherHandler),
            (r"/api/activity", ActivityListHandler),
        ],
        db_pool=db_pool,
        settings=settings,
    )

    print(f"Server running on http://localhost:{PORT}")
    app.listen(PORT)
    await asyncio.Event().wait()


if __name__ == "__main__":
    asyncio.run(main())