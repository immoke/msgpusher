# syntax=docker/dockerfile:1
ARG BUILD_STAGE=source

FROM --platform=$BUILDPLATFORM node:22-bookworm-slim AS web
WORKDIR /web
COPY web/package*.json ./
RUN npm ci --no-fund --no-audit
COPY web/ ./
ARG VERSION=v0.4.12_imokefix2
RUN REACT_APP_VERSION="$VERSION" npm run build

FROM golang:1.26-bookworm AS source
WORKDIR /build
COPY go.mod go.sum ./
RUN go mod download
COPY . .
COPY --from=web /web/build ./web/build
ARG VERSION=v0.4.12_imokefix2
RUN CGO_ENABLED=1 go build -trimpath -ldflags "-s -w -X msgpusher/common.Version=$VERSION -extldflags '-static'" -o /msgpusher .

# Release builds reuse the native binaries tested on each architecture.
FROM scratch AS prebuilt
ARG TARGETARCH
COPY dist/msgpusher-linux-${TARGETARCH} /msgpusher

FROM ${BUILD_STAGE} AS binary
FROM alpine:3.23
ENV PORT=3000
RUN apk add --no-cache ca-certificates tzdata
COPY --from=binary --chmod=0755 /msgpusher /msgpusher
EXPOSE 3000
WORKDIR /data
ENTRYPOINT ["/msgpusher"]
