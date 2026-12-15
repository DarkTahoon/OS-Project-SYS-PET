FROM debian:bookworm-slim

ENV SYSPET_DATA_DIR=/data

RUN apt-get update \
    && apt-get install -y --no-install-recommends bash coreutils gawk grep hostname iproute2 passwd procps sed \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 10001 syspet \
    && useradd --uid 10001 --gid syspet --no-create-home --shell /usr/sbin/nologin syspet \
    && mkdir -p /data \
    && chown 10001:10001 /data

WORKDIR /app
COPY guard/guarddog/monitor.sh /app/guard/guarddog/monitor.sh
RUN chmod 0555 /app/guard/guarddog/monitor.sh

USER 10001:10001
ENTRYPOINT ["/bin/bash", "/app/guard/guarddog/monitor.sh"]
