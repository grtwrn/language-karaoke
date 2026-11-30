# Transcription worker image: yt-dlp + ffmpeg + whisper.cpp + a multilingual model.

FROM debian:bookworm-slim AS tools
RUN apt-get update && apt-get install -y --no-install-recommends build-essential cmake git ca-certificates curl && rm -rf /var/lib/apt/lists/*

ARG WHISPER_REF=v1.9.4
RUN git clone --depth 1 --branch ${WHISPER_REF} https://github.com/ggml-org/whisper.cpp /src
WORKDIR /src
# GGML_NATIVE=OFF: the build host's CPU is not the runtime host's CPU, so pick
# the instruction sets explicitly instead of -march=native.
RUN cmake -B build -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF -DWHISPER_BUILD_TESTS=OFF \
      -DGGML_NATIVE=OFF -DGGML_AVX=ON -DGGML_AVX2=ON -DGGML_FMA=ON -DGGML_F16C=ON \
 && cmake --build build -j --target whisper-cli

# large-v3-turbo handles ~100 languages; the q5 quantization keeps it near 600 MB.
ARG WHISPER_MODEL=ggml-large-v3-turbo-q5_0.bin
RUN curl -fL --retry 3 -o /model.bin https://huggingface.co/ggerganov/whisper.cpp/resolve/main/${WHISPER_MODEL}

# Deliberately unpinned: YouTube changes often and only a current yt-dlp keeps
# working. Redeploy the worker to pick up a newer release.
RUN curl -fL --retry 3 -o /yt-dlp https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux && chmod +x /yt-dlp

FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates libgomp1 && rm -rf /var/lib/apt/lists/*
COPY --from=tools /src/build/bin/whisper-cli /usr/local/bin/whisper-cli
COPY --from=tools /model.bin /models/ggml-large-v3-turbo-q5_0.bin
COPY --from=tools /yt-dlp /usr/local/bin/yt-dlp
WORKDIR /app
COPY server.mjs .
ENV PORT=8080 WHISPER_MODEL=/models/ggml-large-v3-turbo-q5_0.bin
EXPOSE 8080
CMD ["node", "server.mjs"]
