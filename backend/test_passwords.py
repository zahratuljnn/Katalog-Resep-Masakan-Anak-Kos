import passwords


def test_hash_dan_verifikasi():
    stored = passwords.hash_password("rahasia123", rounds=1000)
    assert stored.startswith("pbkdf2_sha256$1000$")
    assert "rahasia123" not in stored
    assert passwords.verify_password("rahasia123", stored)
    assert not passwords.verify_password("salah", stored)


def test_salt_acak_dan_format_rusak():
    assert passwords.hash_password("sama", rounds=1000) != passwords.hash_password("sama", rounds=1000)
    assert not passwords.verify_password("x", "rusak")
    assert not passwords.verify_password("x", "md5$1$a$b")


def test_pembatas_login():
    throttle = passwords.LoginThrottle(max_failures=3, window_seconds=60)
    for _ in range(3):
        assert not throttle.blocked("a")
        throttle.record_failure("a")
    assert throttle.blocked("a")
    assert not throttle.blocked("b")
    throttle.clear("a")
    assert not throttle.blocked("a")
