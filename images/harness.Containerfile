# One harness on top of the base. It goes into /opt/mindhead/harness, so that it
# travels with the tree when the workspace uses an image of your own.
ARG FROM
FROM ${FROM}
ARG HARNESS_NPM
ARG HARNESS_BIN
ARG HARNESS_INSTALL
ARG REGISTRY=https://registry.npmjs.org
# Changes when an update is asked for, to get past the cache.
ARG EPOCH
RUN set -eu; \
    export PREFIX=/opt/mindhead/harness PATH="/opt/mindhead/tools/bin:$PATH"; \
    mkdir -p "$PREFIX/bin"; \
    if [ -n "$HARNESS_NPM" ]; then npm install --global --prefix "$PREFIX" --no-audit --no-fund --registry "$REGISTRY" $HARNESS_NPM; fi; \
    if [ -n "$HARNESS_INSTALL" ]; then sh -euc "$HARNESS_INSTALL"; fi; \
    real="$(readlink -f "$PREFIX/bin/$HARNESS_BIN")"; \
    # A project's own Node must not be what runs the harness, or the other way round.
    case "$(head -c 64 "$real" | head -n 1 | tr -d '\0')" in \
      '#!'*node*) \
        printf '#!/bin/sh\nexec /opt/mindhead/tools/bin/node "%s" "$@"\n' "$real" > "/opt/mindhead/bin/$HARNESS_BIN"; \
        chmod 755 "/opt/mindhead/bin/$HARNESS_BIN";; \
      *) ln -sf "$real" "/opt/mindhead/bin/$HARNESS_BIN";; \
    esac; \
    rm -rf /root/.npm /root/.cache /tmp/*; \
    HOME=/tmp/check "/opt/mindhead/bin/$HARNESS_BIN" --version; rm -rf /tmp/check
