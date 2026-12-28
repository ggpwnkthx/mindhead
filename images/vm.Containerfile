ARG BASE
FROM ${BASE}
COPY extra-ca.crt /usr/local/share/ca-certificates/mindhead-extra.crt
RUN set -eu; \
    export DEBIAN_FRONTEND=noninteractive; \
    [ -s /usr/local/share/ca-certificates/mindhead-extra.crt ] || rm /usr/local/share/ca-certificates/mindhead-extra.crt; \
    apt-get update; \
    apt-get install -y --no-install-recommends ca-certificates tini python3 \
      qemu-system-x86 qemu-system-arm qemu-utils seabios ovmf qemu-efi-aarch64 genisoimage; \
    update-ca-certificates; \
    rm -rf /var/lib/apt/lists/*
COPY vm.py /usr/local/bin/vm.py
USER 59000:59000
WORKDIR /workspace
CMD ["tini", "--", "python3", "-I", "/usr/local/bin/vm.py"]
