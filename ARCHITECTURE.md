# SysPet Architecture

## Components

- **SENSES** samples Linux interfaces and appends metric records to `data/metrics.jsonl`.
- **GUARD DOG** checks authentication records, listening sockets, high-CPU processes, and configured file hashes. It writes security events and alerts to the shared data directory.
- **BRAIN** reads metric history and writes prediction records to `data/predictions.jsonl`.
- **FACE** reads standardized system, alert, and prediction data and presents it through the existing pyramid-based web interface.
- **Voice processing** receives browser PCM frames, performs local wake detection and post-wake speech recognition, routes recognized commands, and produces a local WAV response. It reports typed events through the Web service contract; FACE owns microphone controls, visual feedback, panel navigation, and audio playback.

## Runtime shape

Docker Compose runs the collector, brain, and web services. Guard Dog is integrated as a separate process/service. Services exchange records through the shared `data/` volume and web events through the documented `/api/v1/` interface. Component scripts and internal data collection methods are private to their owning component.

The initial project foundation defines contracts only for the Web and voice boundary. Exact container images, service ports, process supervision, and deployment settings are recorded as integration work when the Compose implementation is added.
