import re
from functools import wraps

from flask import Blueprint, request, session
from werkzeug.security import check_password_hash, generate_password_hash

from db import IntegrityError, get_db
from judy.demo import get_demo_user
from judy.persona import list_profiles

auth = Blueprint("auth", __name__, url_prefix="/api/auth")

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def public_user(row):
    return {"id": row["id"], "name": row["name"], "email": row["email"]}


def current_user():
    user_id = session.get("user_id")
    if user_id is None:
        return None
    return get_db().execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()


def record_login(db, user_id):
    """Stamp users.last_login_at with the current time (UTC)."""
    db.execute("UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?", (user_id,))
    db.commit()


def login_required(view):
    """Use on any route that needs a logged-in user: @login_required"""
    @wraps(view)
    def wrapped(*args, **kwargs):
        if current_user() is None:
            return {"error": "Please log in first"}, 401
        return view(*args, **kwargs)
    return wrapped


@auth.post("/signup")
def signup():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if not name:
        return {"error": "Name is required"}, 400
    if not EMAIL_RE.match(email):
        return {"error": "Enter a valid email"}, 400
    if len(password) < 8:
        return {"error": "Password must be at least 8 characters"}, 400

    db = get_db()
    try:
        row = db.execute(
            "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?) RETURNING id",
            (name, email, generate_password_hash(password)),
        ).fetchone()
        db.commit()
    except IntegrityError:
        db.rollback()
        return {"error": "An account with that email already exists"}, 409

    record_login(db, row["id"])
    session.clear()
    session["user_id"] = row["id"]
    return {"user": public_user(current_user())}, 201


@auth.post("/login")
def login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    db = get_db()
    user = db.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
    # Same message either way, so the form doesn't reveal which emails have accounts.
    if user is None or not check_password_hash(user["password_hash"], password):
        return {"error": "Incorrect email or password"}, 401

    record_login(db, user["id"])
    session.clear()
    session["user_id"] = user["id"]
    return {"user": public_user(user)}


@auth.post("/demo")
def demo():
    """One-click login as a sample profile, with its data reset so every visitor sees a fresh demo."""
    name = (request.get_json(silent=True) or {}).get("profile")
    if name not in list_profiles():
        return {"error": "Unknown demo profile"}, 400
    db = get_db()
    user = get_demo_user(db, name)
    record_login(db, user["id"])
    session.clear()
    session["user_id"] = user["id"]
    return {"user": public_user(user)}


@auth.post("/logout")
def logout():
    session.clear()
    return {"ok": True}


@auth.get("/me")
def me():
    user = current_user()
    return {"user": public_user(user) if user else None}
