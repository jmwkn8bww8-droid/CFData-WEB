package main

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestLoopbackListenHost(t *testing.T) {
	if !isLoopbackListenHost("") || !isLoopbackListenHost("127.0.0.1") || !isLoopbackListenHost("localhost") || !isLoopbackListenHost("::1") || !isLoopbackListenHost("[::1]") {
		t.Fatal("loopback hosts should be allowed")
	}
	if isLoopbackListenHost("0.0.0.0") || isLoopbackListenHost("192.168.1.8") {
		t.Fatal("non-loopback hosts should not be treated as loopback")
	}
	if normalizeListenHost("") != "127.0.0.1" {
		t.Fatal("empty host should default to 127.0.0.1")
	}
	if normalizeListenHost("[::1]") != "::1" {
		t.Fatal("bracketed IPv6 host should be normalized")
	}
}

func TestWebSocketOriginAllowed(t *testing.T) {
	req, _ := http.NewRequest(http.MethodGet, "http://127.0.0.1:13335/ws", nil)
	req.Host = "127.0.0.1:13335"
	req.Header.Set("Origin", "http://127.0.0.1:13335")
	if !websocketOriginAllowed(req) {
		t.Fatal("same-origin websocket should be allowed")
	}
	req.Header.Set("Origin", "http://evil.example")
	if websocketOriginAllowed(req) {
		t.Fatal("cross-origin websocket should be rejected")
	}
}

func TestRedactCLIConfigSecrets(t *testing.T) {
	parsed := map[string]interface{}{
		"ghtoken":    "token-value",
		"etpassword": "password-value",
		"proxy":      "socks5://user:pass@127.0.0.1:1080",
		"offthreads": 100,
	}
	redacted := redactCLIConfigSecrets(parsed).(map[string]interface{})
	if redacted["ghtoken"] != "" || redacted["ghtoken_set"] != true {
		t.Fatalf("ghtoken was not redacted: %#v", redacted)
	}
	if redacted["etpassword"] != "" || redacted["etpassword_set"] != true {
		t.Fatalf("etpassword was not redacted: %#v", redacted)
	}
	if redacted["proxy"] == "socks5://user:pass@127.0.0.1:1080" {
		t.Fatalf("proxy credentials were not redacted: %#v", redacted["proxy"])
	}
	if redacted["offthreads"] != 100 {
		t.Fatal("non-secret fields should stay unchanged")
	}

	nested := map[string]interface{}{
		"config": map[string]interface{}{
			"ghtoken":    "nested-token",
			"etpassword": "nested-password",
			"proxy":      "socks5://user:pass@127.0.0.1:1080",
			"offthreads": 50,
		},
	}
	redactedNested := redactCLIConfigSecrets(nested).(map[string]interface{})
	inner := redactedNested["config"].(map[string]interface{})
	if inner["ghtoken"] != "" || inner["ghtoken_set"] != true {
		t.Fatalf("nested ghtoken was not redacted: %#v", inner)
	}
	if inner["etpassword"] != "" || inner["etpassword_set"] != true {
		t.Fatalf("nested etpassword was not redacted: %#v", inner)
	}
	if inner["proxy"] == "socks5://user:pass@127.0.0.1:1080" {
		t.Fatalf("nested proxy credentials were not redacted: %#v", inner["proxy"])
	}
	if inner["offthreads"] != 50 {
		t.Fatal("nested non-secret fields should stay unchanged")
	}
}

func TestWebSocketRequiresLocalCookie(t *testing.T) {
	localAccessToken = "local-test-token"
	t.Cleanup(func() { localAccessToken = "" })

	handler := requireWSAccess(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	})

	req := httptest.NewRequest(http.MethodGet, "http://127.0.0.1:13335/ws", nil)
	req.Host = "127.0.0.1:13335"
	rec := httptest.NewRecorder()
	handler(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("missing cookie status = %d", rec.Code)
	}

	req.Header.Set("Origin", "http://evil.example")
	req.AddCookie(&http.Cookie{Name: localAccessCookieName, Value: localAccessToken})
	rec = httptest.NewRecorder()
	handler(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("bad origin status = %d", rec.Code)
	}

	req.Header.Set("Origin", "http://127.0.0.1:13335")
	rec = httptest.NewRecorder()
	handler(rec, req)
	if rec.Code != http.StatusNoContent {
		t.Fatalf("authorized status = %d", rec.Code)
	}

	req.Host = "evil.example:13335"
	req.Header.Set("Origin", "http://evil.example:13335")
	rec = httptest.NewRecorder()
	handler(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("rebound host status = %d", rec.Code)
	}
}

func TestLocalPageRejectsReboundHost(t *testing.T) {
	handler := requireLocalHost(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	})
	req := httptest.NewRequest(http.MethodGet, "http://127.0.0.1:13335/", nil)
	req.Host = "evil.example:13335"
	rec := httptest.NewRecorder()
	handler(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("rebound page host status = %d", rec.Code)
	}

	req.Host = "127.0.0.1:13335"
	rec = httptest.NewRecorder()
	handler(rec, req)
	if rec.Code != http.StatusNoContent {
		t.Fatalf("loopback page host status = %d", rec.Code)
	}
}
