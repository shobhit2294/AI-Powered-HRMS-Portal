from app.core.security import create_access_token, decode_access_token, hash_password, verify_password


def test_bcrypt_hash_verifies_password_and_rejects_wrong_password():
    hashed = hash_password("SafePass123!")
    assert hashed.startswith("$2")
    assert verify_password("SafePass123!", hashed)
    assert not verify_password("wrong", hashed)


def test_jwt_round_trip(monkeypatch):
    monkeypatch.setattr("app.core.security.settings.jwt_secret", "test-secret-with-at-least-32-bytes")
    token = create_access_token(42, "employee")
    claims = decode_access_token(token)
    assert claims and claims["sub"] == "42" and claims["role"] == "employee"


def test_jwt_rejects_invalid_token(monkeypatch):
    monkeypatch.setattr("app.core.security.settings.jwt_secret", "test-secret-with-at-least-32-bytes")
    assert decode_access_token("not-a-token") is None
