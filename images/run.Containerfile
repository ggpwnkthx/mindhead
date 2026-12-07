# The image a workspace runs: a harness image plus the supervisor.
ARG FROM
FROM ${FROM}
COPY guest.js skill.md orchestrator.md /opt/mindhead/
USER 59000:59000
