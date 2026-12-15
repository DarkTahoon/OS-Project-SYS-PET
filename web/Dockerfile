FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    SYSPET_DATA_DIR=/data \
    PORT=8080

RUN apt-get update \
    && apt-get install -y --no-install-recommends espeak-ng \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 10001 syspet \
    && useradd --uid 10001 --gid syspet --no-create-home --shell /usr/sbin/nologin syspet \
    && mkdir -p /data /app/models \
    && chown 10001:10001 /data

WORKDIR /app

COPY web/requirements.txt /app/web/requirements.txt
RUN pip install --no-cache-dir -r /app/web/requirements.txt

# Install Ziad's voice dependencies if voice/ is present in the build context
COPY . /app/
RUN if [ -f /app/voice/requirements.txt ]; then \
      pip install --no-cache-dir -r /app/voice/requirements.txt; \
    fi \
    && chown -R 10001:10001 /app

USER 10001:10001

EXPOSE 8080

CMD ["python", "-m", "web.server"]
