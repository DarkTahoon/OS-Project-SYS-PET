FROM debian:bookworm-slim

ENV SYSPET_DATA_DIR=/data \
    SYSPET_PROC_DIR=/host/proc \
    SYSPET_SYS_DIR=/host/sys \
    SYSPET_DISK_PATH=/host/rootfs

RUN apt-get update \
    && apt-get install -y --no-install-recommends bash coreutils gawk hostname jq passwd \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 10001 syspet \
    && useradd --uid 10001 --gid syspet --no-create-home --shell /usr/sbin/nologin syspet \
    && mkdir -p /data \
    && chown 10001:10001 /data

WORKDIR /app
COPY collector/senses/collect.sh /app/collector/senses/collect.sh
RUN chmod 0555 /app/collector/senses/collect.sh

USER 10001:10001
ENTRYPOINT ["/bin/bash", "/app/collector/senses/collect.sh"]
