# Working rules

1. Sub-agents: always use Sonnet 5.5 (`model: "sonnet"`), never Opus. Use Haiku whenever the task allows.
2. Handoff files: as soon as a task is created, write `handoff/task-<n>-<slug>.md` (goal, status, findings, files touched,
   next steps) so work can be tracked and offloaded. Keep it updated as the task progresses.
