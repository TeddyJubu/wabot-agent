"""Exercise the Blood binary against temporary storage and local mock services."""
import http.cookiejar
import json
import os
from pathlib import Path
import secrets
import socket
import subprocess
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.error import HTTPError, URLError
from urllib.request import HTTPCookieProcessor, Request, build_opener

ROOT = Path(__file__).resolve().parents[1]
TOKEN = secrets.token_urlsafe(24)
HOOK = secrets.token_urlsafe(24)
WA_TOKEN = secrets.token_urlsafe(24)
RECIPIENT = "12345@lid"
SOURCE = 'root = Message(TextMessage("Mock provider output"))'
SENDS = []
UPLOADS = []
MODELS = []


class Upstreams(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def send_json(self, status, value):
        raw = json.dumps(value).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        if self.path == "/health":
            self.send_json(200, {"logged_in": True, "connected": True})
        elif self.path == "/pairing/qr" and self.headers.get("X-Token") == WA_TOKEN:
            self.send_json(200, {"qr": "temporary-mock-pairing-code"})
        else:
            self.send_json(404, {})

    def do_POST(self):
        raw = self.rfile.read(int(self.headers["Content-Length"]))
        if self.path == "/send-media" and self.headers.get("X-Token") == WA_TOKEN:
            assert self.headers["Content-Type"].startswith("multipart/form-data; boundary=")
            UPLOADS.append(raw)
            self.send_json(200, {"message_id": "mock-media"})
            return
        body = json.loads(raw)
        if self.path == "/v1/chat/completions":
            MODELS.append(body)
            self.send_json(200, {
                "choices": [{"message": {"content": (
                    'root = Message(FAQ("Store questions", [{question: "Where is my order?", answer: "Check your tracking link."}]))'
                    if body["messages"][-1]["content"] == "Generate a storefront FAQ" else SOURCE
                )}}],
                "usage": {"prompt_tokens": 25, "completion_tokens": 9},
            })
        elif self.path == "/v1/run":
            self.send_json(200, {"summary": body["prompt"]})
        elif self.path == "/send" and self.headers.get("X-Token") == WA_TOKEN:
            SENDS.append(body)
            self.send_json(200, {"message_id": "mock-send"})
        else:
            self.send_json(404, {})


def available_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def stop(process):
    process.terminate()
    process.wait(timeout=10)


def run_suite(mock_port, temp_dir, live_model):
    port = available_port()
    base = f"http://127.0.0.1:{port}"
    env = {
        **os.environ,
        "WABOT_AGENT_DB_PATH": str(Path(temp_dir) / ("live.sqlite" if live_model else "offline.sqlite")),
        "WABOT_AGENT_PORT": str(port),
        "WABOT_AGENT_OPERATOR_TOKEN": TOKEN,
        "WABOT_AGENT_DASHBOARD_PASSWORD": "",
        "WABOT_INBOUND_TOKEN": HOOK,
        "WABOT_AGENT_SECURE_COOKIE": "",
        "WABOT_AGENT_LOCAL_DEMO": "false",
        "WABOT_AGENT_AUTO_REPLY": "false",
        "WABOT_AGENT_MODEL_PROVIDER": "ollama" if live_model else "offline",
        "OLLAMA_BASE_URL": f"http://127.0.0.1:{mock_port}/v1",
        "WABOT_ENDPOINT": f"http://127.0.0.1:{mock_port}",
        "WABOT_AGENT_WEB_AGENT_URL": f"http://127.0.0.1:{mock_port}" if live_model else "",
        "WABOT_TOKEN": WA_TOKEN,
        "WABOT_AGENT_SEND_POLICY": "allowlist" if live_model else "dry_run",
        "WABOT_AGENT_ALLOWED_RECIPIENTS": RECIPIENT,
        "WABOT_AGENT_OWNER_NUMBERS": "",
    }
    child = subprocess.Popen([str(ROOT / "wabot")], cwd=ROOT, env=env)
    operator = build_opener(HTTPCookieProcessor(http.cookiejar.CookieJar()))
    anonymous = build_opener()

    def call(path, payload=None, *, method=None, status=200, token=None, client=operator):
        headers = {}
        if payload is not None:
            headers["Content-Type"] = "application/json"
        if token:
            headers["Authorization"] = f"Bearer {token}"
        data = json.dumps(payload).encode() if payload is not None else None
        request = Request(base + path, data=data, headers=headers, method=method)
        try:
            response = client.open(request, timeout=10)
        except HTTPError as error:
            response = error
        with response:
            value = json.load(response)
            assert response.status == status, (path, response.status, value)
            return value

    try:
        for attempt in range(60):
            try:
                assert call("/health")["ok"]
                break
            except URLError:
                if child.poll() is not None or attempt == 59:
                    raise
                time.sleep(0.1)
        call("/ready", status=401)
        call("/api/auth/login", {"secret": "wrong"}, status=401)
        assert call("/api/auth/login", {"secret": TOKEN})["authenticated"]
        assert call("/ready")["wabot"]["connected"]
        assert call("/api/whatsapp/pairing")["image"].startswith("data:image/png;base64,")
        for activity in ("runs", "events", "inbox"):
            assert call(f"/api/activity/{activity}") == []
        assert call("/api/records/agents") == []
        call("/api/records/agents/tester", {"name": "Tester", "instructions": "Use validated UI.", "model": "example"}, method="PUT")
        assert call("/api/records/agents")[0]["value"]["name"] == "Tester"
        call("/api/records/knowledge/instructions", {"content": "Use friendly wording."}, method="PUT")
        assert call("/api/records/knowledge")[0]["value"]["content"] == "Use friendly wording."
        fixtures = {
            "feedback survey": "Form", "booking appointment": "BookingCard", "service menu": "ChoiceList",
            "confirmation buttons": "ReplyButtons", "receipt": "Receipt", "hello": "TextMessage",
        }
        for prompt, expected in fixtures.items():
            value = call("/api/chat", {"prompt": prompt, "role": "tester"})
            assert value["component"] == ("TextMessage" if live_model else expected), value
            source = value["source"]
            assert call("/api/openui/compile", {"source": source})["component"] == value["component"]
            if value["component"] == "Form":
                selected = {"type": "form", "answers": {"rating": "great"}}
                answer = call("/api/openui/select", {"source": source, "selection": selected})
                assert "Great" in answer["text"]
        call("/api/openui/compile", {"source": "root = Message(TextMessage("}, status=422)
        target = RECIPIENT
        send = call("/api/whatsapp/send", {"source": SOURCE, "to": target})
        if live_model:
            assert send["ok"] and SENDS[-1] == {"to": target, "text": "Mock provider output"}
            assert MODELS[-1]["model"] == "example" and len(MODELS[-1]["messages"]) > 2
            assert "Use friendly wording." in MODELS[-1]["messages"][0]["content"]
            call("/api/whatsapp/send", {"source": SOURCE, "to": "1234@lid"}, status=422)
        else:
            assert send["dry_run"] and not SENDS
        media = call("/api/whatsapp/media", {
            "to": target, "kind": "document", "file": "aGVsbG8=", "filename": "note.txt", "mime": "text/plain",
        })
        if live_model:
            assert media["message_id"] == "mock-media" and b"hello" in UPLOADS[-1]
        else:
            assert media["dry_run"] and not UPLOADS
        contact = f"/api/memory/{target}"
        call(f"{contact}/facts", {"key": "Time zone", "value": "UTC"}, method="PUT")
        assert call(contact) == [{"key": "Time zone", "value": "UTC"}]
        call(f"{contact}/facts/Time%20zone", method="DELETE")
        assert call(contact) == []
        if live_model:
            question = "Give a short overview of the public documentation."
            job = call("/api/research", {"prompt": question}, status=201)
            for attempt in range(40):
                entry = call(f"/api/research/{job['id']}")
                if entry["status"] == "complete":
                    assert entry["result"]["summary"] == question
                    break
                assert attempt < 39, entry
                time.sleep(0.15)
        else:
            assert not call("/api/research")["configured"]
        message = {"id": "test-inbound", "from": target, "text": "Incoming!"}
        call("/whatsapp/inbound", message, status=401, client=anonymous)
        assert call("/whatsapp/inbound", message, token=HOOK)["accepted"]
        assert call("/whatsapp/inbound", message, token=HOOK)["duplicate"]
        assert len(call("/api/activity/inbox")) == 1
        future = call("/api/reminders", {"recipient": target, "message": "Future", "due_at": 2_000_000_000}, status=201)
        call(f"/api/reminders/{future['id']}", method="DELETE")
        due = call("/api/reminders", {"recipient": target, "message": "Due", "due_at": 1}, status=201)
        for attempt in range(40):
            reminder = next(entry for entry in call("/api/reminders") if entry["id"] == due["id"])
            if reminder["status"] in ("sent", "dry_run"):
                assert reminder["status"] == ("sent" if live_model else "dry_run")
                break
            assert attempt < 39, reminder
            time.sleep(0.15)
        assert call("/api/activity/metrics")["runs"] >= len(fixtures)
        if live_model:
            assert call("/api/activity/metrics")["input_tokens"] == 25 * len(fixtures)
        catalog = call("/api/openui/catalog")
        assert {entry["component"] for entry in catalog} == {
            "OrderTimeline", "ComparisonTable", "Checklist", "FAQ", "SupportTicket", "AppointmentPicker",
        }
        if live_model:
            card = call("/api/chat", {"prompt": "Generate a storefront FAQ"})
            assert card["component"] == "FAQ" and "FAQ(" in MODELS[-1]["messages"][0]["content"]
            assert call("/api/whatsapp/send", {"source": card["source"], "to": target})["ok"]
            assert SENDS[-1]["text"] == card["text"]
        else:
            for entry in catalog:
                card = call("/api/chat", {"prompt": entry["prompt"]})
                assert card["component"] == entry["component"] and card["textFallback"], card
                assert call("/api/openui/compile", {"source": card["source"]}) == card
                if card["component"] == "AppointmentPicker":
                    valid = {"type": "appointment", "id": card["props"]["slots"][0]["id"]}
                    invalid = {"type": "appointment", "id": "missing"}
                    call("/api/openui/select", {"source": card["source"], "selection": invalid}, status=422)
                    response = call("/api/openui/select", {"source": card["source"], "selection": valid})
                    assert response["component"] == "TextMessage" and "Preferred appointment:" in response["text"]
        comparison = 'root = Message(ComparisonTable("Plans", ["A", "B"], [{label: "Seats", values: ["Only one"]}]))'
        call("/api/openui/compile", {"source": comparison}, status=422)
        call("/api/openui/compile", {"source": 'root = Message(Checklist("List", [{id: "x", label: "One", checked: false}, {id: "x", label: "Two", checked: false}]))'}, status=422)
        call("/api/openui/compile", {"source": 'extra = "unused"\nroot = Message(FAQ("FAQ", [{question: "When?", answer: "Tuesday."}]))'}, status=422)
        assert call("/api/auth/logout", {}, method="POST")["authenticated"] is False
        call("/ready", status=401)
    finally:
        stop(child)


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 0), Upstreams) as upstream, tempfile.TemporaryDirectory() as temp_dir:
        thread = threading.Thread(target=upstream.serve_forever, daemon=True)
        thread.start()
        run_suite(upstream.server_port, temp_dir, live_model=False)
        run_suite(upstream.server_port, temp_dir, live_model=True)
        upstream.shutdown()
    print("Offline and mocked live smoke flows passed.")
