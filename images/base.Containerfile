# What every workspace has in common: everyday tools, and /opt/mindhead, a
# self-contained tree that can also be copied into an image of your own.
ARG BASE
FROM ${BASE}

COPY extra-ca.crt /usr/local/share/ca-certificates/mindhead-extra.crt
RUN set -eu; \
    export DEBIAN_FRONTEND=noninteractive; \
    [ -s /usr/local/share/ca-certificates/mindhead-extra.crt ] || rm /usr/local/share/ca-certificates/mindhead-extra.crt; \
    apt-get update; \
    apt-get install -y --no-install-recommends \
      ca-certificates openssl curl git git-lfs openssh-client rsync less file procps lsof \
      jq ripgrep fd-find patch diffutils unzip zip xz-utils zstd bzip2 \
      build-essential pkg-config python3 python3-pip python3-venv \
      tini podman-remote docker-compose-v2 gh; \
    update-ca-certificates; \
    ln -s /usr/bin/fdfind /usr/local/bin/fd; \
    rm -rf /var/lib/apt/lists/*

# Node, Bun and npm, pinned by hash. They come from the npm registry, so an
# image build only ever talks to the distribution's mirror and to npm.
ARG REGISTRY=https://registry.npmjs.org
RUN set -eu; \
    get() { \
      curl -fsSL --retry 4 -o /tmp/get.tgz "$REGISTRY/$1"; \
      got="$(openssl dgst -sha512 -binary /tmp/get.tgz | base64 -w0)"; \
      [ "$got" = "$2" ] || { echo "$1: checksum mismatch" >&2; exit 1; }; \
      mkdir -p "$3"; tar -xzf /tmp/get.tgz -C "$3" --strip-components=1; rm /tmp/get.tgz; \
    }; \
    case "$(uname -m)" in \
      x86_64) \
        get node-linux-x64/-/node-linux-x64-24.24.0.tgz 'xYN4A7XAcYxmqIBttSk7fqc+bJzsZoID7vOkRt0Q15P21Sjc9NdoOQWk94YYs8LQNaCUhN7P0Kz0quC7Q6+/TA==' /tmp/node; \
        get @oven/bun-linux-x64/-/bun-linux-x64-1.4.5.tgz 'IWX9BELoGHAUtMonkeSaNaZwXzRk+oDw6Mk+HBFXd3KHYIBNBsIGRupMZPcgNoDbJpLu6gAJjIoIVPZtt1aJ1g==' /tmp/bun;; \
      aarch64) \
        get node-linux-arm64/-/node-linux-arm64-24.24.0.tgz 'pxQg6NSyNSbDkc/kp1M+AiVWL5piml+GwA7qVlho/cwdJ/7EHbxWGlyM4rnaDtsSN6opRIRQb3mt0tzoslDotQ==' /tmp/node; \
        get @oven/bun-linux-aarch64/-/bun-linux-aarch64-1.4.5.tgz '4BXmsSKnjOrlGWqZV4x/oWa7AVoR+B6lCXddMzOAXBIm3t50eslg9wb66gmtW1AamEQ1l1CDvmmruysEhqOWMg==' /tmp/bun;; \
      *) echo "no Node or Bun for $(uname -m)" >&2; exit 1;; \
    esac; \
    mkdir -p /opt/mindhead/bin /opt/mindhead/lib /opt/mindhead/tools/bin; \
    install -m 755 /tmp/node/bin/node /opt/mindhead/tools/bin/node; \
    install -m 755 /tmp/bun/bin/bun /opt/mindhead/lib/bun; \
    ln -s ../../lib/bun /opt/mindhead/tools/bin/bun; \
    ln -s ../../lib/bun /opt/mindhead/tools/bin/bunx; \
    get npm/-/npm-11.21.3.tgz '5Cf+jE+XctbhH/zjOOqXC+ity7eec/Tkk4Ql38tf6w+1htp2wYPHmE4c1R1Es3DY227Ac14+SLrlYJwkBicbTg==' /opt/mindhead/tools/npm; \
    for tool in npm npx; do \
      printf '#!/bin/sh\nexec /opt/mindhead/tools/bin/node /opt/mindhead/tools/npm/bin/%s-cli.js "$@"\n' $tool > /opt/mindhead/tools/bin/$tool; \
      chmod 755 /opt/mindhead/tools/bin/$tool; \
    done; \
    rm -rf /tmp/node /tmp/bun; \
    # These three are linked against this distribution's C library. Its loader
    # and libraries go along, so that they run in older images as well.
    cp /usr/bin/tini /usr/bin/podman-remote /usr/libexec/docker/cli-plugins/docker-compose /opt/mindhead/lib/; \
    mkdir -p /opt/mindhead/lib/glibc; \
    ldd /usr/bin/tini /usr/bin/podman-remote /opt/mindhead/lib/docker-compose \
      | grep -oE '/[^ ]+' | grep -v ':$' | sort -u | xargs -I{} cp -L {} /opt/mindhead/lib/glibc/; \
    mv /opt/mindhead/lib/glibc/ld-linux-* /opt/mindhead/lib/glibc/ld.so; \
    /opt/mindhead/tools/bin/node --version; /opt/mindhead/lib/bun --version; /opt/mindhead/tools/bin/npm --version

COPY prepare.sh init.sh compat.sh /opt/mindhead/lib/
COPY docker.sh /opt/mindhead/bin/docker
COPY podman.sh /opt/mindhead/bin/podman
COPY mindhead.sh /opt/mindhead/bin/mindhead
RUN chmod 755 /opt/mindhead/bin/* /opt/mindhead/lib/*.sh; ln -s docker /opt/mindhead/bin/docker-compose; sh /opt/mindhead/lib/prepare.sh

ENV NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt
ENV PATH=/home/agent/.local/bin:/opt/mindhead/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/opt/mindhead/tools/bin
WORKDIR /workspace

COPY vm.c /tmp/vm.c
RUN set -eu; gcc -static -Os -s /tmp/vm.c -o /opt/mindhead/lib/vm; rm /tmp/vm.c; \
    for tool in qemu-system-x86_64 qemu-system-aarch64 qemu-system-i386 qemu-system-arm qemu-img qemu-io qemu-nbd genisoimage; do \
      ln -s ../lib/vm /opt/mindhead/bin/$tool; \
    done
