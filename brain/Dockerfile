FROM debian:bookworm-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends bash coreutils hostname jq mawk passwd \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 10001 syspet \
    && useradd --uid 10001 --gid 10001 --no-create-home --shell /bin/false syspet \
    && mkdir /data \
    && chown 10001:10001 /data

WORKDIR /app
COPY brain/brain /app/brain/brain
COPY shared/config/thresholds.json /app/shared/config/thresholds.json
RUN chmod 0555 /app/brain/brain/predict.sh

ENV SYSPET_DATA_DIR=/data \
    SYSPET_THRESHOLDS_FILE=/app/shared/config/thresholds.json \
    SYSPET_PREDICTION_HORIZON_MINUTES=30

USER 10001:10001
CMD ["/bin/bash", "-c", "while true; do if [ -s \"$SYSPET_DATA_DIR/metrics.jsonl\" ]; then /app/brain/brain/predict.sh || true; fi; sleep \"${SYSPET_BRAIN_INTERVAL_SECONDS:-30}\"; done"]
