# The nested engine: a rootless Podman that serves one workspace.
ARG BASE
FROM ${BASE}

COPY extra-ca.crt /usr/local/share/ca-certificates/mindhead-extra.crt
RUN set -eu; \
    export DEBIAN_FRONTEND=noninteractive; \
    [ -s /usr/local/share/ca-certificates/mindhead-extra.crt ] || rm /usr/local/share/ca-certificates/mindhead-extra.crt; \
    apt-get update; \
    apt-get install -y --no-install-recommends \
      ca-certificates podman crun passt netavark aardvark-dns nftables uidmap tini libcap2-bin; \
    update-ca-certificates; \
    rm -rf /var/lib/apt/lists/*

# Which ids the nested containers get. On rootful Docker these are ids of the
# host itself, so they are far away from anything the host hands out; in a
# rootless engine they have to fit in the 65536 the host user has.
ARG SUBIDS
RUN set -eu; \
    echo "engine:x:59000:" >> /etc/group; \
    echo "engine:x:59000:59000:engine:/storage/home:/bin/sh" >> /etc/passwd; \
    for range in $SUBIDS; do echo "engine:$range"; done > /etc/subuid; \
    cp /etc/subuid /etc/subgid; \
    # No program in here changes its user, except the two that map ids. Those
    # get exactly one capability each instead of root.
    find / -xdev -perm /6000 -type f -exec chmod a-s {} +; \
    setcap cap_setuid+ep /usr/bin/newuidmap; \
    setcap cap_setgid+ep /usr/bin/newgidmap; \
    mkdir -p /storage /workspace /mindhead/repo; \
    chown 59000:59000 /storage /workspace /mindhead/repo
COPY containers.conf storage.conf /etc/containers/
COPY registries.conf /etc/containers/registries.conf.d/00-mindhead.conf
COPY engine.sh /usr/local/bin/mindhead-engine.sh
RUN chmod 755 /usr/local/bin/mindhead-engine.sh
USER 59000:59000
CMD ["tini", "--", "/usr/local/bin/mindhead-engine.sh"]
