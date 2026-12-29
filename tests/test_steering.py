"""Mid-turn steering over the Responses API's WebSocket mode, against a scripted fake service."""
from __future__ import annotations

import json
import threading

from fake_ws import FakeResponsesWS
from fakes import call, load_runtime, make_session, say, transcript


def steerable_agent(tmp_path, url, **config):
    h = make_session(tmp_path, url, mid_turn_steering=True, **config)
    agent = load_runtime(h).Agent(h)
    agent.start()
    agent.steerable = True
    return h, agent


def run_and_steer(agent, srv, text, message):
    def steer():
        srv.holding.wait(10)
        agent.queue_message(message)
    threading.Thread(target=steer, daemon=True).start()
    return agent.submit(text)


def test_a_message_sent_while_the_model_writes_steers_the_running_response(tmp_path):
    srv = FakeResponsesWS([{"output": [say("Half a poem.")], "hold": True, "continue": [say("Steered.")]}])
    try:
        h, agent = steerable_agent(tmp_path, srv.url)
        status, reply = run_and_steer(agent, srv, "write a poem", "stop, say steered")
    finally:
        srv.close()
    assert status == "replied" and reply.endswith("Steered.")
    assert len(srv.creates) == 1 and srv.steers[0]["previous_response_id"] == "resp1"
    assert srv.steers[0]["input"] == "stop, say steered" and "stream" not in srv.creates[0]
    kinds = [(i.get("type"), i.get("role")) for i in transcript(h)
             if i.get("type") == "message" and i.get("role") != "developer"]
    assert kinds[-3:] == [("message", "assistant"), ("message", "user"), ("message", "assistant")]
    assert agent.take_inbox() == [] and agent.meta["model_calls"] == 2
    journal = [json.loads(line) for line in (h / "log" / "journal.jsonl").read_text().splitlines()]
    assert any(e["kind"] == "user" and e.get("steered") and e["text"] == "stop, say steered" for e in journal)


def test_a_message_steered_at_a_tool_call_waits_for_the_next_call(tmp_path):
    srv = FakeResponsesWS([{"output": [call("bash", 1, command="echo hi")], "hold": True, "continue": None},
                           [say("Done, and noted.")]])
    try:
        h, agent = steerable_agent(tmp_path, srv.url)
        status, reply = run_and_steer(agent, srv, "run it", "also note this")
    finally:
        srv.close()
    assert status == "replied" and reply == "Done, and noted."
    second = json.dumps(srv.creates[1]["input"])
    assert "also note this" in second and second.index("function_call_output") < second.index("also note this")
    assert agent.take_inbox() == []


def test_a_service_without_websocket_mode_is_used_over_http(tmp_path):
    srv = FakeResponsesWS([[say("Over HTTP.")], [say("Still HTTP.")]], refuse=404)
    try:
        h, agent = steerable_agent(tmp_path, srv.url)
        assert agent.submit("hi") == ("replied", "Over HTTP.")
        assert agent.submit("again") == ("replied", "Still HTTP.")
    finally:
        srv.close()
    assert len(srv.http) == 2 and agent._ws_off


def test_steering_is_on_by_default_only_for_gpt_6_at_openai_and_an_interface(tmp_path):
    from freehand.runtime import providers
    h = make_session(tmp_path, "https://api.openai.com/v1", model="gpt-6.1-sol")
    agent = load_runtime(h).Agent(h)
    agent.start()
    r = providers.Responses()
    assert not r.steerable(agent)                                   # headless and benchmark runs: plain HTTP
    agent.steerable = True
    assert r.steerable(agent)
    agent.cfg["model"] = "gpt-5.6"
    assert not r.steerable(agent)                                   # the API steers the GPT-6 family only
    agent.cfg.update(model="gpt-6.1-sol", api_base="http://localhost:4000/v1")
    assert not r.steerable(agent)                                   # a gateway: unless mid_turn_steering is true
    agent.cfg["mid_turn_steering"] = True
    assert r.steerable(agent)


def test_image_messages_wait_whole_and_later_text_does_not_overtake_them(tmp_path):
    from freehand.runtime.agent import image_part

    h = make_session(tmp_path, "http://unused.invalid/v1")
    agent = load_runtime(h).Agent(h)
    agent.start()
    sent = []
    agent._steer = sent.append
    image = image_part(b"\x89PNG\r\n\x1a\nqueued")
    agent.queue_message("same")
    agent.queue_message("same", [image])
    agent.steered(["same"])
    agent.queue_message("after the screenshot")
    assert sent == ["same"]
    assert agent.take_pending() == [("same", [image]), ("after the screenshot", [])]
    agent.queue_message("withdraw", [image])
    assert agent.unqueue("withdraw")  # an image was never handed to the live transport
    assert agent.take_pending() == []


def test_live_steer_tracks_early_pending_accepted_and_failed_unqueue_states(tmp_path, monkeypatch):
    import types
    from freehand.runtime import providers

    h = make_session(tmp_path, "https://api.openai.com/v1", model="gpt-6.3-astra", mid_turn_steering=True)
    agent = load_runtime(h).Agent(h)
    agent.start()
    agent.steerable = True
    observed = []
    agent.observer = lambda kind, data: observed.append((kind, data))
    results = {}

    class ScriptedWS:
        def __init__(self, script):
            self.script = list(script)
            self.sent = []
            self.idx = 0

        def send_json(self, obj):
            self.sent.append(obj)

        def recv_json(self):
            step = self.script[self.idx]
            self.idx += 1
            return step(self) if callable(step) else step

        def close(self):
            pass

    def step1_before_created(_ws):
        agent.queue_message("early-msg")
        results["early_in_flight"] = agent.steer_in_flight()
        results["early_unqueue"] = agent.unqueue("early-msg")
        return {"type": "response.created", "response": {"id": "resp_1"}}

    def step2_after_created(_ws):
        agent.queue_message("fail-msg")
        results["fail_pending"] = agent.steer_in_flight()
        results["fail_unqueue_while_pending"] = agent.unqueue("fail-msg")
        return {"type": "response.steer.failed"}

    def step3_after_failed(_ws):
        results["after_fail_in_flight"] = agent.steer_in_flight()
        results["after_fail_unqueue"] = agent.unqueue("fail-msg")
        agent.queue_message("good-msg")
        results["good_pending"] = agent.steer_in_flight()
        return {"type": "response.steer.accepted"}

    def step4_after_accepted(_ws):
        results["good_accepted"] = agent.steer_in_flight()
        results["good_unqueue_blocked"] = agent.unqueue("good-msg")
        with agent._inbox_lock:
            agent._inbox.append(("good-msg", []))
        results["dup_unqueue_allowed"] = agent.unqueue("good-msg")
        return {"type": "response.incomplete", "response": {"id": "resp_1", "status": "incomplete", "output": []}}

    def step5_continuation(_ws):
        return {"type": "response.created", "response": {"id": "resp_2"}}

    def step6_done(_ws):
        results["continuation_in_flight"] = agent.steer_in_flight()
        results["continuation_unqueue_blocked"] = agent.unqueue("good-msg")
        return {
            "type": "response.completed",
            "response": {"id": "resp_2", "status": "completed", "output": [say("Done.")]},
        }

    ws = ScriptedWS([
        step1_before_created,
        step2_after_created,
        step3_after_failed,
        step4_after_accepted,
        step5_continuation,
        step6_done,
    ])
    fake_wsmod = types.SimpleNamespace(WebSocket=lambda *a, **kw: ws, Closed=RuntimeError)
    monkeypatch.setattr(providers, "_wsclient", lambda: fake_wsmod)

    out = providers.Responses().send_ws(
        agent, "https://api.openai.com/v1/responses", {}, {"model": "gpt-6.3-astra", "input": []}
    )
    assert results == {
        "early_in_flight": ([], []),
        "early_unqueue": True,
        "fail_pending": (["fail-msg"], []),
        "fail_unqueue_while_pending": False,
        "after_fail_in_flight": ([], []),
        "after_fail_unqueue": True,
        "good_pending": (["good-msg"], []),
        "good_accepted": ([], ["good-msg"]),
        "good_unqueue_blocked": False,
        "dup_unqueue_allowed": True,
        "continuation_in_flight": ([], ["good-msg"]),
        "continuation_unqueue_blocked": False,
    }
    assert out["_steered"] == ["good-msg"]
    assert sum(1 for k, _ in observed if k == "queue_state") == 3
    assert agent._steer is None and agent._cancel_steer is None and agent._steer_in_flight is None


def test_controller_state_exposes_steer_status_in_fifo_order(tmp_path):
    from freehand import control

    h = make_session(tmp_path, "http://unused.invalid/v1")
    ctrl = control.Controller(h, tmp_path)
    events = []
    ctrl.listeners.append(events.append)
    ctrl.waiting = [
        {"id": "1", "text": "same", "mode": "steer", "images": []},
        {"id": "2", "text": "same", "mode": "steer", "images": []},
        {"id": "3", "text": "later", "mode": "queue", "images": []},
    ]
    ctrl.agent._steer_in_flight = lambda: (["same"], [])
    qm = ctrl.state()["queued_messages"]
    assert qm[0].get("steer_status") == "pending"
    assert "steer_status" not in qm[1]
    assert "steer_status" not in qm[2]
    ctrl.agent._steer_in_flight = lambda: ([], ["same"])
    ctrl.observe("queue_state", {})
    assert any(ev.get("type") == "queue_changed"
               and ev["state"]["queued_messages"][0].get("steer_status") == "accepted" for ev in events)
