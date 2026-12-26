# The same, on an image of the project's own.
ARG FROM
ARG IMAGE
FROM ${FROM} AS mindhead
FROM ${IMAGE}
USER root
COPY --from=mindhead /opt/mindhead /opt/mindhead
RUN sh /opt/mindhead/lib/prepare.sh
ENV PATH=/home/agent/.local/bin:/opt/mindhead/bin:$PATH:/opt/mindhead/tools/bin
COPY guest.js skill.md find-skills.md orchestrator.md /opt/mindhead/
USER 59000:59000
WORKDIR /workspace
