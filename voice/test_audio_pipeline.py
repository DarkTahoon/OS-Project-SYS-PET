"""Lifecycle checks for the local voice pipeline without speech models."""

import unittest

from voice.audio_pipeline import LocalVoicePipeline


class AudioPipelineLifecycleTests(unittest.TestCase):
    def make_pipeline(self, **overrides):
        options = {
            "snapshot_provider": lambda: {},
            "wake_word": "Sphinx",
            "wake_model_path": "/missing/syspet-wake-model.onnx",
            "vosk_model_path": "/missing/syspet-vosk-model",
        }
        options.update(overrides)
        return LocalVoicePipeline(**options)

    def test_disabled_pipeline_rejects_audio(self):
        pipeline = self.make_pipeline()
        event = pipeline.feed_audio(b"\x00\x00")[0]
        self.assertEqual(event["type"], "voice.error")
        self.assertIn("disabled", event["message"])

    def test_missing_local_model_returns_error_without_loading_engines(self):
        pipeline = self.make_pipeline()
        event = pipeline.start()[0]
        self.assertEqual(event["type"], "voice.error")
        self.assertIn("wake-word model", event["message"])
        self.assertIsNone(pipeline.wake_model)
        self.assertIsNone(pipeline.vosk_model)

    def test_stop_releases_pipeline_state(self):
        pipeline = self.make_pipeline()
        event = pipeline.stop()[0]
        self.assertEqual(event["type"], "voice.status")
        self.assertEqual(event["status"], "disabled")

    def test_invalid_wake_threshold_is_rejected(self):
        with self.assertRaises(ValueError):
            self.make_pipeline(wake_threshold=0)


if __name__ == "__main__":
    unittest.main()
