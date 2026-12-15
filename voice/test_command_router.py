"""Unit tests for command routing without audio devices or speech models."""

import unittest
from datetime import datetime

from voice.command_router import error_event, route_transcript_events, status_event


class CommandRouterTests(unittest.TestCase):
    def setUp(self):
        self.snapshot = {
            "mood": "happy",
            "metrics": {
                "cpu": {"usage_percent": 24.5},
                "memory": {"usage_percent": 61},
                "temperature": {"celsius": None},
                "disk": [{"usage_percent": 72}],
                "network": [{"rx_bytes": 12, "tx_bytes": 34}],
            },
            "security_alert_count": 2,
            "prediction_summary": "CPU use may exceed its warning threshold.",
        }

    def test_status_command_emits_command_and_response_events(self):
        events = route_transcript_events("Sphinx, status", self.snapshot, "Sphinx")
        self.assertEqual([event["type"] for event in events], ["voice.command_recognized", "voice.response"])
        self.assertEqual(events[0]["command"], "status")
        self.assertEqual(events[0]["response_text"], "Your system is happy.")
        self.assertEqual(events[0]["timestamp"], events[1]["timestamp"])

    def test_status_uses_live_snapshot_and_unavailable_values(self):
        events = route_transcript_events("Sphinx cpu", self.snapshot, "Sphinx")
        self.assertIn("24 percent", events[0]["response_text"])
        events = route_transcript_events("Sphinx temperature", self.snapshot, "Sphinx")
        self.assertIn("unavailable", events[0]["response_text"])

    def test_unrecognized_command_is_reported(self):
        events = route_transcript_events("Sphinx open browser", self.snapshot, "Sphinx")
        self.assertEqual(events[0]["type"], "voice.command_unrecognized")
        self.assertTrue(events[1]["response_text"])

    def test_command_without_wake_word_is_ignored(self):
        self.assertEqual(route_transcript_events("status", self.snapshot, "Sphinx"), [])

    def test_status_and_error_events_have_utc_timestamps(self):
        for event in (status_event("listening"), error_event("Model unavailable")):
            self.assertTrue(event["timestamp"].endswith("Z"))
            datetime.fromisoformat(event["timestamp"].replace("Z", "+00:00"))


if __name__ == "__main__":
    unittest.main()
